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
            let drawer = app.descendants(matching: .any).matching(identifier: "edge-drawer").firstMatch
            func look(_ moment: String) {
                let names = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'sidebar'")).allElementsBoundByIndex.map { "\($0.label)[\($0.identifier)]" }
                print("DIAG[drag \(round) \(moment)] drawer=\(drawer.exists) buttons=\(names)")
                let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
                shot.name = "drag-\(round)-\(moment)"
                shot.lifetime = .keepAlways
                add(shot)
            }
            look("at-once")
            sleep(4)
            look("later")
            if drawer.exists {
                app.buttons["Hide the sidebar"].firstMatch.tap()
                sleep(2)
                look("after-hide")
            }
            app.terminate()
        }
    }
}
