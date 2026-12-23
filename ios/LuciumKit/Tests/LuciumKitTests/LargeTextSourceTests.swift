import Foundation
import XCTest

/// Guards for the accessibility sizes of text, read from the sources like `DesignTokensTests`: they prove that each fix is still wired, not what the
/// screen draws (that takes a simulator).
final class LargeTextSourceTests: XCTestCase {
    private func source(_ name: String) throws -> String {
        let folder = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        return try String(contentsOf: folder.appendingPathComponent("Lucium/\(name)"), encoding: .utf8)
    }

    /// The text between two markers: the body of one member.
    private func part(_ name: String, from start: String, to end: String) throws -> String {
        let text = try source(name)
        let lower = try XCTUnwrap(text.range(of: start), start).lowerBound
        let upper = try XCTUnwrap(text.range(of: end, range: lower..<text.endIndex), end).lowerBound
        return String(text[lower..<upper])
    }

    func testTheChipsScrollSidewaysAndKeepTheirWords() throws {
        let chips = try part("CommandBar.swift", from: "private var chips", to: "// MARK: Results")
        XCTAssertTrue(chips.contains("ScrollView(.horizontal"))
        XCTAssertTrue(chips.contains(".fixedSize()"))
        XCTAssertFalse(chips.contains(".frame(height:"))
    }

    func testTheFieldOfTheCommandBarGrows() throws {
        XCTAssertFalse(try part("CommandBar.swift", from: "private var field", to: "private var chips").contains(".frame(height:"))
    }

    func testTheButtonsOfTheSheetStack() throws {
        XCTAssertTrue(try part("TabsSheet.swift", from: "private var footer", to: ".background(.bar)").contains("VStackLayout"))
    }

    func testTheSwitchGoesUnderItsWordsEverywhere() throws {
        XCTAssertTrue(try source("BrowserScreen.swift").contains(".toggleStyle(LargeTextToggleStyle())"))
    }

    func testAOneWordValueShrinksInsteadOfBeingCut() throws {
        XCTAssertTrue(try source("SettingsScreen.swift").contains("Text(verbatim: SearchEngine.name(forTemplate: model.searchTemplate)).wholeWord()"))
    }

    func testAHostIsNeverCutInsideAName() throws {
        XCTAssertTrue(try source("TabRows.swift").contains("HostText(host: host)"))
        XCTAssertFalse(try source("CommandBar.swift").contains("detail: Text(verbatim: AddressResolver.host(of:"))
    }

    func testTheIconOfARowSitsOnItsFirstLine() throws {
        XCTAssertTrue(try source("TabRows.swift").contains(".onFirstLine(titleLine)"))
        XCTAssertTrue(try source("CommandBar.swift").contains("icon.onFirstLine(bodyLine)"))
    }

    func testTheSpacesMenuOfTheSidewaysBarTicksTheOneInUse() throws {
        let menu = try part("BottomBar.swift", from: "private var spacesMenu", to: "private var addressPill")
        XCTAssertTrue(menu.contains("Picker("))
        XCTAssertTrue(menu.contains("model.activeSpace.id }"))
    }
}
