import XCTest

/// Temporary diagnostic (to be reverted).
final class ZZDiagUITests: XCTestCase {
    /// The brightness of one point of the screen, 0 to 255: the page is dimmed when the sidebar is really drawn.
    private func brightness(x: CGFloat, y: CGFloat) -> Int {
        let image = XCUIScreen.main.screenshot().image
        guard let cg = image.cgImage else { return -1 }
        var pixel = [UInt8](repeating: 0, count: 4)
        let context = CGContext(data: &pixel, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(),
                                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.draw(cg, in: CGRect(x: -x * image.scale, y: -(CGFloat(cg.height) - y * image.scale - 1), width: CGFloat(cg.width), height: CGFloat(cg.height)))
        return (Int(pixel[0]) + Int(pixel[1]) + Int(pixel[2])) / 3
    }

    func testVariants() {
        for round in 0..<44 {
            let variant = round % 4
            let app = XCUIApplication()
            app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US", "-diagVariant", "\(variant)"]
            app.launch()
            XCTAssertTrue(app.buttons["Show the sidebar"].firstMatch.waitForExistence(timeout: 30))
            let origin = app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.45))
            let drawer = app.descendants(matching: .any).matching(identifier: "edge-drawer").firstMatch
            let before = brightness(x: 390, y: 400)
            origin.withOffset(CGVector(dx: 3, dy: 0)).press(forDuration: 0.1, thenDragTo: origin.withOffset(CGVector(dx: 260, dy: 0)))
            let found = drawer.waitForExistence(timeout: 3)
            let after = brightness(x: 390, y: 400)
            let sidebar = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'sidebar'")).allElementsBoundByIndex.map { "\($0.label)[\($0.identifier)]" }
            let settings = app.buttons["Settings"].firstMatch.exists && !app.descendants(matching: .any).matching(identifier: "edge-drawer").buttons["Settings"].firstMatch.exists
            var later = found
            if !found { sleep(5); later = drawer.exists }
            print("DIAG r=\(round) v=\(variant) found=\(found) later=\(later) light=\(before)->\(after) settings=\(settings) sidebar=\(sidebar)")
            app.terminate()
        }
    }
}
