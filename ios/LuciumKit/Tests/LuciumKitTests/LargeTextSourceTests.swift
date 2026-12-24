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

    /// A `lineLimit` of the row goes down to the views inside it: the cuts of a host on two lines were reduced to their first part.
    func testNoLineLimitReducesAHostToItsFirstPart() throws {
        XCTAssertTrue(try source("HostText.swift").contains("Text(verbatim: lines).lineLimit(nil).fixedSize()"))
        XCTAssertFalse(try source("TabRows.swift").contains("detail(shown: shown).font(.caption).foregroundStyle(.secondaryText).lineLimit("))
    }

    func testEveryLineThatShowsAHostUsesTheViewThatKeepsItWhole() throws {
        for name in ["ArchiveScreen.swift", "KeptPagesScreen.swift", "CommandBar.swift", "TabRows.swift"] {
            let text = try source(name)
            XCTAssertTrue(text.contains("HostText(host:"), name)
            XCTAssertFalse(text.contains("Text(verbatim: host)") || text.contains("Text(verbatim: AddressResolver.host(of: entry.url))"), name)
        }
        XCTAssertFalse(try source("ArchiveScreen.swift").contains("entry.title.isEmpty ? AddressResolver.host"))
        XCTAssertFalse(try source("KeptPagesScreen.swift").contains("title.isEmpty ? host"))
        XCTAssertFalse(try source("TabRows.swift").contains("tab.title.isEmpty ? AddressResolver.host"))
    }

    /// Board AX01: the pills of the spaces keep their whole names and scroll sideways, at every size.
    func testTheSpacesOfTheSheetStayWholePillsAtTheLargestSizes() throws {
        let header = try part("TabsSheet.swift", from: "private var header", to: "private var topBar")
        XCTAssertFalse(header.contains("isAccessibilitySize"))
        XCTAssertTrue(header.contains("ScrollView(.horizontal"))
        XCTAssertTrue(try part("TabsSheet.swift", from: "private func spacePill", to: "private var searchField").contains(".fixedSize(horizontal: true"))
    }

    /// An overlay ignores the height of the list under it: at the largest sizes the two sentences were drawn across each other.
    func testTheEmptyDownloadsSentenceIsARowOfTheList() throws {
        let sheet = try part("DownloadsSheet.swift", from: "struct DownloadsSheet", to: "private func row")
        XCTAssertFalse(sheet.contains(".overlay"))
        XCTAssertTrue(sheet.contains("downloads.empty"))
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
