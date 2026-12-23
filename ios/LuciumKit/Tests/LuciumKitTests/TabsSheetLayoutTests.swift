import XCTest
@testable import LuciumKit

final class TabsSheetLayoutTests: XCTestCase {
    func testPortraitAndIPadKeepTheirLayout() {
        for largeText in [false, true] {
            XCTAssertEqual(TabsSheetLayout.choose(compactHeight: false, largeText: largeText),
                           TabsSheetLayout(topBar: false, twoColumns: false, searchInTopBar: false, favoritesLast: false, showsProfile: true, singleRowBar: false))
        }
    }

    func testAPhoneHeldSidewaysHasTwoColumnsAndOneColumnWithTheLargestText() {
        XCTAssertEqual(TabsSheetLayout.choose(compactHeight: true, largeText: false),
                       TabsSheetLayout(topBar: true, twoColumns: true, searchInTopBar: true, favoritesLast: false, showsProfile: false, singleRowBar: true))
        XCTAssertEqual(TabsSheetLayout.choose(compactHeight: true, largeText: true),
                       TabsSheetLayout(topBar: true, twoColumns: false, searchInTopBar: false, favoritesLast: true, showsProfile: false, singleRowBar: true))
    }

    func testTheBarLeavesOnTheWayDownAndComesBackOnTheWayUp() {
        var bar = BarCollapse()
        bar.scrolled(to: 10, end: 1000, byFinger: true)
        XCTAssertFalse(bar.hidden)
        bar.scrolled(to: 60, end: 1000, byFinger: true)
        XCTAssertTrue(bar.hidden)
        bar.scrolled(to: 200, end: 1000, byFinger: true)
        bar.scrolled(to: 190, end: 1000, byFinger: true)
        XCTAssertTrue(bar.hidden, "a small move back is not enough")
        bar.scrolled(to: 150, end: 1000, byFinger: true)
        XCTAssertFalse(bar.hidden)
    }

    func testTheTopOfThePageATouchAndAShortPageShowTheBar() {
        var bar = BarCollapse()
        bar.scrolled(to: 100, end: 1000, byFinger: true)
        bar.scrolled(to: 0, end: 1000, byFinger: false)
        XCTAssertFalse(bar.hidden, "the top of the page")
        bar.scrolled(to: 100, end: 1000, byFinger: true)
        bar.reveal()
        XCTAssertFalse(bar.hidden)
        var short = BarCollapse()
        short.scrolled(to: 50, end: 60, byFinger: true)
        XCTAssertFalse(short.hidden)
    }

    func testTheEndOfThePageDoesNotBringTheBarBack() {
        var bar = BarCollapse()
        bar.scrolled(to: 500, end: 500, byFinger: true)
        bar.scrolled(to: 500, end: 500, byFinger: true)
        XCTAssertTrue(bar.hidden)
        bar.scrolled(to: 444, end: 444, byFinger: true)  // the page grew by the height of the bar
        XCTAssertTrue(bar.hidden)
    }

    func testAScrollTheFingerDidNotMakeChangesNothing() {
        var bar = BarCollapse()
        bar.scrolled(to: 300, end: 1000, byFinger: false)
        XCTAssertFalse(bar.hidden)
    }
}
