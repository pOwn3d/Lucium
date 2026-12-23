import Testing
@testable import LuciumKit

@Suite("Synchronisation pairing: the codes the camera reads")
struct SyncScanGateTests {
    /// What the gate answers to each reading, in order (`#expect` cannot call a mutating member itself).
    private func read(_ texts: [String], forgetBefore: Int? = nil) -> [Bool] {
        var gate = SyncScanGate()
        return texts.enumerated().map { index, text in
            if index == forgetBefore { gate.forget() }
            return gate.accepts(text)
        }
    }

    @Test("a code already tried is not read again, another one is")
    func oncePerText() {
        #expect(read(["first", "first", "first", "second"]) == [true, false, false, true])
    }

    @Test("a forgotten code is read again")
    func forgotten() {
        #expect(read(["first", "first"], forgetBefore: 1) == [true, true])
    }
}
