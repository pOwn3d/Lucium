import LuciumKit
import XCTest
@testable import Lucium

/// The choice made for the iPad's sidebar is kept in the data folder, one per orientation (boards IP01 and IP02).
final class SidebarPreferenceTests: XCTestCase {
    @MainActor func testTheChoiceIsWrittenAndReadBackAndAnUnreadableFileGivesTheDefault() throws {
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let file = folder.appending(path: SidebarPreference.fileName)
        let model = BrowserModel(state: BrowserModel.defaultState(), isPhone: false, sidebarFile: file)
        model.padPortrait = true
        XCTAssertFalse(model.padSidebarShown)
        model.padSidebarShown = true
        XCTAssertEqual(BrowserModel.sidebarPreference(in: file), SidebarPreference(landscape: true, portrait: true))
        try Data("nonsense".utf8).write(to: file)
        XCTAssertEqual(BrowserModel.sidebarPreference(in: file), SidebarPreference())
    }
}
