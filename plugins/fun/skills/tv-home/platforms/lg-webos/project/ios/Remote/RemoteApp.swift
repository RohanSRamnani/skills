// The phone remote as an iPhone app. The page is the one the Mac serves (remote/index.html; ios/web.sh copies it in at build time).
// Here its requests never leave the phone: Relay answers them, and TV.swift talks to the TV.
import SwiftUI
import WebKit

private let room = UIColor(red: 26 / 255, green: 14 / 255, blue: 10 / 255, alpha: 1)   // the page's darkest colour, so nothing flashes white before it draws

@main struct RemoteApp: App {
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup { Page().ignoresSafeArea() }
            .onChange(of: phase) { _, now in if now == .background { Task { await TV.shared.rest() } } }
    }
}

struct Page: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Relay(), forURLScheme: "remote")
        let w = WKWebView(frame: .zero, configuration: c)
        w.isOpaque = false; w.backgroundColor = room; w.scrollView.backgroundColor = room
        w.scrollView.contentInsetAdjustmentBehavior = .never   // the page keeps clear of the notch and the home bar itself
        w.scrollView.isScrollEnabled = false; w.allowsLinkPreview = false
        w.noKeyboardBar()
        #if DEBUG
        w.isInspectable = true   // Safari on the Mac can look inside
        #endif
        w.load(URLRequest(url: URL(string: "remote://tv/")!))
        return w
    }
    func updateUIView(_ w: WKWebView, context: Context) {}
}

private extension WKWebView {
    /// Takes away the bar WebKit puts above the keyboard (previous, next, done): the page has one text box and its own way out.
    /// ponytail: reaches WebKit's inner view by its class name; if a new iOS renames it, the bar simply shows again.
    func noKeyboardBar() {
        guard let inner = scrollView.subviews.first(where: { NSStringFromClass(type(of: $0)).hasPrefix("WKContent") }),
              let base = object_getClass(inner) else { return }
        let name = NSStringFromClass(base) + "NoBar"
        var made: AnyClass? = NSClassFromString(name)
        if made == nil, let c = objc_allocateClassPair(base, name, 0) {
            let none: @convention(block) (AnyObject) -> UIView? = { _ in nil }
            class_addMethod(c, #selector(getter: UIResponder.inputAccessoryView), imp_implementationWithBlock(none), "@@:")
            objc_registerClassPair(c); made = c
        }
        if let made { object_setClass(inner, made) }
    }
}

/// Answers the page's requests on the phone itself: what remote/serve.mjs does over the network.
@MainActor final class Relay: NSObject, WKURLSchemeHandler {
    private var open = Set<ObjectIdentifier>()   // requests the page still waits for. Answering one it gave up on crashes the app.
    private let click = UIImpactFeedbackGenerator(style: .light)   // a small tap in the hand for every press
    private static let types = ["html": "text/html; charset=utf-8", "png": "image/png", "svg": "image/svg+xml", "woff2": "font/woff2"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let id = ObjectIdentifier(task)
        open.insert(id)
        func answer(_ code: Int, _ type: String, _ body: Data) {
            guard open.remove(id) != nil, let r = HTTPURLResponse(url: url, statusCode: code, httpVersion: "HTTP/1.1",
                                                                  headerFields: ["Content-Type": type, "Cache-Control": "no-store"]) else { return }
            task.didReceive(r); task.didReceive(body); task.didFinish()
        }
        func json(_ code: Int, _ body: [String: Any]) { answer(code, "application/json", (try? JSONSerialization.data(withJSONObject: body)) ?? Data("{}".utf8)) }
        func act(_ work: @escaping () async throws -> Bool) {   // a press: the tap in the hand, then the TV; "on" tells the page whether the TV is there
            click.impactOccurred()
            Task { @MainActor in
                do { json(200, ["on": try await work()]) }
                catch { json(503, ["on": await TV.shared.linked, "error": error.localizedDescription]) }
            }
        }

        switch TV.route(task.request.httpMethod ?? "GET", url.path.isEmpty ? "/" : url.path) {
        case nil: json(404, [:])
        case .file(let name):
            let file = Bundle.main.bundleURL.appendingPathComponent("web/" + name)
            if let data = try? Data(contentsOf: file) { answer(200, Relay.types[file.pathExtension] ?? "application/octet-stream", data) } else { json(404, [:]) }
        case .state: Task { @MainActor in json(200, ["on": await TV.shared.isOn(), "more": true]) }   // more: this relay can type and listen, so the page shows those two keys
        case .power(let on): act { await TV.shared.power(on) }
        case .key(let k): act { try await TV.shared.button(k); return true }
        case .app(let app): act { try await TV.shared.launch(app); return true }
        case .text(let app):   // words for the TV, in the request's body; "went" tells the page where they landed
            click.impactOccurred()
            let words = String(decoding: task.request.httpBody ?? Data(), as: UTF8.self)
            Task { @MainActor in
                do { json(200, ["on": true, "went": try await TV.shared.type(words, in: app)]) }
                catch { json(503, ["on": await TV.shared.linked, "error": error.localizedDescription]) }
            }
        case .pad(let what):   // the sketch pad: open = listen and show the notepad on the TV; draw = pass strokes on; close = both away
            if what == "draw" { Pad.shared.send(task.request.httpBody ?? Data()); json(200, [:]); return }
            act {
                if what == "open" { try await TV.shared.page(["pad": ["host": try Pad.shared.open(), "port": Int(Pad.port)]]) }
                else { Pad.shared.close(); if await TV.shared.pageInFront() { try await TV.shared.page(["pad": false]) } }   // he went on to another app: leave it, the page closes the pad when the link drops
                return true
            }
        case .set:   // the Customise sheet: settings for our home page, as JSON in the request's body
            let set = (try? JSONSerialization.jsonObject(with: task.request.httpBody ?? Data())) as? [String: Any] ?? [:]
            act { try await TV.shared.customise(set); return true }
        case .hear:   // the microphone key: listen and give the page the words. A second press while listening means "done talking".
            click.impactOccurred()
            if Ear.shared.listening { Ear.shared.stop(); json(200, [:]); return }
            Task { @MainActor in
                do {
                    let words = try await Ear.shared.listen { so in   // the words so far, shown on the page as he talks
                        guard let d = try? JSONSerialization.data(withJSONObject: [so]) else { return }
                        webView.evaluateJavaScript("heard.apply(null, \(String(decoding: d, as: UTF8.self)))", completionHandler: nil)
                    }
                    self.click.impactOccurred()
                    json(200, ["text": words])
                } catch { json(200, ["error": error.localizedDescription]) }
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { open.remove(ObjectIdentifier(task)) }
}
