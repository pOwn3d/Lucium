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

    /// What Apple's audit saw cut or fixed on the first screen (`AccessibilityAuditUITests`).
    func testTheFirstScreenFollowsTheSizeOfText() throws {
        let pastille = try part("ProjectIcon.swift", from: "struct SpacePastille", to: "func swatch")
        XCTAssertTrue(pastille.contains("@ScaledMetric(relativeTo: .body) private var factor"))
        XCTAssertTrue(pastille.contains("size * min(factor, 1.5)"))
        let field = try part("StartView.swift", from: "private var searchField", to: "private var favorites")
        XCTAssertFalse(field.contains(".lineLimit("))
        let pill = try part("BottomBar.swift", from: "private var addressPill", to: "private func spaceButton")
        XCTAssertFalse(pill.contains(".frame(height: 44)\n        .background"))
        XCTAssertTrue(try source("BottomBar.swift").contains(#"Text("bar.address.short")"#))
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

    func testAHostInsideASentenceIsKeptWhole() throws {
        XCTAssertTrue(try source("DownloadsSheet.swift").contains("download.from \\(HostLines.unbroken(item.source))"))
        XCTAssertTrue(try source("PrivacySites.swift").contains("HostText(host: site)"))
        XCTAssertTrue(try source("PrivacySites.swift").contains("add-current \\(HostLines.unbroken(currentSite))"))
        XCTAssertTrue(try source("PrivacySites.swift").contains("covered \\(HostLines.unbroken(parent))"))
        XCTAssertTrue(try source("LoadFailureView.swift").contains("local-device.text \\(HostLines.unbroken(failure.site))"))
        XCTAssertTrue(try source("LoadFailureView.swift").contains("site: HostLines.unbroken(failure.site))"))
    }

    func testEveryOtherSentenceThatNamesAHostKeepsItWhole() throws {
        let sentences = [
            "TabRows.swift": [#"tabs.site-on-screen \(HostLines.unbroken(host))"#],
            "SpacesSheet.swift": [#"sitedata.erase \(HostLines.unbroken(host))"#, #"sitedata.message \(HostLines.unbroken(host))"#],
            "PrivacyScreen.swift": [#"privacy.refused.message \(HostLines.unbroken(refusal.host))"#],
            "PrivacyNavigation.swift": [#"privacy.fallback \(HostLines.unbroken(host))"#],
            "PageUI.swift": [#"page.panel.title \(HostLines.unbroken(panel.host))"#],
            "LoadFailureView.swift": ["label(action, site: HostLines.unbroken(failure.site))", "label(second, site: HostLines.unbroken(failure.site))"],
            "HistoryScreen.swift": ["HostText(host: host)"],
            "BottomBar.swift": [#"sitedata.menu \(HostLines.unbroken(site))"#],
            "Sidebar.swift": [#"sitedata.menu \(HostLines.unbroken(site))"#],
        ]
        for (name, expected) in sentences {
            let text = try source(name)
            for sentence in expected { XCTAssertTrue(text.contains(sentence), "\(name): \(sentence)") }
        }
    }

    func testDoneIsNeverHyphenatedInTheRowsOfTheTabs() throws {
        XCTAssertEqual(try source("TabsSheet.swift").components(separatedBy: #"Text("tabs.done").fontWeight(.semibold).wholeWord()"#).count, 3)
    }

    func testTheConfirmationOfANameIsThePreferredAction() throws {
        let dialogs = try source("AdaptiveDialogs.swift")
        XCTAssertTrue(dialogs.contains("Button(confirm) { action() }.keyboardShortcut(.defaultAction)"))
        // Its words are written in the tint: the accent of the space there left them unreadable (NamePromptContrastUITests measures them).
        XCTAssertTrue(try part("AdaptiveDialogs.swift", from: "private struct NamePrompt", to: "private func presented").contains(".tint(nil)"))
    }

    /// The labels the audit saw hyphenated at the largest sizes (board 8): each is drawn by `WholeWords` (`WholeWordsTests` measures it).
    func testTheLabelsWithALongWordKeepItWhole() throws {
        let labels = [
            "SettingsScreen.swift": ["} label: { WholeWords(title) }", "wholeDetail: true", "minimumScaleFactor(wholeDetail ? 0.5 : 1)"],
            "SyncScreen.swift": [#"Toggle(isOn: enabled) { WholeWords("sync.toggle") }"#],
            "LicensesScreen.swift": [#"WholeWords("licenses.app.summary")"#, "WholeWords(text.label)"],
            "TabRows.swift": [#"WholeWords("tabs.blank")"#],
            "TabsSheet.swift": [#"WholeWords("tabs.today \(today.count)")"#, "WholeWords(title).font(.subheadline)", #"libraryWords("kept.title""#,
                                #"libraryWords("archive.title""#, #"WholeWords("settings.history.title")"#],
        ]
        for (name, expected) in labels {
            let text = try source(name)
            for label in expected { XCTAssertTrue(text.contains(label), "\(name): \(label)") }
        }
    }

    /// The switches of the settings go under their words too: the style set on the screen under the sheet did not reach its pages.
    func testTheSwitchesOfTheSettingsGoUnderTheirWords() throws {
        XCTAssertTrue(try part("SettingsScreen.swift", from: "struct SettingsScreen", to: "static func groups").contains(".toggleStyle(LargeTextToggleStyle())"))
    }

    func testTheTitleOfADialogStopsGrowingBeforeItsWordsAreCut() throws {
        let dialogs = try source("AdaptiveDialogs.swift")
        XCTAssertEqual(dialogs.components(separatedBy: ".font(.headline).dialogHeading()").count, 3)
        XCTAssertTrue(dialogs.contains("func dialogHeading() -> some View { dynamicTypeSize(...DynamicTypeSize.accessibility3) }"))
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
        let menu = try part("PageActions.swift", from: "if holdsBarItems", to: "Button(\"spaces.title\")")
        XCTAssertTrue(menu.contains("Picker("))
        XCTAssertTrue(menu.contains("model.activeSpace.id }"))
    }
}
