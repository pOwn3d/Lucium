import Foundation
import XCTest

/// The iOS counterpart of `src/renderer/stylesheets.test.ts`: a view names a role of `Tokens.swift` (a radius, a gap, a status colour), never a
/// number or a colour of its own. Reads the sources of the application, so it runs with `swift test`, with no simulator.
final class DesignTokensTests: XCTestCase {
    private static let appFolder: URL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("Lucium")

    /// The files that may write a value: the tokens themselves.
    private static let allowed: Set<String> = ["Tokens.swift"]

    private static func sources() throws -> [(name: String, lines: [String])] {
        let names = try FileManager.default.contentsOfDirectory(atPath: appFolder.path).filter { $0.hasSuffix(".swift") && !allowed.contains($0) }.sorted()
        return try names.map { ($0, try String(contentsOf: appFolder.appendingPathComponent($0), encoding: .utf8).components(separatedBy: "\n")) }
    }

    /// Lines of `lines` that match `pattern`, comments excluded, as "File:line: text".
    static func violations(of pattern: String, in files: [(name: String, lines: [String])]) -> [String] {
        let regex = try! NSRegularExpression(pattern: pattern)
        var found: [String] = []
        for file in files {
            for (index, line) in file.lines.enumerated() {
                let code = line.components(separatedBy: "//").first ?? line
                if regex.firstMatch(in: code, range: NSRange(code.startIndex..., in: code)) != nil { found.append("\(file.name):\(index + 1): \(line.trimmingCharacters(in: .whitespaces))") }
            }
        }
        return found
    }

    func testTheTokensFileExistsAndTheScanSeesTheSources() throws {
        XCTAssertTrue(FileManager.default.fileExists(atPath: Self.appFolder.appendingPathComponent("Tokens.swift").path))
        XCTAssertGreaterThan(try Self.sources().count, 20, "the scan found too few files: the path is wrong")
    }

