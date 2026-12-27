import Foundation

/// A link of a page that is for another application (`mailto:`, `tel:`, the App Store…). WebKit opens none of them by itself. Only the schemes
/// opened only after a question, and only on the person's own gesture; a few never leave, and a refused link is told in a line.
public enum AppLink {
    public enum Kind: String, CaseIterable, Sendable {  // raw values are the words of the catalogue keys (`applink.<raw>`)
        case mail, call, message
        case faceTime = "facetime"
        case appStore = "app-store"
        case other  // any other application's scheme: the question names it
    }

    public enum Decision: Equatable, Sendable {
        /// A page, or something a page is made of: WebKit's own business.
        case web
        case ask(Kind)
        case refuse
    }

    private static let webSchemes: Set<String> = ["http", "https", "about", "blob", "data", "javascript", "file"]
    private static let kinds: [String: Kind] = [
        "mailto": .mail, "tel": .call, "sms": .message, "facetime": .faceTime, "facetime-audio": .faceTime,
        "itms-apps": .appStore, "itms-appss": .appStore,
    ]

    /// The schemes no page hands to the system, whatever the person would answer: the Mac's list (`NEVER_APP_SCHEMES` in
    /// `src/shared/external-links.ts`), plus the panes of the iOS settings.
    private static let never: Set<String> = [
        "ws", "wss", "ftp", "filesystem", "view-source", "chrome", "chrome-extension", "chrome-untrusted", "chrome-search", "chrome-error",
        "devtools", "lucium", "lucium-error", "lucium-stand-in", "lucium-ui", "afp", "disk", "disks", "hcp", "ie.http", "mk", "ms-help", "ms-msdt",
        "ms-appinstaller", "search-ms", "nntp", "popup", "res", "shell", "vbscript", "vnd.ms.radio", "smb", "nfs", "cifs", "ssh", "sftp", "telnet",
        "vnc", "itms-services", "x-man-page", "prefs", "app-prefs",
    ]

    /// The longest scheme taken for an application's: it is printed in the question.
    public static let maxSchemeLength = 40

    /// `byPerson`: the person tapped a link or sent a form. A script or a redirect on its own never brings up the question.
    public static func decide(_ url: URL, byPerson: Bool) -> Decision {
        guard let scheme = url.scheme?.lowercased() else { return .web }
        if webSchemes.contains(scheme) { return .web }
        guard byPerson, url.absoluteString.count <= ExternalLink.maxLength, scheme.count <= maxSchemeLength,
              !never.contains(scheme), !scheme.hasPrefix("x-apple") else { return .refuse }
        return .ask(kinds[scheme] ?? .other)
    }
}
