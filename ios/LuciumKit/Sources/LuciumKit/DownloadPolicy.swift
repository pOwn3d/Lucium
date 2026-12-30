import Foundation

/// What turns a navigation into a download. The decisions are made here, on plain values, so that `swift test` proves them; the web view only asks.
public enum DownloadPolicy {
    /// The addresses a page may ask to download. `file:` is not one: a page must not make the application copy a file of the phone into the
    /// folder the person browses in Files, and `ftp:` and the like have no use here.
    public static let allowedSchemes: Set<String> = ["http", "https", "blob", "data"]

    /// Whether a link marked `download` (or any navigation WebKit says should download) may be followed.
    public static func canDownload(_ url: URL?) -> Bool {
        guard let scheme = url?.scheme?.lowercased() else { return false }
        return allowedSchemes.contains(scheme)
    }

    /// Whether the header `Content-Disposition` asks for a download: its type is `attachment` (`inline`, or no header, leaves the choice to the
    /// type of the content). The parameters (`filename=…`) are not read here: WebKit hands the suggested name over, and it is cleaned later.
    public static func isAttachment(contentDisposition: String?) -> Bool {
        guard let header = contentDisposition else { return false }
        let type = header.split(separator: ";", maxSplits: 1, omittingEmptySubsequences: false).first ?? ""
        return type.trimmingCharacters(in: .whitespaces).lowercased() == "attachment"
    }

    /// A response is downloaded when the web view cannot show its type (an archive, a binary…) or when the server says `attachment`.
    public static func shouldDownload(canShowMIMEType: Bool, contentDisposition: String?) -> Bool {
        !canShowMIMEType || isAttachment(contentDisposition: contentDisposition)
    }
}

/// What the person is asked before a file is downloaded: a page, or a frame in it, never puts a file on the phone by itself.
public struct DownloadQuestion: Equatable, Sendable {
    public let name: String
    public let host: String
    /// The size the server announced, or nil when it said none.
    public let bytes: Int64?
    /// The space of the page that asked: the question names the file and the site, so it goes when the lock covers that space.
    public let spaceId: String

    public init(name: String, host: String, expectedLength: Int64, spaceId: String) {
        self.name = name
        self.host = host
        bytes = expectedLength > 0 ? expectedLength : nil
        self.spaceId = spaceId
    }
}
