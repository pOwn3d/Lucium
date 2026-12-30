import Foundation

/// A server that asks for a name and a password (`Basic`, `Digest`, NTLM).
public enum AuthChallengeRule {
    public enum Decision: Equatable, Sendable {
        /// The person is asked.
        case ask
        /// Not ours to answer (a certificate, a proxy of the system…): the system does what it does.
        case system
        /// Three wrong answers: the page shows what the server says.
        case giveUp
    }

    public static func decide(method: String, previousFailures: Int) -> Decision {
        let methods = [NSURLAuthenticationMethodHTTPBasic, NSURLAuthenticationMethodHTTPDigest, NSURLAuthenticationMethodNTLM, NSURLAuthenticationMethodDefault]
        guard methods.contains(method) else { return .system }
        return previousFailures < 3 ? .ask : .giveUp
    }

    /// Nothing typed in a private tab is kept; elsewhere it lasts as long as the application runs, never on disk.
    public static func persistence(isPrivate: Bool) -> URLCredential.Persistence { isPrivate ? .none : .forSession }

    /// The answer of the dialog (`name`, a line break, `password`) as its two parts.
    public static func split(_ answer: String) -> (name: String, password: String) {
        let parts = answer.split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: false)
        return (String(parts.first ?? ""), parts.count > 1 ? String(parts[1]) : "")
    }
}

/// What the long press on a link offers, above what WebKit proposes.
public enum LinkMenuAction: String, CaseIterable, Sendable {
    case newTab, privateTab, download

    public static func offered(for url: URL?, isPrivateTab: Bool) -> [LinkMenuAction] {
        guard let scheme = url?.scheme?.lowercased(), scheme == "http" || scheme == "https" else { return [] }
        // From a private tab, a link never opens in an ordinary one.
        return isPrivateTab ? [.privateTab, .download] : [.newTab, .privateTab, .download]
    }
}

/// The process of a page ended (the system took its memory, or it crashed). Once, the page is loaded again by itself; a second end within a minute
/// shows the failure screen, so that a page that brings its process down does not loop.
public enum PageCrashRule {
    public static func reloadsByItself(previousEnd: Double?, now: Double) -> Bool {
        guard let previousEnd else { return true }
        return now - previousEnd > 60_000
    }
}

/// The history is kept by profile: a locked space that shares the profile would be read from an unlocked one.
public enum HistoryVisibility {
    public static func isHidden(profileId: String, spaces: [Space], isCovered: (String) -> Bool) -> Bool {
        spaces.contains { $0.profileId == profileId && isCovered($0.id) }
    }
}
