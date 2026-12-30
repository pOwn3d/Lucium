import Foundation

/// Whether the page on screen came, whole, over an encrypted connection: what the address pill marks « Not secure ».
public enum PageConnection {
    /// `onlySecureContent` is WebKit's `hasOnlySecureContent`. It is false before anything has arrived, so it only counts once the load is over.
    /// An address of no connection (a blank tab, `data:`, `blob:`) is never marked.
    public static func isInsecure(address: String, onlySecureContent: Bool, isLoading: Bool) -> Bool {
        switch URL(string: address)?.scheme?.lowercased() {
        case "http": true
        case "https": !isLoading && !onlySecureContent
        default: false
        }
    }
}
