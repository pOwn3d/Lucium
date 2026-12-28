import XCTest

/// Apple's own accessibility audit of the first screen and of the settings (labels, targets, contrast, clipped text). It does not replace listening to
/// VoiceOver on a device (docs/ios.md, section 14).
@MainActor final class AccessibilityAuditUITests: XCTestCase {
    override func setUp() { continueAfterFailure = true }

    private func launch() -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR"]
        app.launch()
        return app
    }

    func testTheFirstScreenPassesTheAudit() throws {
        let app = launch()
        XCTAssertTrue(app.buttons["Actions sur la page"].firstMatch.waitForExistence(timeout: 30))
        try app.performAccessibilityAudit()
    }

    func testTheSettingsPassTheAudit() throws {
        let app = launch()
        let gear = app.buttons["Réglages"].firstMatch
        XCTAssertTrue(gear.waitForExistence(timeout: 30))
        gear.tap()
        XCTAssertTrue(app.navigationBars["Réglages"].waitForExistence(timeout: 5))
        try app.performAccessibilityAudit()
    }
}
