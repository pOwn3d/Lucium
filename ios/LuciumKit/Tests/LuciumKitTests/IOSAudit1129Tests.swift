import Foundation
import XCTest
@testable import LuciumKit

/// The fixes of the designer's audit of 24 December 2026 that `swift test` can hold: rules of LuciumKit, and wiring read from the sources.
final class IOSAudit1129Tests: XCTestCase {
    private let repository = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    private func source(_ name: String) throws -> String {
        try String(contentsOf: repository.appendingPathComponent("ios/Lucium/\(name)"), encoding: .utf8)
    }

    func testAWrappedLineJoinsItsParagraphAndAHeadingOrAnItemStaysAlone() {
        let text = """
        A title
        =======

        Lucium is free software: you can redistribute it and/or modify it under the
        terms of the licence.
        Short line.
        The first is for the module and the engine that loads it: it is in the file
        - an item of a list
        """
        XCTAssertEqual(TextReflow.paragraphs(text), [
            "A title",
            "Lucium is free software: you can redistribute it and/or modify it under the terms of the licence.",
            "Short line.",
            "The first is for the module and the engine that loads it: it is in the file",
            "- an item of a list",
        ])
    }

    func testTheLicenceKeepsEveryWordAndNoParagraphIsHuge() throws {
        let text = try String(contentsOf: repository.appendingPathComponent("LICENSE"), encoding: .utf8)
        let paragraphs = TextReflow.paragraphs(text)
        func words(_ value: String) -> [Substring] { value.split(whereSeparator: \.isWhitespace) }
        XCTAssertEqual(paragraphs.flatMap(words), words(text))
        XCTAssertLessThan(paragraphs.map(\.count).max() ?? 0, 4000)
        XCTAssertLessThan(paragraphs.count, words(text).count / 5, "the lines were not joined")
    }

    func testOnlyWhatWentWrongIsDrawnAsAnError() {
        XCTAssertEqual(SyncStatus.upToDate(at: 0).tone, .ok)
        XCTAssertEqual(SyncStatus.running.tone, .busy)
        XCTAssertEqual(SyncStatus.unreachable.tone, .quiet)
        for status in [SyncStatus.interrupted, .localNetworkDenied, .clockSkew, .failed(.busy), .identityLost] {
            XCTAssertEqual(status.tone, .error, "\(status)")
        }
    }

    func testTheStateOfTheSynchronisationIsUnderTheNameOfTheMac() throws {
        let screen = try source("SyncScreen.swift")
        let mac = try XCTUnwrap(screen.range(of: "Text(verbatim: mac.name)"))
        let row = try XCTUnwrap(screen.range(of: "statusRow", range: mac.upperBound..<screen.endIndex))
        let now = try XCTUnwrap(screen.range(of: "sync.mac.now"))
        XCTAssertLessThan(row.lowerBound, now.lowerBound)
    }

    /// A popover or an alert is too narrow for the largest text: each one goes through the dialog that becomes a sheet.
    func testNoScreenPresentsASystemDialogOfItsOwn() throws {
        let folder = repository.appendingPathComponent("ios/Lucium")
        let names = try FileManager.default.contentsOfDirectory(atPath: folder.path).filter { $0.hasSuffix(".swift") && $0 != "AdaptiveDialogs.swift" }
        XCTAssertGreaterThan(names.count, 50)
        for name in names {
            let text = try source(name)
            XCTAssertFalse(text.contains(".confirmationDialog(") || text.contains(".alert("), name)
        }
        XCTAssertTrue(try source("AdaptiveDialogs.swift").contains("typeSize.isAccessibilitySize"))
    }

    /// The style of the large text rebuilt the switch without the accent: it was green on some screens.
    func testEverySwitchTakesTheAccentOfTheSpace() throws {
        let style = try source("LargeText.swift")
        XCTAssertEqual(style.components(separatedBy: ".toggleStyle(SwitchToggleStyle(tint: accent))").count - 1, 2)
    }

