import XCTest

/// The search engines at the largest size of text, for a profile that may follow the default one: the row that says so holds its words in the list, as
/// the others do (drawn too wide, it was cut at both edges of the card).
@MainActor final class WholeWordsUITests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    func testTheRowOfTheInheritedEngineStaysInItsCardWithTheNameOnALineOfItsOwn() throws {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR",
                               "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        app.launch()
        // The default profile inherits from nobody: « Projets » of the sample spaces has a profile of its own.
        // Named in the language of the first launch of this installation (« Projets » or « Projects »).
        let space = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Espace Proj'")).firstMatch
        XCTAssertTrue(space.waitForExistence(timeout: 10))
        space.tap()
        app.buttons["Réglages"].firstMatch.tap()
        let engines = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Moteur de recherche'")).firstMatch
        if !engines.waitForExistence(timeout: 5) {
            let missing = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            missing.name = "missing"
            missing.lifetime = .keepAlways
            add(missing)
        }
        XCTAssertTrue(engines.exists)
        engines.tap()
        let inherited = app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Comme le profil'")).firstMatch
        XCTAssertTrue(inherited.waitForExistence(timeout: 5))
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = "search-engines"
        shot.lifetime = .keepAlways
        add(shot)
        // In brackets after the words, the name of the engine was wider than the row and hyphenated.
        XCTAssertFalse(inherited.label.contains("("), inherited.label)
        // The card of the list is inset from the screen, and its words from the card: about 36 points on each side.
        let screen = app.windows.firstMatch.frame.width
        XCTAssertGreaterThanOrEqual(inherited.frame.minX, 30, "inherited \(inherited.frame)")
        XCTAssertLessThanOrEqual(inherited.frame.maxX, screen - 30, "inherited \(inherited.frame) in \(screen)")
    }
}
