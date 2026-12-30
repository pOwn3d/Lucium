import XCTest

/// Temporary diagnostic (to be reverted): what else of the bar is still in the tree with the sidebar out.
final class ZZDiagUITests: XCTestCase {
    func testWhatIsLeftOfTheBar() {
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        XCTAssertTrue(app.buttons["Show the sidebar"].firstMatch.waitForExistence(timeout: 30))
        let origin = app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.45))
        origin.withOffset(CGVector(dx: 3, dy: 0)).press(forDuration: 0.1, thenDragTo: origin.withOffset(CGVector(dx: 300, dy: 0)))
        XCTAssertTrue(app.descendants(matching: .any).matching(identifier: "edge-drawer").firstMatch.waitForExistence(timeout: 5))
        sleep(1)
        print("DIAG left=\(["Reload", "Search or enter an address", "Tabs of Work", "Space Home", "Page actions", "Show the sidebar"].filter { app.buttons[$0].firstMatch.exists })")
    }
}
