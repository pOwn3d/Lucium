import XCTest

/// TEMPORARY (LUC-1136): prints what the audit finds and keeps pictures, to be read from the CI run. Removed before review.
@MainActor final class ZZDiagUITests: XCTestCase {
    override func setUp() { continueAfterFailure = true }

    private func launch(_ extra: [String] = []) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR"] + extra
        app.launch()
        XCTAssertTrue(app.buttons["Actions sur la page"].firstMatch.waitForExistence(timeout: 30))
        sleep(1)
        return app
    }

    private func shoot(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    private func audit(_ app: XCUIApplication, _ name: String) {
        do {
            try app.performAccessibilityAudit { issue in
                let element = issue.element
                print("DIAG[\(name)] type=\(issue.auditType.rawValue) label=\(element?.label ?? "-") frame=\(element?.frame ?? .zero) | \(issue.compactDescription) | \(issue.detailedDescription)")
                return true
            }
        } catch { print("DIAG[\(name)] audit error \(error)") }
    }

    private func settings(_ app: XCUIApplication) -> Bool {
        let gear = app.buttons["Réglages"].firstMatch
        guard gear.waitForExistence(timeout: 10) else { return false }
        gear.tap()
        sleep(1)
        return true
    }

    func testFirstScreen() {
        let app = launch()
        shoot("first")
        audit(app, "first")
    }

    func testSettings() {
        let app = launch()
        guard settings(app) else { return }
        shoot("settings")
        audit(app, "settings")
    }

    func testLargestText() {
        let app = launch(["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"])
        shoot("first-ax5")
        guard settings(app) else { return }
        shoot("settings-ax5")
    }

    func testSidebarTree() {
        let app = launch()
        let opener = app.buttons["Afficher la barre latérale"].firstMatch
        guard opener.exists else { return }
        opener.tap()
        sleep(3)
        shoot("sidebar")
        print("DIAG[tree] \(app.debugDescription)")
    }
}
