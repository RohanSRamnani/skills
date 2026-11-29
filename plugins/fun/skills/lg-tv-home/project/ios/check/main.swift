// Self-check for ios/Remote/TV.swift, run on the Mac by ios/check.sh.
//   no arguments:  the request rules and the wake-up packet, no network
//   tv:            also asks the real TV its power state and volume (reads only)
//   tv KEY...:     also presses those keys (e.g. VOLUMEUP VOLUMEDOWN)
//   tv type WORDS: also sends those words (tv type:youtube WORDS = as a search in YouTube)
// TV_HOST=127.0.0.1 with "node tools/faketv.mjs" running tries all of it on a stand-in instead of the real TV.
import Foundation

func expect(_ ok: Bool, _ what: String) { if !ok { print("FAILED: \(what)"); exit(1) } }

expect(TV.route("POST", "/k/UP") == .key("UP"), "a key")
expect(TV.route("GET", "/k/UP") == nil, "a link can't press a button")
expect(TV.route("POST", "/k/POWER") == nil, "a key that is not on the list")
expect(TV.route("POST", "/k/UP/x") == nil, "nothing after the key")
expect(TV.route("POST", "/app/netflix") == .app("netflix"), "an app")
expect(TV.route("POST", "/app/hbomax") == .app("com.wbd.stream"), "an app by its file name")
expect(TV.route("POST", "/app/com.webos.app.settings") == nil, "only the nine apps")
expect(TV.route("POST", "/power/on") == .power(true) && TV.route("POST", "/power/off") == .power(false), "power, each way")
expect(TV.route("POST", "/power") == nil && TV.route("POST", "/power/toggle") == nil, "power has to say which way")
expect(TV.route("GET", "/") == .file("index.html"), "the page")
expect(TV.route("GET", "/state") == .state, "state")
expect(TV.route("GET", "/logos/netflix.svg") == .file("logos/netflix.svg"), "a logo")
expect(TV.route("GET", "/logos/../../ssap-key") == nil, "nothing outside fonts and logos")
expect(TV.route("GET", "/fonts/../index.html") == nil, "no stepping out of a folder")
expect(TV.route("GET", "/logos/netflix.svg\n") == nil, "no trailing line break")
expect(TV.route("GET", "/ssap-key") == nil, "never the pairing key")
expect(TV.route("POST", "/text") == .text(nil), "words for the TV")
expect(TV.route("POST", "/text/youtube") == .text("youtube"), "a search in YouTube")
expect(TV.route("POST", "/text/netflix") == nil, "no search in an app that only takes its own keyboard")
expect(TV.route("POST", "/hear") == .hear, "listen")
expect(TV.route("POST", "/pad") == .pad("draw") && TV.route("POST", "/pad/open") == .pad("open") && TV.route("POST", "/pad/close") == .pad("close") && TV.route("POST", "/pad/x") == nil, "the sketch pad")
expect(TV.route("POST", "/set") == .set && TV.route("GET", "/set") == nil, "settings for the home page")
expect(TV.route("GET", "/text") == nil && TV.route("GET", "/hear") == nil, "a link can't type or listen")
expect(TV.route("POST", "/k/PAUSE") == .key("PAUSE"), "pause")
expect(((TV.search("youtube", "lo-fi beats & rain")?["params"] as? [String: String])?["contentTarget"] ?? "").hasSuffix("=lo%2Dfi%20beats%20%26%20rain"), "a search is spelled safely for an address")
expect(TV.search("netflix", "x") == nil, "only apps that take a search")
let p = TV.packet()
expect(p.count == 102 && p[..<6].allSatisfy { $0 == 0xff } && Array(p[96...]) == TV.mac, "the wake-up packet: 6 x ff, then the TV's address 16 times")
print("check passed")

let args = Array(CommandLine.arguments.dropFirst())
if args.first == "tv" {
    do {
        print("power:", try await TV.shared.ask("ssap://com.webos.service.tvpower/power/getPowerState"))
        print("volume:", try await TV.shared.ask("ssap://audio/getVolume"))
        if args.count > 2, args[1].hasPrefix("type") {
            let app = args[1].split(separator: ":").dropFirst().first.map(String.init)
            print("went to:", try await TV.shared.type(args.dropFirst(2).joined(separator: " "), in: app))
        } else {
            for k in args.dropFirst() {
                try await TV.shared.button(k)
                try await Task.sleep(nanoseconds: 400_000_000)
                print("pressed", k)
            }
        }
        print("on:", await TV.shared.isOn())
    } catch { print("FAILED:", error.localizedDescription); exit(1) }
}