    func testNoCornerRadiusIsWrittenByHand() throws {
        XCTAssertEqual(Self.violations(of: #"cornerRadius:\s*[0-9]|cornerRadius:\s*size\s*\*"#, in: try Self.sources()), [], "use Radius.s / m / l / xl")
    }

    func testNoColourIsWrittenByHand() throws {
        let hand = #"Color\(\.sRGB|Color\(red:|Color\(white:|Color\.(black|white|red|orange|green|blue|yellow|gray|indigo|pink|purple|teal|mint|cyan|brown)\b|\.(foregroundStyle|tint|fill|background)\(\.(black|white|red|orange|green|blue|yellow|gray|indigo|pink|purple|teal|mint|cyan|brown)\)|#[0-9a-fA-F]{6}"#
        XCTAssertEqual(Self.violations(of: hand, in: try Self.sources()), [], "use a role of Tokens.swift (Color.danger, .success, .pinned…) or the system's semantic colours")
    }

    func testTheAccentIsTheOneOfTheSpaceNeverTheFixedOneOfTheCatalogue() throws {
        XCTAssertEqual(Self.violations(of: #"Color\.accentColor|\.tint\(\.accentColor\)|\.accentColor\b"#, in: try Self.sources()), [], "use .accentFill / .accentText / .onAccent (SpaceAccentStyle.swift): they follow the hue of the space")
    }

    /// The system's secondary colour is 3.4:1 on a light ground (card 2072). A dimmed control (`.secondary.opacity`) and a drawing that says nothing are exempt.
    func testNoSystemSecondaryColourIsUsedForText() throws {
        let system = #"foregroundStyle\((Color)?\.(secondary|tertiary)\)|AnyShapeStyle\(\.secondary\)|secondaryLabel|tertiaryLabel|placeholderText|\? \.primary : \.secondary"#
        let files = try Self.sources().filter { $0.name != "PrivacyCover.swift" }
        XCTAssertEqual(Self.violations(of: system, in: files), [], "use .secondaryText, .fieldHint or .tintedSecondaryText (Tokens.swift)")
    }

    /// Every filled button writes its label in the ink of the accent: the system's white is 2.95:1 on the light accent of the dark scheme.
    func testEveryFilledButtonHasTheInkOfTheAccent() throws {
        for file in try Self.sources() {
            let code = file.lines.map { $0.components(separatedBy: "//").first ?? $0 }.joined(separator: "\n")
            let buttons = code.components(separatedBy: ".buttonStyle(.borderedProminent)").dropLast()
            for before in buttons {
                let label = before.components(separatedBy: "Button").last ?? ""
                XCTAssertTrue(label.contains(".foregroundStyle(.onAccent)") || label.contains("AnyShapeStyle(.onAccent)"), "\(file.name): a filled button without .onAccent")
            }
            for after in code.components(separatedBy: ".buttonStyle(.borderedProminent)").dropFirst() {
                XCTAssertTrue(after.drop(while: \.isWhitespace).hasPrefix(".tint(AccentFill())"), "\(file.name): a filled button that is not the accent of the space")
            }
        }
    }

    /// A sheet or a cover inherits the accent of the space only when the modifier is outside the modifier that presents it (card 2072: two accents).
    func testTheAccentOfTheSpaceWrapsEverySheetAndCover() throws {
        let screen = try XCTUnwrap(try Self.sources().first { $0.name == "BrowserScreen.swift" }).lines.joined(separator: "\n")
        let body = try XCTUnwrap(screen.components(separatedBy: "private var switchedOffShown").first)
        let accent = try XCTUnwrap(body.range(of: ".spaceAccent(of:"))
        for presentation in [".sheet(isPresented:", ".fullScreenCover(isPresented:", ".alert("] {
            let last = try XCTUnwrap(body.range(of: presentation, options: .backwards))
            XCTAssertLessThan(last.lowerBound, accent.lowerBound, "\(presentation) is outside the accent")
        }
    }

    /// Card 2086: « Appairer » is the filled button of the mockup AP03, « Annuler » is not; the code is drawn in two groups.
    func testThePairingSheetHasAFilledAcceptButtonAndAGroupedCode() throws {
        let sheet = try XCTUnwrap(try Self.sources().first { $0.name == "SyncPairingSheet.swift" }).lines.joined(separator: "\n")
        let section = try XCTUnwrap(sheet.components(separatedBy: "func compareSection").last?.components(separatedBy: "func recoveryButton").first)
        let accept = try XCTUnwrap(section.range(of: "sync.pairing.compare.accept"))
        let filled = try XCTUnwrap(section.range(of: ".buttonStyle(.borderedProminent)"))
        let cancel = try XCTUnwrap(section.range(of: "sync.pairing.compare.cancel"))
        XCTAssertTrue(accept.lowerBound < filled.lowerBound && filled.upperBound < cancel.lowerBound)
        XCTAssertEqual(section.components(separatedBy: ".borderedProminent").count, 2)
        XCTAssertNotNil(section.range(of: ".buttonStyle(.bordered)", range: cancel.upperBound..<section.endIndex), "« Annuler » is a secondary button")
        XCTAssertTrue(section.contains("design: .monospaced"))
        // « 1 bis. Saisir un code »: its « Appairer » is filled too.
        let typed = try XCTUnwrap(sheet.components(separatedBy: "var typeSection").last?.components(separatedBy: "func submitTyped").first)
        XCTAssertTrue(typed.contains(".buttonStyle(.borderedProminent)"), "the typed code's « Appairer » is the main button")
        XCTAssertTrue(section.contains("SyncPairingCompare.display(proposal.code)"))
    }

    /// The second line of the command bar follows the tint of its row (the ratio itself is in `InterfaceRolesContrastTests`, at the same 14 %).
    func testTheDetailOfARowOfTheCommandBarFollowsItsTint() throws {
        let bar = try XCTUnwrap(try Self.sources().first { $0.name == "CommandBar.swift" }).lines.joined(separator: "\n")
        XCTAssertTrue(bar.contains("Color.rowDetail(chosen: selected || chosen)"))
        XCTAssertTrue(bar.contains("selected || chosen ? AnyShapeStyle(.accentFill.opacity(0.14))"))
    }

    func testTheScanSeesAViolation() {
        let sample = [(name: "Sample.swift", lines: ["Text(\"x\").foregroundStyle(.red)", "RoundedRectangle(cornerRadius: 12)", "Color.accentColor // Color.red"])]
        XCTAssertEqual(Self.violations(of: #"cornerRadius:\s*[0-9]"#, in: sample).count, 1)
        XCTAssertEqual(Self.violations(of: #"\.(foregroundStyle)\(\.(red)\)"#, in: sample).count, 1)
        XCTAssertEqual(Self.violations(of: #"Color\.(red)\b"#, in: sample).count, 0, "a comment is not code")
    }
}