    func testTheSidewaysBarIsInTheOrderTheProjectLeadChose() throws {
        let bar = try source("BottomBar.swift")
        let start = try XCTUnwrap(bar.range(of: "if singleRow {"))
        let end = try XCTUnwrap(bar.range(of: "} else {", range: start.upperBound..<bar.endIndex))
        let row = String(bar[start.upperBound..<end.lowerBound])
        let order = ["sidebarButton", "addressPill", "backAndForward", "PageActionsMenu(model: model, holdsBarItems: true)", "tabsButton"]
        let places = try order.map { try XCTUnwrap(row.range(of: $0), $0).lowerBound }
        XCTAssertEqual(places, places.sorted())
        XCTAssertFalse(row.contains(".settings") || row.contains("spacesMenu"))
    }

    func testALockedSpaceOffersToUnlockInPlaceOfANewTab() throws {
        let sheet = try source("TabsSheet.swift")
        let footer = String(sheet[try XCTUnwrap(sheet.range(of: "private var footer")).lowerBound...])
        XCTAssertTrue(footer.contains("if model.activeSpaceCovered"))
        XCTAssertTrue(footer.contains("model.requestUnlock()"))
        XCTAssertFalse(footer.contains(".opacity(model.activeSpaceCovered"))
    }

    func testSaveIsOffWhileTheFormOfASpaceHasNoName() throws {
        let sheet = try source("SpacesSheet.swift")
        XCTAssertTrue(sheet.contains("Button(\"spaces.save\", action: save).disabled(!canSave)"))
        XCTAssertTrue(sheet.contains("BrowserState.canSaveSpace(name: name, newProfileName:"))
    }

    func testTheSwitchesOfTheLockFollowTheControllerAndTheReasonIsShown() throws {
        let form = try source("LockSettingsForm.swift")
        XCTAssertTrue(form.contains(".disabled(!lock.offersSwitch(isOn: lock.lockApp))"))
        XCTAssertTrue(form.contains(".disabled(!lock.offersSwitch(isOn: lock.isGuarded(space.id)))"))
        XCTAssertTrue(form.contains("if let notice = lock.settingsNotice"))
    }

    /// Reported as missing by the designer, present in the code: held here so that it stays.
    func testAListOfSitesAddsThePageOnScreenAndRemovesASite() throws {
        let editor = try source("PrivacySites.swift")
        XCTAssertTrue(editor.contains("if let currentSite, !sites.contains(currentSite) {"))
        XCTAssertTrue(editor.contains("Button(role: .destructive) { remove(site) }"))
        XCTAssertTrue(editor.contains(".accessibilityAction(named: Text(removeTitle)) { remove(site) }"))
    }

    func testThePairingSheetHasOneCancel() throws {
        XCTAssertFalse(try source("SyncPairingSheet.swift").contains("sync.pairing.compare.cancel"))
    }

    func testClosingATabFromItsMenuIsNotDrawnAsDestructive() throws {
        let rows = try source("TabRows.swift")
        let menu = String(rows[try XCTUnwrap(rows.range(of: ".contextMenu {")).lowerBound..<(try XCTUnwrap(rows.range(of: "struct FolderRowView")).lowerBound)])
        XCTAssertFalse(menu.contains("role: .destructive"))
        XCTAssertFalse(menu.contains("Color.deleting"), "the red of a deletion")
    }

    func testTheLevelPickerIsAMenuAsSoonAsItsNamesDoNotFit() throws {
        for level in ProtectionLevel.allCases {
            XCTAssertFalse(ProtectionLevel.pickerIsMenu(current: level, largeText: false), "\(level)")
            XCTAssertTrue(ProtectionLevel.pickerIsMenu(current: level, largeText: true), "\(level)")
        }
        XCTAssertTrue(ProtectionLevel.pickerIsMenu(current: nil, largeText: false), "a fourth segment cuts « Custom »")
        XCTAssertTrue(try source("PrivacyScreen.swift")
            .contains("if ProtectionLevel.pickerIsMenu(current: model.privacySettings.level, largeText: typeSize.isAccessibilitySize) {"))
    }

