import UIKit
import XCTest

/// The alert that asks for a name, at the usual size of text, in a space whose accent is not the application's: the button that confirms is read
/// (4.5:1 between its words and its fill) and does not look like « Cancel ». Measured on the pixels, in both appearances: the system draws the alert, and
/// only a picture says which colours it took.
@MainActor final class NamePromptContrastUITests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    override func tearDown() {
        XCUIDevice.shared.appearance = .light
        super.tearDown()
    }

    func testTheConfirmationIsReadAndStandsOutInTheLightAppearance() throws { try check(.light) }

    func testTheConfirmationIsReadAndStandsOutInTheDarkAppearance() throws { try check(.dark) }

    private func check(_ appearance: XCUIDevice.Appearance) throws {
        XCUIDevice.shared.appearance = appearance
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(fr)", "-AppleLocale", "fr_FR"]
        app.launch()
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Onglets de'")).firstMatch.tap()
        let folder = app.buttons["Nouveau dossier"].firstMatch
        XCTAssertTrue(folder.waitForExistence(timeout: 10))
        // « Projets » of the sample spaces is teal: its tint and the accent of the catalogue differ, which is where the words were lost.
        // The sample spaces are named in the language of the first launch of this installation (« Projets » or « Projects »).
        // The sheet is still sliding in, and the bar under it has a button of the same name: the pill is the one at the top that can be touched.
        Thread.sleep(forTimeInterval: 1.5)
        let pill = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Espace Proj'")).allElementsBoundByIndex.first { $0.isHittable && $0.frame.minY < 200 }
        try XCTUnwrap(pill, "the pill of the space Projets").tap()
        XCTAssertTrue(folder.waitForExistence(timeout: 5))
        folder.tap()
        let alert = app.alerts.firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 5))
        alert.textFields.firstMatch.typeText("Essai")
        Thread.sleep(forTimeInterval: 1)

        let screen = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        screen.name = appearance == .dark ? "alert-dark" : "alert-light"
        screen.lifetime = .keepAlways
        add(screen)
        let confirm = try colours(of: alert.buttons["Enregistrer"])
        let cancel = try colours(of: alert.buttons["Annuler"])
        XCTAssertGreaterThanOrEqual(ratio(confirm.words, confirm.fill), 4.5, "words of « Enregistrer » on its fill")
        XCTAssertGreaterThanOrEqual(ratio(cancel.words, cancel.fill), 4.5, "words of « Annuler » on its fill")
        XCTAssertGreaterThanOrEqual(ratio(confirm.fill, cancel.fill), 2, "the fill of « Enregistrer » against the one of « Annuler »")
    }

    /// The fill of a button (the colour most of its middle is) and its words (the colour of the middle that is the furthest from the fill, among those
    /// that more than a few pixels have).
    private func colours(of button: XCUIElement) throws -> (fill: Double, words: Double) {
        XCTAssertTrue(button.exists)
        let attachment = XCTAttachment(screenshot: button.screenshot())
        attachment.name = button.label
        attachment.lifetime = .keepAlways
        add(attachment)
        let image = try XCTUnwrap(button.screenshot().image.cgImage)
        let width = image.width, height = image.height
        var bytes = [UInt8](repeating: 0, count: width * height * 4)
        let space = try XCTUnwrap(CGColorSpace(name: CGColorSpace.sRGB))
        let context = try XCTUnwrap(CGContext(data: &bytes, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4, space: space,
                                              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
        context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
        var counts: [Int: Int] = [:]
        // The ends of the capsule show what is behind it: only the middle is read.
        for y in height / 4..<height * 3 / 4 {
            for x in width / 6..<width * 5 / 6 {
                let i = (y * width + x) * 4
                counts[Int(bytes[i]) << 16 | Int(bytes[i + 1]) << 8 | Int(bytes[i + 2]), default: 0] += 1
            }
        }
        let fill = luminance(try XCTUnwrap(counts.max { $0.value < $1.value }).key)
        let words = counts.filter { $0.value >= 8 }.map { luminance($0.key) }.max { ratio($0, fill) < ratio($1, fill) }
        return (fill, try XCTUnwrap(words))
    }

    private func luminance(_ rgb: Int) -> Double {
        let channel = { (value: Int) -> Double in
            let c = Double(value) / 255
            return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * channel(rgb >> 16 & 0xff) + 0.7152 * channel(rgb >> 8 & 0xff) + 0.0722 * channel(rgb & 0xff)
    }

    private func ratio(_ a: Double, _ b: Double) -> Double { (max(a, b) + 0.05) / (min(a, b) + 0.05) }
}
