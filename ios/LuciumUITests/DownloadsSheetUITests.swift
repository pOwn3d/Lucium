import XCTest

/// The empty list of downloads at the largest size of text: its sentence and the one of the foot do not cover each other.
@MainActor final class DownloadsSheetUITests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    func testTheEmptySentenceAndTheFootDoNotOverlapAtTheLargestSizeOfText() {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR",
                               "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        app.launch()
        let more = app.buttons["Actions sur la page"].firstMatch
        XCTAssertTrue(more.waitForExistence(timeout: 10))
        more.tap()
        let downloads = app.buttons["Téléchargements"].firstMatch
        // The menu is longer than the screen at this size.
        if !downloads.waitForExistence(timeout: 3) { app.swipeUp() }
        XCTAssertTrue(downloads.waitForExistence(timeout: 3))
        downloads.tap()
        let empty = app.staticTexts["downloads-empty"]
        XCTAssertTrue(empty.waitForExistence(timeout: 5))
        let foot = app.staticTexts["downloads-where"]
        // A list only builds the rows near the screen.
        if !foot.exists { app.swipeUp() }
        XCTAssertTrue(foot.waitForExistence(timeout: 3))
        XCTAssertFalse(empty.frame.intersects(foot.frame), "empty \(empty.frame), foot \(foot.frame)")
    }
}
