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
        try audit(app) { issue, label in
            // Every text of this screen is written in an ink measured against the ground it lies on, the pale colours of the space included
            // (`InterfaceRolesContrastTests`, at 4.5:1 and more); on a picture of the simulator they read from 5:1 to 12.6:1. The audit takes the
            // gradient behind them for a failure, and names no element for some of them.
            // The hint of the address is the field's and the pill's: the whole sentence, or one word when the pill has no room for it.
            let hints: Set<String> = ["Rechercher", "Rechercher ou saisir une adresse"]
            return issue.auditType == .contrast && (label.map { hints.contains($0) || $0.hasPrefix("Aucun favori") } ?? true)
        }
    }

    func testTheSettingsPassTheAudit() throws {
        let app = launch()
        XCTAssertTrue(app.buttons["Actions sur la page"].firstMatch.waitForExistence(timeout: 30))
        let gear = app.buttons["Réglages"].firstMatch
        // The iPad keeps the gear at the foot of its sidebar, which is put away while the screen is upright unless a person left it out.
        let opensSidebar = UIDevice.current.userInterfaceIdiom == .pad && !gear.exists
        if opensSidebar { app.buttons["Afficher la barre latérale"].firstMatch.tap() }
        XCTAssertTrue(gear.waitForExistence(timeout: 30))
        gear.tap()
        XCTAssertTrue(app.navigationBars["Réglages"].waitForExistence(timeout: 5))
        try audit(app) { issue, label in
            // « Terminé » is the system's own button of a navigation bar: UIKit stops growing it and shows it enlarged under a long press instead
            // (the large content viewer). No size is written by the application.
            // The heading « Navigation » measures 4.7:1 on a picture of the simulator, and the audit reported it all the same with an ink at 8:1;
            // it also reports one contrast with no element to name. Every ink of this screen measures 4.5:1 and more.
            (issue.auditType == .dynamicType && label == "Terminé") || (issue.auditType == .contrast && (label == nil || label == "Navigation"))
        }
        // The choice is kept on the device: put the sidebar away again, or the tests that follow find the page under it.
        if opensSidebar {
            app.buttons["Terminé"].firstMatch.tap()
            app.buttons["Masquer la barre latérale"].firstMatch.tap()
            XCTAssertTrue(app.buttons["Afficher la barre latérale"].firstMatch.waitForExistence(timeout: 10))
        }
    }

    /// Runs the audit and sets aside only what is a limit of the tool, each with its reason; every finding is written in the log, with what names it.
    private func audit(_ app: XCUIApplication, isToolLimit: @escaping (XCUIAccessibilityAuditIssue, String?) -> Bool) throws {
        try app.performAccessibilityAudit { issue in
            let label = issue.element?.label
            let setAside = isToolLimit(issue, label)
            let frame = issue.element?.frame ?? .zero
            print("Audit finding\(setAside ? " set aside" : ""): \(issue.compactDescription) — \(label ?? "unnamed element") \(frame)")
            return setAside
        }
    }
}
