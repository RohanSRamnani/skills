// The phone listens and turns what it hears into words (Apple's Speech). The page asks for it with POST /hear (RemoteApp.swift).
// Where the phone can do it by itself, nothing that is said leaves the phone.
import Speech
import AVFoundation

@MainActor final class Ear {
    static let shared = Ear()
    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var finish: ((Result<String, Error>) -> Void)?   // set while listening
    private var quiet: Task<Void, Never>?
    private var words = ""
    private var trouble: NSError?   // the recogniser gave up for a reason other than "nobody spoke"

    private var busy = false   // from the first tap on, so a quick second tap can't start a second listen (two taps on one microphone crash)
    var listening: Bool { busy }

    /// Listens until he stops talking (1.5 s of quiet after a word), presses the key again (stop()), or says nothing for 7 s.
    /// `partial` gets the words so far, as they come. Gives back all of them; "" if nothing was said.
    func listen(partial: @escaping (String) -> Void) async throws -> String {
        busy = true
        defer { busy = false }
        guard await Ear.allowed() else { throw Oops("Allow Microphone and Speech Recognition for Remote in Settings.") }
        do {
            do { return try await hear(onPhone: true, partial) }
            catch let e as NSError where e.domain == "kLSRErrorDomain" { return try await hear(onPhone: false, partial) }   // no speech model on this phone: Apple's servers do it
        } catch let e as NSError where e.domain.hasPrefix("k") { throw Oops("The phone couldn't listen (\(e.domain) \(e.code)).") }   // Apple's own errors only have a number
    }

    private func hear(onPhone: Bool, _ partial: @escaping (String) -> Void) async throws -> String {
        guard let recognizer = SFSpeechRecognizer(), recognizer.isAvailable else { throw Oops("The phone can't listen right now.") }
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.record, mode: .measurement, options: .duckOthers)
        try session.setActive(true, options: .notifyOthersOnDeactivation)
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        req.requiresOnDeviceRecognition = onPhone && recognizer.supportsOnDeviceRecognition
        guard Ear.tap(engine.inputNode, into: req) else { try? session.setActive(false); throw Oops("No microphone.") }
        engine.prepare()
        do { try engine.start() } catch { engine.inputNode.removeTap(onBus: 0); try? session.setActive(false); throw error }
        request = req; words = ""; trouble = nil
        return try await withCheckedThrowingContinuation { c in
            finish = { c.resume(with: $0) }
            hush(7)
            task = recognizer.recognitionTask(with: req) { result, error in
                let text = result?.bestTranscription.formattedString ?? "", over = result?.isFinal ?? false || error != nil
                let e = error as NSError?, silence: Set<Int> = [203, 216, 301, 1110]   // Apple's numbers for "no speech" and "stopped"
                Task { @MainActor in
                    guard self.request === req else { return }   // an answer from an earlier listen
                    if let e, !silence.contains(e.code) { self.trouble = e }
                    if !text.isEmpty { self.words = text; partial(text); if !over, self.engine.isRunning { self.hush(1.5) } }
                    if over { self.done() }
                }
            }
        }
    }

    /// Done talking: close the microphone and let the recogniser finish the words it has.
    func stop() {
        guard finish != nil, engine.isRunning else { return }   // a tap during the start-up is ignored
        engine.stop(); engine.inputNode.removeTap(onBus: 0); request?.endAudio()
        quiet?.cancel()
        quiet = Task { try? await Task.sleep(nanoseconds: 2_000_000_000); if !Task.isCancelled { self.done() } }   // the last words come well before this; never wait for ever
    }

    private func hush(_ seconds: Double) {   // this long without a new word = done talking
        quiet?.cancel()
        quiet = Task { try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000)); if !Task.isCancelled { self.stop() } }
    }

    private func done() {
        guard let f = finish else { return }
        finish = nil; quiet?.cancel(); quiet = nil
        if engine.isRunning { engine.stop(); engine.inputNode.removeTap(onBus: 0) }
        task?.cancel(); task = nil; request = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        if words.isEmpty, let trouble { f(.failure(trouble)) } else { f(.success(words)) }
    }

    // iOS asks him once for each; after a "no" it never asks again, and the answer here stays false until he changes it in Settings.
    private nonisolated static func allowed() async -> Bool {
        let speech = await withCheckedContinuation { c in SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0 == .authorized) } }
        guard speech else { return false }
        return await AVAudioApplication.requestRecordPermission()
    }

    // Off the main actor: the sound arrives on its own thread. false = no usable microphone (a simulator without one, or a phone call).
    private nonisolated static func tap(_ input: AVAudioInputNode, into req: SFSpeechAudioBufferRecognitionRequest) -> Bool {
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else { return false }
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in req.append(buffer) }
        return true
    }
}
