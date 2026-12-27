import Foundation

/// A link of a page that is for another application (`mailto:`, `tel:`, the App Store…). WebKit opens none of them by itself. Only the schemes
/// listed here are opened, after a question, and only on the person's own gesture; any other is refused with a line that says so.
public enum AppLink {
    public enum Kind: String, CaseIterable, Sendable {  // raw values are the words of the catalogue keys (`applink.<raw>`)
        case mail, call, message
        case faceTime = "facetime"
        case appStore = "app-store"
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

    /// `byPerson`: the person tapped a link or sent a form. A script or a redirect on its own never brings up the question.
    public static func decide(_ url: URL, byPerson: Bool) -> Decision {
        guard let scheme = url.scheme?.lowercased() else { return .web }
        if webSchemes.contains(scheme) { return .web }
        guard byPerson, let kind = kinds[scheme], url.absoluteString.count <= ExternalLink.maxLength else { return .refuse }
        return .ask(kind)
    }
}
