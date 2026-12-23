import Testing
@testable import LuciumKit

@Suite("Synchronisation pairing: the way out of each failure")
struct SyncPairingRecoveryTests {
    /// Written case by case, not derived from the code under test.
    private static let newCode: [SyncPairingFailure] = [
        .code(.invalidCode), .code(.pairingExpired), .code(.pairingUsed), .code(.pairingClosed), .code(.pairingLocked), .code(.badProof),
        .notConfirmed,
    ]
    private static let restart: [SyncPairingFailure] = [.code(.fingerprintMismatch), .reach(.fingerprintMismatch)]
    private static let retry: [SyncPairingFailure] = [
        .code(.badFrame), .code(.tooLarge), .code(.badMessage), .code(.unknownType), .code(.badSequence), .code(.unsupportedVersion), .code(.notPaired),
        .code(.pairingRefused), .code(.rateLimited), .code(.timeout), .code(.busy), .code(.locked), .code(.stateTooNew), .code(.truncated),
        .code(.divergence), .code(.clockSkew), .code(.internal), .reach(.refused), .reach(.unreachable), .identity, .macKnowsThisPhone,
    ]

    @Test("a wrong, spent or expired code asks for another", arguments: newCode)
    func another(failure: SyncPairingFailure) { #expect(failure.recovery == .newCode) }

    @Test("a Mac that is not the one of the code asks to start over (board AP04)", arguments: restart)
    func startOver(failure: SyncPairingFailure) { #expect(failure.recovery == .restart) }

    @Test("everything else can be tried again", arguments: retry)
    func again(failure: SyncPairingFailure) { #expect(failure.recovery == .retry) }

    @Test("only a refused local network leads to the settings, and a cancellation to nothing")
    func theRest() {
        #expect(SyncPairingFailure.reach(.localNetworkDenied).recovery == .openSettings)
        #expect(SyncPairingFailure.cancelled.recovery == nil)
    }

    @Test("the table covers every code of the protocol")
    func complete() {
        let listed = Self.newCode + Self.restart + Self.retry
        for code in SyncErrorCode.allCases { #expect(listed.contains(.code(code)), "\(code.rawValue)") }
    }
}
