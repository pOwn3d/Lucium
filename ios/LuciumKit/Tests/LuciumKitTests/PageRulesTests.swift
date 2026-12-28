import Foundation
import Testing
@testable import LuciumKit

@Suite("A server that asks who is there")
struct AuthChallengeRuleTests {
    @Test func thePersonIsAskedForAPasswordAndNothingElse() {
        #expect(AuthChallengeRule.decide(method: NSURLAuthenticationMethodHTTPBasic, previousFailures: 0) == .ask)
        #expect(AuthChallengeRule.decide(method: NSURLAuthenticationMethodHTTPDigest, previousFailures: 2) == .ask)
        #expect(AuthChallengeRule.decide(method: NSURLAuthenticationMethodServerTrust, previousFailures: 0) == .system)
        #expect(AuthChallengeRule.decide(method: NSURLAuthenticationMethodClientCertificate, previousFailures: 0) == .system)
    }

    @Test func threeWrongAnswersEndTheQuestions() {
        #expect(AuthChallengeRule.decide(method: NSURLAuthenticationMethodHTTPBasic, previousFailures: 3) == .giveUp)
    }

    @Test func nothingIsKeptFromAPrivateTabAndNothingGoesToDisk() {
        #expect(AuthChallengeRule.persistence(isPrivate: true) == .none)
        #expect(AuthChallengeRule.persistence(isPrivate: false) == .forSession)
    }

    @Test func theAnswerKeepsAPasswordWithALineBreakWhole() {
        #expect(AuthChallengeRule.split("ada\nse\ncret") == ("ada", "se\ncret"))
        #expect(AuthChallengeRule.split("ada") == ("ada", ""))
    }
}

@Suite("The menu of a link")
struct LinkMenuActionTests {
    @Test func aPrivateTabNeverOpensALinkInAnOrdinaryOne() {
        let url = URL(string: "https://example.org/")
        #expect(LinkMenuAction.offered(for: url, isPrivateTab: false) == [.newTab, .privateTab, .download])
        #expect(LinkMenuAction.offered(for: url, isPrivateTab: true) == [.privateTab, .download])
    }

    @Test func onlyAPageOfTheWebGetsIt() {
        #expect(LinkMenuAction.offered(for: URL(string: "mailto:a@example.org"), isPrivateTab: false).isEmpty)
        #expect(LinkMenuAction.offered(for: nil, isPrivateTab: false).isEmpty)
    }
}

@Suite("A page whose process ended")
struct PageCrashRuleTests {
    @Test func itComesBackByItselfOnceAMinute() {
        #expect(PageCrashRule.reloadsByItself(previousEnd: nil, now: 1_000))
        #expect(!PageCrashRule.reloadsByItself(previousEnd: 1_000, now: 30_000))
        #expect(PageCrashRule.reloadsByItself(previousEnd: 1_000, now: 62_000))
    }
}

@Suite("The history beside a lock")
struct HistoryVisibilityTests {
    @Test func aLockedSpaceHidesTheHistoryOfItsProfileOnly() {
        let spaces = [("a", "shared"), ("b", "shared"), ("c", "alone")].map { Space(id: $0.0, name: $0.0, emoji: "🧩", profileId: $0.1) }
        #expect(HistoryVisibility.isHidden(profileId: "shared", spaces: spaces) { $0 == "b" })
        #expect(!HistoryVisibility.isHidden(profileId: "alone", spaces: spaces) { $0 == "b" })
        #expect(!HistoryVisibility.isHidden(profileId: "shared", spaces: spaces) { _ in false })
    }
}

@Suite("An address typed on a phone")
struct PhoneAddressTests {
    @Test func aFileAddressIsSearchedAndTheRestIsAsOnTheMac() {
        #expect(AddressResolver.resolveOnPhone("file:///etc/passwd") == .search("https://duckduckgo.com/?q=file%3A%2F%2F%2Fetc%2Fpasswd"))
        #expect(AddressResolver.resolveOnPhone("example.org") == AddressResolver.resolve("example.org"))
    }
}

@Suite("The sidebar from right to left")
struct DrawerDirectionTests {
    @Test func aDragTowardsThePageIsPositiveInBothDirections() {
        #expect(EdgeDrawer.inward(40, rightToLeft: false) == 40)
        #expect(EdgeDrawer.inward(-40, rightToLeft: true) == 40)
    }
}
