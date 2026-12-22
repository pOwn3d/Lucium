import Testing
@testable import LuciumKit

@Suite("Synchronisation pairing: the step the sheet shows at the end")
struct SyncPairingStepTests {
    @Test("a kept Mac ends on the success screen, with its name")
    func success() {
        #expect(SyncPairingStep.ended(keptMacName: "MacBook de test") == .paired(macName: "MacBook de test"))
    }

    @Test("a failure or a cancellation shows no success")
    func nothingKept() {
        #expect(SyncPairingStep.ended(keptMacName: nil) == .idle)
    }

    @Test("a name hides nothing and is never empty", arguments: [("", nil), ("   ", nil), ("\u{0}\u{202E}\n", nil), ("Mac\u{202E}evil", "Mac evil")] as [(String, String?)])
    func unreadableNames(name: String, shown: String?) {
        #expect(SyncPairingStep.ended(keptMacName: name) == .paired(macName: shown))
    }
}
