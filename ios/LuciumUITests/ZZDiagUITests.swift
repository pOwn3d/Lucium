import XCTest

/// TEMPORARY (LUC-1136): which button still says « Show the sidebar » once a drag has brought it out. Removed before review.
@MainActor final class ZZDiagUITests: XCTestCase {
    func testSidebarAfterADrag() {
        for round in 1...4 {
            let app = XCUIApplication()
            app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
            app.launch()
            guard app.buttons["Show the sidebar"].firstMatch.waitForExistence(timeout: 30) else { print("DIAG[drag \(round)] no opener"); continue }
            let window = app.windows.firstMatch
            let edge = window.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.45))
            edge.withOffset(CGVector(dx: 3, dy: 0)).press(forDuration: 0.1, thenDragTo: edge.withOffset(CGVector(dx: 300, dy: 0)))
            sleep(4)
            let drawer = app.descendants(matching: .any).matching(identifier: "edge-drawer").firstMatch
            print("DIAG[drag \(round)] drawer=\(drawer.exists ? "\(drawer.frame)" : "none")")
            for button in app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'sidebar'")).allElementsBoundByIndex {
                print("DIAG[drag \(round)] button label=\(button.label) id=\(button.identifier) frame=\(button.frame)")
            }
            let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            shot.name = "drag-\(round)"
            shot.lifetime = .keepAlways
            add(shot)
            app.terminate()
        }
    }
}
