import Foundation
import XCTest
@testable import LuciumKit

/// The rules behind the iOS boards of 24 December 2026 (IP01, IP02, ER01, HI01, IP04).
final class IOSBoards1128Tests: XCTestCase {
    private var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        return calendar
    }

    func testAnIPadInPortraitHasTheSidebarAndANarrowWindowDoesNot() {
        XCTAssertEqual(NavigationLayout.choose(width: 834, height: 1194, regularWidth: true, regularHeight: true), .sidebar)
        XCTAssertEqual(NavigationLayout.choose(width: 694, height: 1194, regularWidth: true, regularHeight: true), .bottomBar)
    }

    func testTheSidebarStartsOpenInLandscapeFoldedInPortraitAndKeepsEachChoice() {
        var preference = SidebarPreference()
        XCTAssertTrue(preference.isShown(portrait: false))
        XCTAssertFalse(preference.isShown(portrait: true))
        preference.set(true, portrait: true)
        preference.set(false, portrait: false)
        XCTAssertTrue(preference.isShown(portrait: true))
        XCTAssertFalse(preference.isShown(portrait: false))
    }

    func testEachFamilyOfErrorHasItsIcon() {
        func icon(_ kind: LoadFailure.Kind, _ address: String = "https://meteo.example/") -> String { LoadFailure(kind: kind, address: address).iconName }
        XCTAssertEqual(icon(.offline), "icon-err-offline")
        XCTAssertEqual(icon(.timedOut), "icon-err-timeout")
        XCTAssertEqual(icon(.hostNotFound), "icon-err-notfound")
        XCTAssertEqual(icon(.badAddress), "icon-err-address")
        XCTAssertEqual(icon(.certificate), "icon-err-cert")
        XCTAssertEqual(icon(.tooManyRedirects), "icon-err-redirect")
        XCTAssertEqual(icon(.cannotConnect, "http://imprimante.local/"), "icon-err-local")
        XCTAssertEqual(icon(.certificate, "https://imprimante.local/"), "icon-err-cert")
    }

    func testADayOfTheLastWeekHasItsNameAndAnOlderOneOnlyItsDate() {
        let now = Date(timeIntervalSince1970: 1_798_200_000)
        func entry(daysAgo: Int) -> HistoryEntry {
            HistoryEntry(url: "https://a.example/\(daysAgo)", title: "", visitCount: 1, lastVisitAt: (now.timeIntervalSince1970 - Double(daysAgo) * 86_400) * 1000)
        }
        let days = HistoryDay.group([0, 1, 6, 7].map(entry), calendar: calendar, now: now.timeIntervalSince1970 * 1000)
        XCTAssertEqual(days.map(\.label), [.today, .yesterday, .weekday, .date])
    }

    func testClearingASpanForgetsOnlyWhatWasVisitedSinceItsStart() {
        let now = 1_798_200_000_000.0
        var book = HistoryBook()
        _ = book.visit(url: "https://old.example/", title: "", profileId: "p", at: now - 2 * 3_600_000)
        _ = book.visit(url: "https://new.example/", title: "", profileId: "p", at: now - 60_000)
        XCTAssertTrue(book.clear(profileId: "p", since: HistoryClearSpan.lastHour.start(calendar: calendar, now: now)))
        XCTAssertEqual(book.entries(profileId: "p", matching: "", limit: 10, now: now).map(\.url), ["https://old.example/"])
        XCTAssertTrue(book.clear(profileId: "p", since: HistoryClearSpan.all.start(calendar: calendar, now: now)))
        XCTAssertEqual(book.count(profileId: "p", now: now), 0)
        XCTAssertFalse(book.clear(profileId: "p", since: 0))
    }

    func testAMarkdownLinkCannotBeEndedEarlyByTheTitleOrTheAddress() throws {
        let url = try XCTUnwrap(URL(string: "https://a.example/x_(y)"))
        XCTAssertEqual(PageShare.markdownLink(title: "a ] b\nc", url: url), "[a \\] b c](https://a.example/x_%28y%29)")
        XCTAssertEqual(PageShare.markdownLink(title: "", url: try XCTUnwrap(URL(string: "https://a.example/"))), "[https://a.example/](https://a.example/)")
    }

    func testTheInkOfTheDarkAccentIsTheOneOfTheBoards() {
        XCTAssertEqual(SpaceAccent.onAccent(dark: true), HexColor(red: 0x0c, green: 0x0f, blue: 0x1a))
    }
}
