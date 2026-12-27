import Testing
@testable import LuciumKit

@Suite("Which data belongs to a site")
struct SiteDataTests {
    @Test func theHostOfAPageOfTheWebIsLowerCaseWithoutTheTrailingDot() {
        #expect(SiteData.host(of: "https://Shop.Example.com/cart?x=1") == "shop.example.com")
        #expect(SiteData.host(of: "http://127.0.0.1:8080/a") == "127.0.0.1")
        #expect(SiteData.host(of: "https://example.com./") == "example.com")
        #expect(SiteData.host(of: "https://user:secret@example.com/") == "example.com", "the host, not the user part")
    }

    @Test func onlyAPageOfTheWebHasASite() {
        for address in ["about:blank", "", "file:///etc/hosts", "javascript:alert(1)", "data:text/html,hi", "not a url", "https:///nohost"] {
            #expect(SiteData.host(of: address) == nil, "\(address.debugDescription)")
        }
    }

    @Test func aRecordIsOfTheSiteWhenItIsTheHostOrItsRegistrableDomainOrOneOfItsSubdomains() {
        // WebKit names a record by the registrable domain: the page on a subdomain stores its data under "example.com".
        #expect(SiteData.recordMatches("example.com", host: "example.com"))
        #expect(SiteData.recordMatches("example.com", host: "shop.example.com"))
        #expect(SiteData.recordMatches("Example.COM.", host: "shop.example.com"))
        #expect(SiteData.recordMatches("shop.example.com", host: "example.com"), "a site chosen as example.com includes its subdomains")
        #expect(SiteData.recordMatches("127.0.0.1", host: "127.0.0.1"))
        #expect(SiteData.recordMatches("localhost", host: "localhost"))
    }

    @Test func aRecordOfAnotherSiteIsNeverMatchedEvenWhenTheNamesEndAlike() {
        #expect(!SiteData.recordMatches("example.com", host: "notexample.com"), "a suffix is a domain boundary, not a string ending")
        #expect(!SiteData.recordMatches("notexample.com", host: "example.com"))
        #expect(!SiteData.recordMatches("example.org", host: "example.com"))
        #expect(!SiteData.recordMatches("localhost", host: "127.0.0.1"))
        #expect(!SiteData.recordMatches("", host: "example.com"))
        #expect(!SiteData.recordMatches("example.com", host: ""))
        #expect(!SiteData.recordMatches(".", host: "example.com"))
    }

    /// What WebKit does with its disk cache: `late` entries are written after the removal that should have taken them, and `unlisted` ones are
    /// named by the store only once that much time has been waited.
    @MainActor private final class Store {
        var records = ["cookie", "cache"]
        var late: Int
        var unlisted: Duration?
        var waited = Duration.zero
        var removals = 0
        init(late: Int = 0, unlisted: Duration? = nil) { self.late = late; self.unlisted = unlisted }
        func erase(waits: [Duration] = SiteData.quietWaits) async -> Int {
            await SiteData.eraseUntilGone(waits: waits, pause: { wait in
                self.waited += wait
                if let due = self.unlisted, self.waited >= due { self.records.append("cache"); self.unlisted = nil }
            }, find: { self.records }, remove: { _ in
                self.removals += 1
                self.records = []
                if self.late > 0 { self.late -= 1; self.records = ["cache"] }
            })
        }
    }

    @Test @MainActor func aRecordWrittenWhileTheRemovalRanIsRemovedToo() async {
        let store = Store(late: 1)
        let found = await store.erase()
        #expect(found == 2, "the count is what the person had, not what WebKit wrote back")
        #expect(store.records == [])
        #expect(store.removals == 2)
    }

    @Test @MainActor func aRecordNamedOnlyAMomentAfterTheStoreLookedEmptyIsRemovedToo() async {
        let store = Store(unlisted: .seconds(1))
        let found = await store.erase()
        #expect(found == 2)
        #expect(store.records == [])
        #expect(store.unlisted == nil, "the entry did turn up while the store was watched")
        #expect(store.removals == 2)
        let empty = Store(unlisted: .seconds(1))
        empty.records = []
        let late = await empty.erase()
        #expect(late == 1, "a store that looked empty at first is watched too")
        #expect(empty.records == [])
    }

    @Test @MainActor func theRemovalIsDoneOnceOnAQuietStoreAndAFewTimesWhenASiteKeepsWriting() async {
        let quiet = Store()
        _ = await quiet.erase()
        #expect(quiet.removals == 1)
        #expect(quiet.waited == .seconds(2), "what an erasure costs the person")
        let busy = Store(late: 100)
        _ = await busy.erase()
        #expect(busy.removals == SiteData.quietWaits.count + 1)
        let empty = Store()
        empty.records = []
        let none = await empty.erase()
        #expect(none == 0)
        #expect(empty.removals == 0)
        let atLaunch = Store()
        _ = await atLaunch.erase(waits: [.zero])
        #expect(atLaunch.waited == .zero)
    }
}
