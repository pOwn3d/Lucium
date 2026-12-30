import XCTest

/// Temporary diagnostic (to be reverted).
final class ZZDiagUITests: XCTestCase {
    func testEdgeDrags() {
        for round in 1...40 {
            let app = XCUIApplication()
            app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
            app.launch()
            XCTAssertTrue(app.buttons["Show the sidebar"].firstMatch.waitForExistence(timeout: 30))
            let origin = app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.45))
            let drawer = app.descendants(matching: .any).matching(identifier: "edge-drawer").firstMatch
            var tries = 0
            repeat {
                tries += 1
                NSLog("DIAG round %d try %d drag", round, tries)
                print("DIAG round \(round) try \(tries) drag at \(Date().timeIntervalSince1970)")
                origin.withOffset(CGVector(dx: 3, dy: 0)).press(forDuration: 0.1, thenDragTo: origin.withOffset(CGVector(dx: 260, dy: 0)))
            } while !drawer.waitForExistence(timeout: 3) && tries < 3
            print("DIAG round \(round) tries=\(tries) drawer=\(drawer.exists)")
            if round == 1 || round == 2 { print("DIAG tree\n" + app.debugDescription.split(separator: "\n").map { "DIAG \($0)" }.joined(separator: "\n")) }
            app.terminate()
        }
    }
}
