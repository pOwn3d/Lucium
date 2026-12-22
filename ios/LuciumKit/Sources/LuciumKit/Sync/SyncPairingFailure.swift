/// Why a pairing did not happen.
public enum SyncPairingFailure: Error, Equatable, Sendable {
    /// The Mac or the code said no, in the words of the protocol (`invalid-code`, `pairing-used`, `fingerprint-mismatch`…).
    case code(SyncErrorCode)
    case reach(SyncReachFailure)
    /// This phone could not make its identity (the keychain refused).
    case identity
    /// The person was shown the code and did not confirm it in time: nothing was kept.
    case notConfirmed
    /// The Mac answered the pairing with the `hello` of a session: it still lists this phone (the `unpair` was lost). The person has to forget the phone on the Mac (card 652).
    case macKnowsThisPhone
    case cancelled

    /// The one button under the sentence of a failure, so that no error is a dead end. Nil only for a cancellation, which says nothing. No `default`: a new
    /// cause has to choose.
    public var recovery: SyncPairingRecovery? {
        switch self {
        // The code is wrong, spent or out of date: only another one can work.
        case .code(.invalidCode), .code(.pairingExpired), .code(.pairingUsed), .code(.pairingClosed), .code(.pairingLocked), .code(.badProof),
             .notConfirmed:
            .newCode
        // Another Mac answered: the person starts over, and checks which Mac they are pointing at.
        case .code(.fingerprintMismatch), .reach(.fingerprintMismatch):
            .restart
        case .reach(.localNetworkDenied):
            .openSettings
        case .code(.badFrame), .code(.tooLarge), .code(.badMessage), .code(.unknownType), .code(.badSequence), .code(.unsupportedVersion), .code(.notPaired),
             .code(.pairingRefused), .code(.rateLimited), .code(.timeout), .code(.busy), .code(.locked), .code(.stateTooNew), .code(.truncated),
             .code(.divergence), .code(.clockSkew), .code(.internal), .reach(.refused), .reach(.unreachable), .identity, .macKnowsThisPhone:
            .retry
        case .cancelled:
            nil
        }
    }
}

public enum SyncPairingRecovery: Equatable, Sendable {
    case retry, newCode, restart, openSettings
}
