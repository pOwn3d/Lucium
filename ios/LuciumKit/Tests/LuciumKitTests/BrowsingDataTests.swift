import Testing
@testable import LuciumKit

@Suite("What clearing the browsing data removes")
struct BrowsingDataTests {
    @Test func theCacheChoiceKeepsTheSignInsAndTheCookiesChoiceKeepsTheCache() {
        #expect(!BrowsingDataKind.cache.websiteDataTypes.contains("WKWebsiteDataTypeCookies"))
        #expect(BrowsingDataKind.cache.websiteDataTypes.contains("WKWebsiteDataTypeDiskCache"))
        #expect(BrowsingDataKind.cookies.websiteDataTypes.contains("WKWebsiteDataTypeCookies"))
        #expect(BrowsingDataKind.cookies.websiteDataTypes.contains("WKWebsiteDataTypeLocalStorage"))
        #expect(!BrowsingDataKind.cookies.websiteDataTypes.contains("WKWebsiteDataTypeDiskCache"))
    }

    @Test func theHistoryIsNotAWebKitType() {
        #expect(BrowsingDataKind.history.websiteDataTypes.isEmpty)
    }
}
