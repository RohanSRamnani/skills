// The sketch pad's line to the TV. While the pad is open the phone listens on its Wi-Fi address; our TV page calls it
// (app/app.js, "pad") and is sent every stroke as he draws. Plain WebSocket inside the home network, nothing else listens.
import Foundation
import Network

@MainActor final class Pad {
    static let shared = Pad()
    static let port: UInt16 = 8380
    private var listener: NWListener?
    private var links: [NWConnection] = []
    private var drawn: [Data] = []   // the drawing so far, for a TV that joins late or joins again

    /// Starts listening. Gives back this phone's address on the home Wi-Fi, for the TV to call.
    func open() throws -> String {
        guard let host = Pad.address() else { throw Oops("The phone is not on Wi-Fi.") }
        if listener == nil {
            let ws = NWProtocolWebSocket.Options()
            ws.autoReplyPing = true
            let how = NWParameters.tcp
            how.allowLocalEndpointReuse = true   // Done, then the pencil again at once: the port is free to take again
            how.defaultProtocolStack.applicationProtocols.insert(ws, at: 0)
            let l = try NWListener(using: how, on: NWEndpoint.Port(rawValue: Pad.port)!)
            l.newConnectionHandler = { c in
                Task { @MainActor in
                    self.links.append(c); c.start(queue: .main)
                    for d in self.drawn { self.put(d, on: c) }
                    self.watch(c)
                }
            }
            l.start(queue: .main)
            listener = l
        }
        return host
    }

    /// One message from the page's pad (JSON: a stroke's points, or "clear"), passed on as it is.
    func send(_ json: Data) {
        if String(decoding: json.prefix(40), as: UTF8.self).contains("\"clear\"") { drawn = [] } else if drawn.count < 20000 { drawn.append(json) }
        for c in links { put(json, on: c) }
    }

    func close() {
        listener?.cancel(); listener = nil
        links.forEach { $0.cancel() }; links = []; drawn = []
    }

    private func put(_ json: Data, on c: NWConnection) {
        let text = NWConnection.ContentContext(identifier: "pad", metadata: [NWProtocolWebSocket.Metadata(opcode: .text)])
        c.send(content: json, contentContext: text, isComplete: true, completion: .idempotent)
    }

    private func watch(_ c: NWConnection) {   // the TV says nothing, but a link has to be read to notice that it closed
        c.receiveMessage { [weak self] _, context, _, error in
            let closed = error != nil || (context?.protocolMetadata(definition: NWProtocolWebSocket.definition) as? NWProtocolWebSocket.Metadata)?.opcode == .close
            Task { @MainActor in
                if closed { c.cancel(); self?.links.removeAll { $0 === c } } else { self?.watch(c) }
            }
        }
    }

    /// This phone's address on Wi-Fi (en0), e.g. "192.168.1.57".
    static func address() -> String? {
        var list: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&list) == 0 else { return nil }
        defer { freeifaddrs(list) }
        var p = list
        while let i = p {
            let a = i.pointee
            if let sa = a.ifa_addr, sa.pointee.sa_family == UInt8(AF_INET), String(cString: a.ifa_name) == "en0" {
                var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                if getnameinfo(sa, socklen_t(sa.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 { return String(cString: host) }
            }
            p = a.ifa_next
        }
        return nil
    }
}
