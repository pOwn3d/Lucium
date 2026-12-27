import Foundation
import Testing
@testable import LuciumKit

/// Card 2072: the roles that replace the system's secondary colours keep the 4.5:1 of the Mac in both schemes.
/// The grounds are the ones iOS draws: a plain screen, a grouped list and its cells, and the filled field or box for the strong role.
@Suite("Contrast of the roles of the interface")
struct InterfaceRolesContrastTests {
    private static func hex(_ text: String) -> HexColor { HexColor(text)! }
    private static let plain: [Bool: [HexColor]] = [false: ["#ffffff", "#f2f2f7"].map(hex), true: ["#000000", "#1c1c1e", "#2c2c2e"].map(hex)]
    /// The search field as measured on the screens, and the filled box of a conflict's version (lighter in the dark scheme).
    private static let field: [Bool: [HexColor]] = [false: ["#e3e3e9"].map(hex), true: ["#1c1c1f"].map(hex)]
    private static let box: [Bool: [HexColor]] = [false: ["#e3e3e9"].map(hex), true: ["#323236"].map(hex)]

    private func grounds(_ role: InterfaceRole, dark: Bool) -> [HexColor] {
        switch role {
        case .secondaryText: Self.plain[dark]!
        case .fieldHint: Self.plain[dark]! + Self.field[dark]!
        case .tintedSecondaryText: Self.plain[dark]! + Self.field[dark]! + Self.box[dark]!
        }
    }

    @Test func everyRoleKeeps45to1InBothSchemesAndContrasts() {
        for role in InterfaceRole.allCases {
            for dark in [false, true] {
                for high in [false, true] {
                    for ground in grounds(role, dark: dark) {
                        let ratio = TintContrast.ratio(role.color(dark: dark, increasedContrast: high), ground)
                        #expect(ratio >= TintContrast.aaText, "\(role) on \(ground.text), dark: \(dark), high: \(high): \(ratio)")
                    }
                }
            }
        }
    }

    @Test func increasedContrastNeverLowersARole() {
        for role in InterfaceRole.allCases {
            for dark in [false, true] {
                for ground in grounds(role, dark: dark) {
                    #expect(TintContrast.ratio(role.color(dark: dark, increasedContrast: true), ground) > TintContrast.ratio(role.color(dark: dark, increasedContrast: false), ground))
                }
            }
        }
    }

    /// The tabs sheet, the sidebar and the start page lay the pale colour of the space under their text: the swatches the person picks from.
    @Test func theTintedRoleHoldsOverThePaleColourOfASwatch() {
        for dark in [false, true] {
            for tint in SpaceTheme.huePresets.flatMap({ SpaceTheme.baseColors(hue: $0) }) {
                let ground = TintContrast.blend(tint, over: TintContrast.ground(dark: dark), opacity: TintContrast.paleOpacity)
                let ratio = TintContrast.ratio(InterfaceRole.tintedSecondaryText.color(dark: dark, increasedContrast: false), ground)
                #expect(ratio >= TintContrast.aaText, "\(tint.text), dark: \(dark): \(ratio)")
            }
        }
    }

    /// The values the designer gave (23 December 2026, « Contrastes »): a grey going back to the system's fails here and above.
    @Test func theValuesAreTheOnesOfTheDesigner() {
        #expect(InterfaceRole.secondaryText.color(dark: false, increasedContrast: false) == Self.hex("#6c6c70"))
        #expect(InterfaceRole.fieldHint.color(dark: false, increasedContrast: false) == Self.hex("#5f5f64"))
        // Lighter than the designer's #98989f, which is 3.7:1 on a field of a lifted cell (card 2149).
        #expect(InterfaceRole.fieldHint.color(dark: true, increasedContrast: false) == Self.hex("#ababb2"))
        #expect(InterfaceRole.allCases.filter(\.keepsTheSystemColorInDark) == [.secondaryText])
    }

    /// The chosen row of the command bar (« Ouvrir », « Rechercher », the tab or favourite on screen): 14 % of the accent under its second line.
    @Test func theDetailOfAChosenRowHoldsAtEveryHue() {
        for hue in 0..<360 {
            for dark in [false, true] {
                for ground in (dark ? ["#000000", "#1c1c1e"] : ["#ffffff"]).map(Self.hex) {
                    let tinted = TintContrast.blend(SpaceAccent.accent(hue: Double(hue), dark: dark), over: ground, opacity: 0.14)
                    for high in [false, true] {
                        let ratio = TintContrast.ratio(InterfaceRole.rowDetail(chosen: true).color(dark: dark, increasedContrast: high), tinted)
                        #expect(ratio >= TintContrast.aaText, "hue \(hue), dark: \(dark), high: \(high): \(ratio)")
                    }
                }
            }
        }
    }

    /// The system's controls write their labels in the tint, on the cells of a form; a filled button writes `onAccent` on it.
    @Test func theTintReadsAsTextAndCarriesItsInkAtEveryHue() {
        for hue in 0..<360 {
            for dark in [false, true] {
                let tint = SpaceAccent.tint(hue: Double(hue), dark: dark)
                let cell = Self.hex(dark ? "#2c2c2e" : "#ffffff")
                #expect(TintContrast.ratio(tint, cell) >= TintContrast.aaText, "hue \(hue), dark: \(dark)")
                #expect(TintContrast.ratio(SpaceAccent.onAccent(dark: dark), tint) >= TintContrast.aaText, "ink, hue \(hue), dark: \(dark)")
            }
        }
    }

    private static let repository = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    private static func json(_ path: String) throws -> [String: Any] {
        try #require(JSONSerialization.jsonObject(with: Data(contentsOf: repository.appendingPathComponent(path))) as? [String: Any])
    }

    /// The fallback of the catalogue (alerts, anything outside the accent of a space) is the accent of the default hue: one accent, not a blue and a violet.
    /// In the dark scheme it is that accent a step darker: the system fills the preferred action of an alert with it and writes white on it, in both
    /// schemes, and white on the lighter accent of the dark scheme was 3.6:1.
    @Test func theAccentOfTheCatalogueIsTheDefaultOne() throws {
        let colors = try #require(Self.json("ios/Lucium/Assets.xcassets/AccentColor.colorset/Contents.json")["colors"] as? [[String: Any]])
        let values = try colors.map { entry -> HexColor in
            let parts = try #require((entry["color"] as? [String: Any])?["components"] as? [String: String])
            func channel(_ name: String) throws -> Int { Int((try #require(Double(parts[name] ?? "")) * 255).rounded()) }
            return try HexColor(red: channel("red"), green: channel("green"), blue: channel("blue"))
        }
        #expect(values == [SpaceAccent.accent(hue: SpaceAccent.defaultHue, dark: false),
                           SpaceTheme.hex(from: .init(h: SpaceAccent.defaultHue, s: 0.80, l: 0.64))])
        for fill in values { #expect(TintContrast.ratio(Self.hex("#ffffff"), fill) >= TintContrast.aaText, "white on \(fill)") }
    }
}
