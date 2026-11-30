// The TV, spoken to straight from the phone (LG Connect API). A Swift port of tools/ssap.mjs and remote/serve.mjs:
// the same rules for what the page may ask, the same link that is kept open, the same wake-up packet.
// Foundation only, so the Mac can check it: ios/check.sh
import Foundation

struct Oops: LocalizedError {
    let errorDescription: String?
    init(_ why: String) { errorDescription = why }
}

/// The TV signs its own certificate. Take it from the TV, and from nobody else.
private final class Trust: NSObject, URLSessionDelegate {
    func urlSession(_ session: URLSession, didReceive challenge: URLAuthenticationChallenge,
                    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        if challenge.protectionSpace.host == TV.host, let trust = challenge.protectionSpace.serverTrust {
            completionHandler(.useCredential, URLCredential(trust: trust))
        } else { completionHandler(.performDefaultHandling, nil) }
    }
}

actor TV {
    static let shared = TV()
    static let host = ProcessInfo.processInfo.environment["TV_HOST"] ?? "__TV_IP__"   // TV_HOST: point a test run at another address (tools/ssap.mjs has TV_IP)
    static let mac: [UInt8] = __TV_MAC_SWIFT__   // the TV's network card, for waking it
    static let keys: Set<String> = ["UP", "DOWN", "LEFT", "RIGHT", "ENTER", "BACK", "HOME", "VOLUMEUP", "VOLUMEDOWN", "MUTE", "PLAY", "PAUSE"]
    // logo file -> webOS app id. Keep in step with APPS in remote/serve.mjs.
    static let apps = ["netflix": "netflix", "espn": "com.espn.espnplus-prod", "youtube": "youtube.leanback.v4", "prime": "amazon", "peacock": "com.peacock.tv",
                       "hulu": "hulu", "hbomax": "com.wbd.stream", "disney": "com.disney.disneyplus-prod", "appletv": "com.apple.appletv"]

    /// An app that takes a search from outside: what to open it with for these words. nil = it only takes typing on its own keyboard.
    /// These apps draw their own keyboard, so the TV's text box (type() below) never reaches them.
    static func search(_ app: String, _ words: String) -> [String: Any]? {   // ASCII-only allowed set: an é is escaped too
        guard app == "youtube", let id = apps[app], let q = words.addingPercentEncoding(withAllowedCharacters: CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")) else { return nil }
        return ["id": id, "params": ["contentTarget": "https://www.youtube.com/tv?launch=voice&vq=\(q)"]]
    }

    // MARK: what the page may ask

    enum Ask: Equatable { case file(String), state, power(Bool), key(String), app(String), text(String?), hear, set, pad(String) }

    /// What a request from the page means, or nil for "no". The rules of route() in remote/serve.mjs.
    static func route(_ method: String, _ path: String) -> Ask? {
        if method == "GET" {
            if path == "/" { return .file("index.html") }
            if path == "/icon.png" { return .file("icon.png") }
            if path == "/state" { return .state }
            let asset = path.range(of: #"^/(fonts|logos|logos-mono)/[a-z0-9-]+\.(woff2|svg)\z"#, options: .regularExpression) != nil
            return asset ? .file(String(path.dropFirst())) : nil   // nothing outside the page's own fonts and logos
        }
        guard method == "POST" else { return nil }   // a link can't press a button
        let p = path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)   // "/k/UP" -> ["", "k", "UP"]
        if p == ["", "hear"] { return .hear }        // listen; the words come back to the page
        if p == ["", "pad"] { return .pad("draw") }  // the sketch pad: strokes for the TV's notepad (the request's body, JSON)
        if p == ["", "pad", "open"] || p == ["", "pad", "close"] { return .pad(p[2]) }
        if p == ["", "set"] { return .set }          // new settings for our home page on the TV (the request's body, JSON)
        if p == ["", "text"] { return .text(nil) }   // words for the TV (the request's body): wherever it is typing, or the open app's search
        guard p.count == 3, p[0].isEmpty else { return nil }
        if p[1] == "text", search(p[2], "") != nil { return .text(p[2]) }   // "/text/youtube": search in that app, whatever is open
        if p[1] == "power", p[2] == "on" || p[2] == "off" { return .power(p[2] == "on") }   // the page says which way, so a page that is behind the TV never does the opposite
        if p[1] == "k", keys.contains(p[2]) { return .key(p[2]) }
        if p[1] == "app", let id = apps[p[2]] { return .app(id) }
        return nil
    }

    // MARK: the link

    private let session = URLSession(configuration: .ephemeral, delegate: Trust(), delegateQueue: nil)
    // The pairing key: the one this app was given by the TV, else the Mac's own (ios/web.sh puts it in the app).
    private var key = UserDefaults.standard.string(forKey: "ssap-key")
        ?? Bundle.main.url(forResource: "ssap-key", withExtension: nil).flatMap { try? String(contentsOf: $0, encoding: .utf8) }?.trimmingCharacters(in: .whitespacesAndNewlines)
    private var sock: URLSessionWebSocketTask?, keySock: URLSessionWebSocketTask?   // the link to the TV, and the one its remote keys go down
    private var ready = false, n = 0, last = Date.distantPast, offUntil = Date.distantPast   // registered; request counter; when the TV last answered; no retry before
    private var typing = false   // one of the TV's own text boxes is waiting for typing (the TV tells us, see heard())
    private var waiting: [String: (answer: CheckedContinuation<[String: Any], Error>, clock: Task<Void, Never>)] = [:]
    private var linking: Task<URLSessionWebSocketTask, Error>?

    private static var hello: [String: Any] {   // who we say we are: the same as tools/ssap.mjs, so the Mac's pairing key fits
        ["manifestVersion": 1, "appVersion": "1.0",
         "signed": ["appId": "__ID__.tvtools", "vendorId": "__VENDOR__", "created": "20261119", "localizedAppNames": ["": "__NAME__ TV tools"],
                    "localizedVendorNames": ["": "__NAME__"], "permissions": [String](), "serial": "1"] as [String: Any],
         "permissions": ["LAUNCH", "LAUNCH_WEBAPP", "APP_TO_APP", "CONTROL_AUDIO", "READ_INSTALLED_APPS", "READ_RUNNING_APPS", "READ_CURRENT_CHANNEL",
                         "CONTROL_INPUT_MEDIA_PLAYBACK", "CONTROL_POWER", "READ_TV_CURRENT_TIME", "CONTROL_INPUT_TEXT", "CONTROL_MOUSE_AND_KEYBOARD",
                         "READ_INPUT_DEVICE_LIST", "CONTROL_DISPLAY"],
         "signatures": [String]()]
    }

    private func link() async throws -> URLSessionWebSocketTask {   // an open link that answers, or throws: the TV is off or away
        if let l = linking { return try await l.value }
        let l = Task { try await self.open() }
        linking = l
        defer { linking = nil }
        return try await l.value
    }

    private func open() async throws -> URLSessionWebSocketTask {
        if let s = sock, ready, Date().timeIntervalSince(last) > 20 {   // quiet for a while: the TV may have gone off without saying so, so ask it something first
            if (try? await send(s, "ssap://audio/getVolume", wait: 1.5)) != nil { last = Date() } else { drop() }
        }
        if let s = sock, ready { return s }
        if Date() < offUntil { throw Oops("the TV is off") }   // a burst of presses fails at once instead of queueing up
        let s = session.webSocketTask(with: URL(string: "wss://\(TV.host):3001")!)
        sock = s; ready = false
        s.resume(); listen(s)
        var first: [String: Any] = ["pairingType": "PROMPT", "manifest": TV.hello]
        if let key { first["client-key"] = key }
        do {
            let r = try await send(s, nil, first, type: "register", id: "reg", wait: 3)
            if let k = r["client-key"] as? String, k != key { key = k; UserDefaults.standard.set(k, forKey: "ssap-key") }   // a new pairing: keep its key
            ready = true; last = Date()
            // ask to be told when a text box on the TV wants typing; the answers carry the id "ime" for as long as the link lives
            let watch: [String: Any] = ["type": "subscribe", "id": "ime", "uri": "ssap://com.webos.service.ime/registerRemoteKeyboard", "payload": [String: Any]()]
            if let d = try? JSONSerialization.data(withJSONObject: watch) { s.send(.string(String(decoding: d, as: UTF8.self))) { _ in } }
            return s
        } catch {
            if sock === s { drop() }
            offUntil = Date().addingTimeInterval(2)
            throw error
        }
    }

    private func send(_ s: URLSessionWebSocketTask, _ uri: String?, _ payload: [String: Any] = [:],
                      type: String = "request", id fixed: String? = nil, wait: Double = 10) async throws -> [String: Any] {
        n += 1
        let id = fixed ?? "q\(n)"
        var m: [String: Any] = ["type": type, "id": id, "payload": payload]
        if let uri { m["uri"] = uri }
        let text = String(decoding: try JSONSerialization.data(withJSONObject: m), as: UTF8.self)
        return try await withCheckedThrowingContinuation { c in
            waiting[id] = (answer: c, clock: clock(id, wait))
            s.send(.string(text)) { e in if e != nil { Task { await self.fail(id, Oops("can't reach the TV")) } } }
        }
    }

    private func clock(_ id: String, _ seconds: Double) -> Task<Void, Never> {
        Task {
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            if !Task.isCancelled { self.fail(id, Oops("no answer from the TV")) }
        }
    }

    private func fail(_ id: String, _ why: Error) {
        guard let w = waiting.removeValue(forKey: id) else { return }
        w.clock.cancel(); w.answer.resume(throwing: why)
    }

    private func heard(_ text: String) {
        guard let m = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any], let id = m["id"] as? String else { return }
        if id == "ime" {   // a text box on the TV got or lost the cursor
            if let f = ((m["payload"] as? [String: Any])?["currentWidget"] as? [String: Any])?["focus"] as? Bool { typing = f }
            return
        }
        guard let w = waiting[id] else { return }
        let type = m["type"] as? String
        if id == "reg", type == "response" {   // no key that fits: the TV is asking "allow?" on its own screen. Give him a minute to say yes.
            w.clock.cancel(); waiting[id] = (answer: w.answer, clock: clock(id, 60)); return
        }
        waiting[id] = nil; w.clock.cancel()
        if type == "error" { w.answer.resume(throwing: Oops(m["error"] as? String ?? "the TV said no")) }
        else { w.answer.resume(returning: m["payload"] as? [String: Any] ?? [:]) }
    }

    private func listen(_ s: URLSessionWebSocketTask) {
        Task {
            while let m = try? await s.receive() { if case .string(let text) = m, s === self.sock { self.heard(text) } }
            self.lost(s)
        }
    }

    private func lost(_ s: URLSessionWebSocketTask) {
        if s === keySock { keySock = nil } else if s === sock { drop() }
    }

    private func drop() {
        sock?.cancel(with: .goingAway, reason: nil); keySock?.cancel(with: .goingAway, reason: nil)
        sock = nil; keySock = nil; ready = false; typing = false
        for id in Array(waiting.keys) { fail(id, Oops("the TV is off")) }
    }

    // MARK: what the app can do

    var linked: Bool { sock != nil && ready }

    /// The app went to the background: iOS cuts the link anyway, so let go of it cleanly.
    func rest() { drop() }

    /// A remote key. The socket for keys opens on first use and stays open.
    func button(_ name: String) async throws {
        let s = try await link()
        // Home means OUR home page, so open it directly. (The helper on the TV does the same for the TV's own remote, but it only
        // hears keys from the devices it knew when it started, and a phone's keys arrive on one the TV makes later.)
        // If the page is not on the TV any more the launch fails, and the plain Home key below goes out instead.
        if name == "HOME", (try? await send(s, "ssap://system.launcher/launch", ["id": "__ID__.tv"], wait: 4)) != nil { last = Date(); return }
        if keySock == nil {
            let p = try await send(s, "ssap://com.webos.service.networkinput/getPointerInputSocket", wait: 5)
            if keySock == nil, let path = p["socketPath"] as? String, let url = URL(string: path) {
                let k = session.webSocketTask(with: url)
                keySock = k; k.resume(); listen(k)
            }
        }
        guard let k = keySock else { throw Oops("no key socket") }
        do { try await k.send(.string("type:button\nname:\(name)\n\n")); last = Date() }
        catch { if keySock === k { keySock = nil }; throw error }
    }

    /// On = it answers, and says it is not in standby (a screen saver counts as on).
    func isOn() async -> Bool {
        guard let s = try? await link(),
              let state = try? await send(s, "ssap://com.webos.service.tvpower/power/getPowerState", wait: 1.5)["state"] as? String else { return false }
        last = Date()
        return state.range(of: "Standby|Suspend|Power Off", options: .regularExpression) == nil
    }

    /// want: true = on, false = off. Gives back whether the TV is on afterwards.
    func power(_ want: Bool) async -> Bool {
        let on = await isOn()
        if on && !want {
            if let s = try? await link() {
                _ = try? await send(s, "ssap://system.launcher/launch", ["id": "__ID__.tv"], wait: 3)   // the TV wakes on what was in front: let that be our page
                try? await Task.sleep(nanoseconds: 700_000_000)
                _ = try? await send(s, "ssap://system/turnOff")
            }
            drop(); offUntil = Date().addingTimeInterval(4)
            return false
        }
        if !on && want {
            for _ in 0..<14 {
                TV.wake(); offUntil = .distantPast
                if await isOn() { return true }
                try? await Task.sleep(nanoseconds: 1_000_000_000)
            }
        }
        return on
    }

    /// Opens an app. It also switches the TV on first.
    func launch(_ id: String) async throws {
        guard await power(true) else { throw Oops("the TV did not wake up") }
        _ = try await send(try await link(), "ssap://system.launcher/launch", ["id": id])
    }

    /// Words for the TV. Into the text box it is typing in (then Enter); else as a search in the app named, or the one that is open.
    /// Gives back where they went: "box" or the app's name.
    func type(_ words: String, in app: String? = nil) async throws -> String {
        let s = try await link()
        if app == nil, typing {
            _ = try await send(s, "ssap://com.webos.service.ime/insertText", ["text": words, "replace": 0])
            _ = try await send(s, "ssap://com.webos.service.ime/sendEnterKey")
            last = Date()
            return "box"
        }
        var name = app
        if name == nil, let front = try await send(s, "ssap://com.webos.applicationManager/getForegroundAppInfo", wait: 3)["appId"] as? String {
            name = TV.apps.first { $0.value == front }?.key
        }
        guard let name, let how = TV.search(name, words) else { throw Oops("nothing to type into") }
        _ = try await send(s, "ssap://system.launcher/launch", how)
        last = Date()
        return name
    }

    /// New settings for our home page (the remote's Customise sheet). Opens the page with them; it keeps and applies them (take() in app/app.js).
    func customise(_ set: [String: Any]) async throws { try await page(["set": set]) }

    /// Opens our home page with something to do (onLaunch() in app/app.js reads it): new settings, or the sketch pad's notepad.
    /// Whether our home page is the app in front.
    func pageInFront() async -> Bool {
        guard let s = try? await link() else { return false }
        return ((try? await send(s, "ssap://com.webos.applicationManager/getForegroundAppInfo", wait: 3))?["appId"] as? String) == "__ID__.tv"
    }

    func page(_ params: [String: Any]) async throws {
        _ = try await send(try await link(), "ssap://system.launcher/launch", ["id": "__ID__.tv", "params": params])
        last = Date()
    }

    /// Any question, the answer as text. For ios/check.sh.
    func ask(_ uri: String) async throws -> String {
        let p = try await send(try await link(), uri)
        return String(decoding: try JSONSerialization.data(withJSONObject: p, options: [.sortedKeys]), as: UTF8.self)
    }

    // MARK: waking it

    /// The "magic packet" that switches the TV on over the network: 6 x ff, then the TV's address 16 times.
    static func packet() -> [UInt8] { [UInt8](repeating: 0xff, count: 6) + (0..<16).flatMap { _ in mac } }

    static func wake() {
        // ponytail: a real iPhone refuses the two broadcasts (Apple wants its "multicast" entitlement for those); the packet sent straight to the TV still goes out.
        // If that one alone does not wake the TV, ask Apple for the entitlement, or let the box at home do the waking.
        let s = socket(AF_INET, SOCK_DGRAM, 0)
        guard s >= 0 else { return }
        defer { close(s) }
        var yes: Int32 = 1
        setsockopt(s, SOL_SOCKET, SO_BROADCAST, &yes, socklen_t(MemoryLayout<Int32>.size))
        let bytes = packet()
        for to in [host, host.replacingOccurrences(of: #"\d+$"#, with: "255", options: .regularExpression), "255.255.255.255"] {
            var a = sockaddr_in()
            a.sin_len = UInt8(MemoryLayout<sockaddr_in>.size); a.sin_family = sa_family_t(AF_INET); a.sin_port = in_port_t(9).bigEndian
            inet_pton(AF_INET, to, &a.sin_addr)
            _ = withUnsafePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { sendto(s, bytes, bytes.count, 0, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) } }
        }
    }
}