    /// At the largest text the name of the file was left « …).zip »: a line of its own, the status under it, « Retry » out of their row.
    func testAtTheLargestTextTheStripGivesTheNameOfTheFileItsOwnLine() throws {
        let sheet = try source("DownloadsSheet.swift")
        let strip = String(sheet[..<(try XCTUnwrap(sheet.range(of: "struct DownloadsSheet")).lowerBound)])
        XCTAssertTrue(strip.contains("let layout = large ? AnyLayout(VStackLayout("))
        let name = try XCTUnwrap(strip.range(of: "Text(verbatim: strip.name).font(.footnote).lineLimit(2).truncationMode(.middle)"))
        let status = try XCTUnwrap(strip.range(of: "status(of: strip)"))
        XCTAssertLessThan(name.lowerBound, status.lowerBound)
    }

    /// « These lists are built into the application » was said right under « No filter list is built into this copy ».
    func testTheLicencesSayTheListsAreBuiltInOnlyWhenTheyAre() throws {
        let screen = try source("LicensesScreen.swift")
        XCTAssertTrue(screen.contains("if registry != nil { Text(\"licenses.lists.footer\")"))
        XCTAssertEqual(screen.components(separatedBy: "\"licenses.lists.footer\"").count, 2)
    }

    /// The words of the catalogue the audit changed: one name for the level on every system, and a closing quote that never goes to the next line alone.
    func testTheFrenchSaysStandardAndKeepsItsQuotesWithTheirWords() throws {
        let data = try Data(contentsOf: repository.appendingPathComponent("ios/Lucium/Localizable.xcstrings"))
        let root = try XCTUnwrap(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        let strings = try XCTUnwrap(root["strings"] as? [String: [String: Any]])
        func french(_ key: String) -> String? {
            let localizations = strings[key]?["localizations"] as? [String: [String: [String: Any]]]
            return localizations?["fr"]?["stringUnit"]?["value"] as? String
        }
        XCTAssertEqual(french("privacy.level.standard"), "Standard")
        // The sentences of a settled conflict are held word for word by a contract with the Mac.
        for key in strings.keys where !key.hasPrefix("conflict.") && !key.hasPrefix("sync-conflict.") {
            guard let value = french(key) else { continue }
            XCTAssertFalse(value.contains("« ") || value.contains(" »") || value.contains("«\u{a0}") || value.contains("\u{a0}»"), key)
        }
    }

    func testTheLandscapeMenuStartsWithTheSpacesAndKeepsItsOrder() throws {
        let menu = try source("PageActions.swift")
        XCTAssertTrue(menu.contains(".menuOrder(holdsBarItems ? .fixed : .automatic)"))
        let landscape = try XCTUnwrap(menu.components(separatedBy: "} else {").first)
        let order = ["Picker(\"spaces.title\"", "spaces.private.new", "keptList", "laterButton", "bookmarkButton", "displayItems", "pageItems", "settings.title"]
        let places = try order.map { try XCTUnwrap(landscape.range(of: $0)?.lowerBound, $0) }
        XCTAssertEqual(places, places.sorted())
    }

    func testThePortraitToolbarOfTheIPadHoldsWhatItsBoardShows() throws {
        let sidebar = try source("Sidebar.swift")
        let from = try XCTUnwrap(sidebar.range(of: "private var portraitToolbar"))
        let to = try XCTUnwrap(sidebar.range(of: "private var addressField", range: from.upperBound..<sidebar.endIndex))
        let bar = String(sidebar[from.lowerBound..<to.lowerBound])
        let order = ["icon: .sidebar", "SpacePastille", "icon: .back", "icon: .forward", "addressField", "PageActionsMenu", "icon: .tabs", "icon: .plus"]
        let places = try order.map { try XCTUnwrap(bar.range(of: $0)?.lowerBound, $0) }
        XCTAssertEqual(places, places.sorted())
        // The menu asks for the downloads: without their popover here, nothing would show.
        XCTAssertTrue(bar.contains(".downloadsPopover(model)"))
    }

    func testTheSettingsOfTheIPadAreAWindowOfTwoColumnsWithHeadings() throws {
        let split = try source("SettingsSplitScreen.swift")
        XCTAssertTrue(split.contains("list.frame(width: 300)"))
        XCTAssertTrue(split.contains("settings.section.other"))
        XCTAssertTrue(try source("BrowserScreen.swift").contains(".presentationSizing(.fitted)"))
    }

    func testTheTabFolderIsLeftOutOfTheBackup() throws {
        let directory = FileManager.default.temporaryDirectory.appending(path: "lucium-tabs-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: directory) }
        try TabSideStore(directory: directory).write(Data("x".utf8), kind: .thumbnail, for: "a")
        XCTAssertEqual(try URL(fileURLWithPath: directory.path).resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup, true)
    }

    func testEveryWebViewHasAUIDelegateAndIsInspectableOnlyInDevelopment() throws {
        let sleep = try source("TabSleep.swift")
        XCTAssertTrue(sleep.contains("view.uiDelegate = pageUI"))
        XCTAssertEqual(sleep.components(separatedBy: "isInspectable = true").count, 2)
        XCTAssertNotNil(sleep.range(of: "#if DEBUG\n        view.isInspectable = true"))
    }

    /// WebKit only calls the method under the name the protocol imports it with: any other name compiles with a warning and the rule never runs.
    func testTheCameraRuleHasTheNameWebKitCalls() throws {
        let ui = try source("PageUI.swift")
        XCTAssertTrue(ui.contains("decideMediaCapturePermissionsFor origin: WKSecurityOrigin, initiatedBy frame: WKFrameInfo"))
        XCTAssertFalse(ui.contains("requestMediaCapturePermissionFor origin"), "the old name")
    }

    /// The simulator test of the sideways bar only runs on GitHub: hold its number to what the bar is made of, one 44 pt row and two hairline gaps.
    func testTheTestOfTheSidewaysBarExpectsTheHeightOfTheBoard() throws {
        XCTAssertTrue(try source("BottomBar.swift").contains(".padding(.top, singleRow ? Gap.hair : Gap.s)"))
        XCTAssertTrue(try source("BottomBar.swift").contains(".padding(.bottom, singleRow ? Gap.hair : Gap.xs)"))
        let test = try String(contentsOf: repository.appendingPathComponent("ios/LuciumTests/TabsSheetLandscapeTests.swift"), encoding: .utf8)
        XCTAssertTrue(test.contains(".height, 48, accuracy: 2)"), "44 + 2 + 2 points")
    }

    /// The licence is drawn paragraph by paragraph: one view for the whole GPL is not drawn at the largest sizes.
    func testTheLicenceScreenDrawsTheReflowedParagraphs() throws {
        let screen = try source("LicensesScreen.swift")
        XCTAssertTrue(screen.contains("let paragraphs = TextReflow.paragraphs(contents)"))
        XCTAssertTrue(screen.contains("Text(verbatim: paragraphs[index])"))
        XCTAssertFalse(screen.contains("Text(verbatim: contents)"))
    }

    func testAtTheLargestTextTheButtonsOfAFailureComeUnderTheTitle() throws {
        let view = try source("LoadFailureView.swift")
        let title = try XCTUnwrap(view.range(of: ".accessibilityAddTraits(.isHeader)"))
        let first = try XCTUnwrap(view.range(of: "if typeSize.isAccessibilitySize { buttons }"))
        let sentence = try XCTUnwrap(view.range(of: "Self.text(failure.kind, site: HostLines.unbroken(failure.site)))"))
        let last = try XCTUnwrap(view.range(of: "if !typeSize.isAccessibilitySize { buttons }"))
        XCTAssertLessThan(title.lowerBound, first.lowerBound)
        XCTAssertLessThan(first.lowerBound, sentence.lowerBound)
        XCTAssertLessThan(sentence.lowerBound, last.lowerBound)
    }

    func testAtTheLargestTextTheStartPageHasTwoNamedTilesToARow() throws {
        let start = try source("StartView.swift")
        XCTAssertTrue(start.contains("typeSize.isAccessibilitySize ? 2 : StartPageContent.columns"))
        XCTAssertTrue(start.contains("fill: card, titled: true)"))
    }

    func testAnEmptyHistoryOfTheCommandBarSaysSoAndLeadsToItsSetting() throws {
        let bar = try source("CommandBar.swift")
        XCTAssertTrue(bar.contains("if content.history.isEmpty { emptyHistory }"))
        XCTAssertTrue(bar.contains("model.openSettings(on: .history)"))
    }
}
