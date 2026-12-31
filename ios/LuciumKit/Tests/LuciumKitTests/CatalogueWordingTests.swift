import Foundation
import XCTest

/// What the sentences of the application may not say, read from its catalogue.
final class CatalogueWordingTests: XCTestCase {
    /// Every text of the catalogue, by key and language (a count has one text per plural form).
    private func texts() throws -> [(key: String, language: String, value: String)] {
        let folder = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        let data = try Data(contentsOf: folder.appendingPathComponent("Lucium/Localizable.xcstrings"))
        let root = try XCTUnwrap(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        let strings = try XCTUnwrap(root["strings"] as? [String: [String: Any]])
        func values(_ node: Any) -> [String] {
            guard let node = node as? [String: Any] else { return [] }
            if let value = node["value"] as? String { return [value] }
            return node.values.flatMap(values)
        }
        let found = strings.flatMap { key, entry in
            (entry["localizations"] as? [String: Any] ?? [:]).flatMap { language, node in values(node).map { (key, language, $0) } }
        }
        XCTAssertGreaterThan(found.count, 1000, "the catalogue was not read")
        return found
    }

    /// The application runs on an iPad too. What may still say "iPhone": the sentences of a settled conflict, held word for word by
    /// `Contracts/sync-conflict-vectors.json`, and the name of a button of the Mac.
    func testNoSentenceCallsThisDeviceAnIPhone() throws {
        let wrong = try texts().filter { text in
            guard !text.key.hasPrefix("conflict.outcome.") else { return false }
            let rest = ["Add an iPhone", "Ajouter un iPhone", "Añadir un iPhone"].reduce(text.value) { $0.replacingOccurrences(of: $1, with: "") }
            return rest.contains("iPhone")
        }
        XCTAssertEqual(wrong.map { "\($0.key) (\($0.language))" }.sorted(), [])
    }

    /// U+22EF is drawn as an empty square in these sentences: the menu is named instead.
    func testNoSentenceWritesTheThreeDotsSign() throws {
        XCTAssertEqual(try texts().filter { $0.value.contains("\u{22EF}") }.map { "\($0.key) (\($0.language))" }.sorted(), [])
    }

    /// In French a cookie banner is a "bandeau", as in the settings of the Mac ("Bandeaux de cookies"). The texts of the App Store and of TestFlight
    /// say it the same way.
    func testTheFrenchTextsSayBandeauForACookieBanner() throws {
        let folder = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        var french = try texts().filter { $0.language == "fr" }.map { ($0.key, $0.value) }
        for name in ["fr-FR/description.txt", "fr-FR/release_notes.txt", "testflight/what_to_test.fr.txt"] {
            french.append((name, try String(contentsOf: folder.appendingPathComponent("AppStore/metadata/\(name)"), encoding: .utf8)))
        }
        XCTAssertEqual(french.filter { $0.1.localizedCaseInsensitiveContains("bannière") }.map { $0.0 }.sorted(), [])
    }

    func testTheFolderOfTheDownloadsIsNamedAfterTheDevice() throws {
        let folder = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        let sheet = try String(contentsOf: folder.appendingPathComponent("Lucium/DownloadsSheet.swift"), encoding: .utf8)
        XCTAssertTrue(sheet.contains("Text(\"downloads.where \\(UIDevice.current.model)\")"))
    }
}
