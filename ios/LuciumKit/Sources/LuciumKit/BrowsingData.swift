/// What « Clear browsing data » can remove.
public enum BrowsingDataKind: String, CaseIterable, Identifiable, Sendable {
    case history, cookies, cache

    public var id: String { rawValue }

    /// The names WebKit gives to the data of a site (`WKWebsiteDataType…`); none for the history, which is Lucium's own file.
    public var websiteDataTypes: [String] {
        switch self {
        case .history: []
        case .cookies: ["WKWebsiteDataTypeCookies", "WKWebsiteDataTypeSessionStorage", "WKWebsiteDataTypeLocalStorage", "WKWebsiteDataTypeIndexedDBDatabases",
                        "WKWebsiteDataTypeWebSQLDatabases", "WKWebsiteDataTypeServiceWorkerRegistrations", "WKWebsiteDataTypeFileSystem"]
        case .cache: ["WKWebsiteDataTypeDiskCache", "WKWebsiteDataTypeMemoryCache", "WKWebsiteDataTypeFetchCache",
                      "WKWebsiteDataTypeOfflineWebApplicationCache"]
        }
    }
}
