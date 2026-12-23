import Foundation
import XCTest
@testable import LuciumKit

final class HistoryListTests: XCTestCase {
    private var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Paris")!
        return calendar
    }

    private func milliseconds(_ day: Int, _ hour: Int, _ minute: Int = 0) -> Double {
        calendar.date(from: DateComponents(year: 2026, month: 10, day: day, hour: hour, minute: minute))!.timeIntervalSince1970 * 1000
    }

    private func entry(_ name: String, _ at: Double) -> HistoryEntry {
        HistoryEntry(url: "https://\(name).example/", title: name, visitCount: 1, lastVisitAt: at)
    }

    func testPagesAreGroupedByTheDayOfThePhoneMostRecentDayFirst() {
        // Ranked order of a search: the days are mixed. The clock change of 25 October 2026 is between "yesterday" and "today".
        let entries = [entry("old", milliseconds(20, 9)), entry("late", milliseconds(25, 23, 59)), entry("night", milliseconds(26, 0, 5)),
                       entry("early", milliseconds(25, 0, 1))]
        let days = HistoryDay.group(entries, calendar: calendar, now: milliseconds(26, 12))
        XCTAssertEqual(days.map(\.label), [.today, .yesterday, .date])
        XCTAssertEqual(days.map { $0.entries.map(\.title) }, [["night"], ["late", "early"], ["old"]])
    }

    func testAHostIsCutOnlyAfterADot() {
        let host = "comptes.mon-organisation-tres-longue.example.org"
        let candidates = HostLines.candidates(host)
        XCTAssertEqual(candidates.first, host)
        XCTAssertGreaterThan(candidates.count, 1)
        XCTAssertEqual(candidates.last, "comptes.\nmon-organisation-tres-longue.\nexample.\norg")
        for candidate in candidates {
            XCTAssertEqual(candidate.replacingOccurrences(of: "\n", with: ""), host)
            for line in candidate.split(separator: "\n").dropLast() { XCTAssertTrue(line.hasSuffix("."), candidate) }
        }
        XCTAssertEqual(HostLines.candidates("localhost"), ["localhost"])
    }

    func testASwipeForgetsNothingBeforeTheYes() {
        var forgetting = HistoryForgetting()
        XCTAssertNil(forgetting.confirm())
        forgetting.ask(entry("a", 0))
        XCTAssertEqual(forgetting.pending?.title, "a")
        forgetting.cancel()
        XCTAssertNil(forgetting.confirm())
        forgetting.ask(entry("b", 0))
        XCTAssertEqual(forgetting.confirm()?.title, "b")
        XCTAssertNil(forgetting.pending)
    }

    /// Reads the colour the application draws with, in the asset catalogue, and lays it on the ground of the list.
    func testTheSecondaryInkIsReadableInBothSchemes() throws {
        let file = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Lucium/Assets.xcassets/DetailText.colorset/Contents.json")
        let catalogue = try JSONDecoder().decode(ColorSet.self, from: Data(contentsOf: file))
        XCTAssertEqual(catalogue.colors.count, 2)
        for item in catalogue.colors {
            let dark = item.appearances?.contains { $0.value == "dark" } == true
            let parts = item.color.components
            func channel(_ text: String) throws -> Int { try XCTUnwrap(Int(text.dropFirst(2), radix: 16), text) }
            let colour = HexColor(red: try channel(parts.red), green: try channel(parts.green), blue: try channel(parts.blue))
            let ground = TintContrast.ground(dark: dark)
            let ratio = TintContrast.ratio(TintContrast.blend(colour, over: ground, opacity: try XCTUnwrap(Double(parts.alpha))), ground)
            print("[contrast] detail text, \(dark ? "dark" : "light"): \(ratio)")
            XCTAssertGreaterThanOrEqual(ratio, 4.5)
        }
    }

    private struct ColorSet: Decodable {
        struct Item: Decodable {
            struct Appearance: Decodable { let value: String }
            struct Colour: Decodable {
                struct Components: Decodable { let red, green, blue, alpha: String }
                let components: Components
            }
            let appearances: [Appearance]?
            let color: Colour
        }
        let colors: [Item]
    }
}
