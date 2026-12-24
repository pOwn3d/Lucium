import Foundation
import Testing
@testable import LuciumKit

/// Card 2149: every pair of ink and ground the screens draw, in the light and dark schemes, with and without "Increase contrast": 4.5:1 for text,
/// 3:1 for an icon, a mark or a ring. The grounds of the system are the values iOS draws (`UIColor`), written here because `swift test` has no UIKit;
/// the colours of the application are read from LuciumKit and from the asset catalogue, so a value changed there is measured again.
@Suite("Contrast of every pair of the interface")
struct ContrastAuditTests {
    private static let text = TintContrast.aaText
    private static let mark = 3.0
    private static let schemes = [false, true]

    private static func hex(_ value: String) -> HexColor { HexColor(value)! }

    /// `systemBackground`, the grouped ground and its cells; in the dark scheme, the screen and then what a sheet lifts ("elevated").
    private static func plain(dark: Bool, high: Bool) -> [HexColor] {
        (dark ? (high ? ["#000000", "#242426", "#363638"] : ["#000000", "#1c1c1e", "#2c2c2e"]) : (high ? ["#ffffff", "#ebebf0"] : ["#ffffff", "#f2f2f7"])).map(hex)
    }

    /// A fill of the system (`rgb(118,118,128)` at its opacity) over a ground: the search fields, the address pill, the boxes.
    private static func filled(_ ground: HexColor, dark: Bool) -> HexColor { TintContrast.blend(hex("#767680"), over: ground, opacity: dark ? 0.24 : 0.12) }

    /// What a field or a bar lies on: every plain ground, and the fill over it.
    private static func fields(dark: Bool, high: Bool) -> [HexColor] { plain(dark: dark, high: high) + plain(dark: dark, high: high).map { filled($0, dark: dark) } }

    private static func check(_ ink: HexColor, _ grounds: [HexColor], _ minimum: Double, _ what: String) {
        let worst = grounds.min { TintContrast.ratio(ink, $0) < TintContrast.ratio(ink, $1) }!
        let ratio = TintContrast.ratio(ink, worst)
        #expect(ratio >= minimum, "\(what): \(ink.text) on \(worst.text) is \(String(format: "%.2f", ratio)):1")
    }

    private static let repository = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    /// A colour of the asset catalogue, in the variant the system would pick: the high-contrast one when there is one.
    private static func asset(_ name: String, dark: Bool, high: Bool) throws -> HexColor {
        let data = try Data(contentsOf: repository.appendingPathComponent("ios/Lucium/Assets.xcassets/\(name).colorset/Contents.json"))
        let colors = try #require((JSONSerialization.jsonObject(with: data) as? [String: Any])?["colors"] as? [[String: Any]])
        func traits(_ entry: [String: Any]) -> Set<String> { Set((entry["appearances"] as? [[String: String]] ?? []).compactMap { $0["value"] }) }
        let wanted = [dark ? "dark" : nil, high ? "high" : nil].compactMap { $0 }
        let entry = try #require(colors.first { traits($0) == Set(wanted) } ?? colors.first { traits($0) == Set(dark ? ["dark"] : []) })
        let parts = try #require((entry["color"] as? [String: Any])?["components"] as? [String: String])
        func channel(_ key: String) throws -> Int {
            let value = try #require(parts[key])
            return value.hasPrefix("0x") ? try #require(Int(value.dropFirst(2), radix: 16)) : Int((try #require(Double(value)) * 255).rounded())
        }
        // An alpha under 1 is measured where it is drawn: over the ground of the scheme's own cells.
        let color = try HexColor(red: channel("red"), green: channel("green"), blue: channel("blue"))
        let alpha = Double(parts["alpha"] ?? "1") ?? 1
        return alpha < 1 ? TintContrast.blend(color, over: hex(dark ? "#2c2c2e" : "#f2f2f7"), opacity: alpha) : color
    }

    @Test func theSecondaryTextsOfTheRoles() {
        for dark in Self.schemes {
            for high in Self.schemes {
                // In the dark scheme without "Increase contrast" the system's own secondary colour is drawn, 60 % of `#ebebf5`.
                for ground in Self.plain(dark: dark, high: high) {
                    let ink = dark && !high ? TintContrast.blend(Self.hex("#ebebf5"), over: ground, opacity: 0.6) : InterfaceRole.secondaryText.color(dark: dark, increasedContrast: high)
                    Self.check(ink, [ground], Self.text, "secondaryText, dark \(dark), high \(high)")
                }
                Self.check(InterfaceRole.fieldHint.color(dark: dark, increasedContrast: high), Self.fields(dark: dark, high: high), Self.text, "fieldHint, dark \(dark), high \(high)")
                Self.check(InterfaceRole.tintedSecondaryText.color(dark: dark, increasedContrast: high), Self.fields(dark: dark, high: high), Self.text, "tintedSecondaryText, dark \(dark), high \(high)")
            }
        }
    }

    @Test func theColoursOfTheCatalogueUsedAsText() throws {
        for dark in Self.schemes {
            for high in Self.schemes {
                try Self.check(Self.asset("Danger", dark: dark, high: high), Self.fields(dark: dark, high: high), Self.text, "Danger, dark \(dark), high \(high)")
                try Self.check(Self.asset("DetailText", dark: dark, high: high), Self.plain(dark: dark, high: high), Self.text, "DetailText, dark \(dark), high \(high)")
            }
        }
    }

    /// The accent as a link, a button of the system (`tint`) or a small icon, and the ink on a filled button, at every hue a space can have.
    @Test func theAccentOfEveryHue() {
        for hue in 0..<360 {
            for dark in Self.schemes {
                for high in Self.schemes {
                    let h = Double(hue)
                    let grounds = Self.plain(dark: dark, high: high)
                    let chips = grounds.map { TintContrast.blend(SpaceAccent.accent(hue: h, dark: dark, increasedContrast: high), over: $0, opacity: 0.14) }
                    Self.check(SpaceAccent.text(hue: h, dark: dark, increasedContrast: high), grounds + chips, Self.text, "accentText, hue \(hue), dark \(dark), high \(high)")
                    Self.check(SpaceAccent.tint(hue: h, dark: dark, increasedContrast: high), grounds, Self.text, "tint, hue \(hue), dark \(dark), high \(high)")
                    Self.check(SpaceAccent.accent(hue: h, dark: dark, increasedContrast: high), grounds, Self.mark, "switch or fill, hue \(hue), dark \(dark), high \(high)")
                    Self.check(SpaceAccent.onAccent(dark: dark), [SpaceAccent.accent(hue: h, dark: dark, increasedContrast: high)], Self.text, "onAccent, hue \(hue), dark \(dark), high \(high)")
                }
            }
        }
    }

    /// Every colour a theme can have: the swatches, the bright ends of the wheel and the extremes.
    private static var themes: [HexColor] {
        SpaceTheme.huePresets.flatMap { SpaceTheme.baseColors(hue: $0) } + stride(from: 0.0, to: 360, by: 5).flatMap { SpaceTheme.baseColors(hue: $0, saturation: 0.95) }
            + ["#ffff00", "#00ffff", "#ffffff", "#000000"].map(hex)
    }

    /// The grounds the pale colour of a space makes: over the screen and over the grouped (or lifted) ground.
    private static func tinted(dark: Bool) -> [HexColor] {
        plain(dark: dark, high: false).prefix(2).flatMap { ground in themes.map { TintContrast.blend($0, over: ground, opacity: TintContrast.opacity(under: $0, dark: dark)) } }
    }

    @Test func theTextsAndTheIconsOverThePaleColourOfASpace() {
        for dark in Self.schemes {
            let grounds = Self.tinted(dark: dark)
            Self.check(TintContrast.text(dark: dark), grounds, Self.text, "plain ink over a space, dark \(dark)")
            Self.check(InterfaceRole.tintedSecondaryText.color(dark: dark, increasedContrast: false), grounds, Self.text, "tintedSecondaryText over a space, dark \(dark)")
            Self.check(StateInk.disabled.color(dark: dark, increasedContrast: false), grounds, Self.mark, "disabled over a space, dark \(dark)")
            // The fields of the sidebar and of the sheet of tabs, on a space: their ground is the plain one, a little see-through.
            let cards = grounds.map { TintContrast.blend(TintContrast.ground(dark: dark), over: $0, opacity: 0.72) }
            Self.check(InterfaceRole.fieldHint.color(dark: dark, increasedContrast: false), cards, Self.text, "fieldHint on a card over a space, dark \(dark)")
            // The worst ground a space makes, under the accent of any space: the shown tab (24 %), the open list of spaces (14 %), rings and icons.
            let worst = grounds.min { TintContrast.ratio(TintContrast.text(dark: dark), $0) < TintContrast.ratio(TintContrast.text(dark: dark), $1) }!
            for hue in 0..<360 {
                let accent = SpaceAccent.accent(hue: Double(hue), dark: dark)
                let chosen = [0.14, 0.24].map { TintContrast.blend(accent, over: worst, opacity: $0) }
                Self.check(TintContrast.text(dark: dark), chosen, Self.text, "plain ink on the shown tab, hue \(hue), dark \(dark)")
                Self.check(InterfaceRole.tintedSecondaryText.color(dark: dark, increasedContrast: false), [chosen[1]], Self.mark, "private mark of the shown tab, hue \(hue), dark \(dark)")
                Self.check(SpaceAccent.text(hue: Double(hue), dark: dark), grounds, Self.mark, "ring or icon over a space, hue \(hue), dark \(dark)")
            }
        }
    }

    /// The pale colour stays as it was drawn for the colours the person picks on the iPhone: only the strong ones are laid thinner.
    @Test func theSwatchesKeepTheirPaleColour() {
        for dark in Self.schemes {
            for swatch in SpaceTheme.huePresets.map({ SpaceTheme.swatch(hue: $0) }) {
                #expect(TintContrast.opacity(under: swatch, dark: dark) >= 0.28, "\(swatch.text), dark \(dark)")
            }
        }
    }

    @Test func theIconsOfAState() {
        for dark in Self.schemes {
            for high in Self.schemes {
                for ink in StateInk.allCases {
                    Self.check(ink.color(dark: dark, increasedContrast: high), Self.fields(dark: dark, high: high), Self.mark, "\(ink), dark \(dark), high \(high)")
                }
            }
        }
    }

    @Test func theWhiteOfASwipeAction() {
        for high in Self.schemes {
            for fill in ActionFill.allCases { Self.check(Self.hex("#ffffff"), [fill.color(increasedContrast: high)], Self.text, "\(fill), high \(high)") }
        }
    }

    @Test func theLetterOfEverySiteTile() throws {
        for index in 0..<8 {
            for dark in Self.schemes {
                let tile = try Self.asset("Tiles/tile-\(index)", dark: dark, high: false)
                Self.check(TileStyle.ink(on: tile), [tile], Self.text, "letter on tile \(index), dark \(dark)")
            }
        }
    }

    /// The screens draw the colours measured above: a system colour that fails, written again in one of them, is refused.
    @Test func theScreensDrawTheMeasuredColours() throws {
        let folder = Self.repository.appendingPathComponent("ios/Lucium")
        let names = try FileManager.default.contentsOfDirectory(atPath: folder.path).filter { $0.hasSuffix(".swift") }
        func source(_ name: String) throws -> String { try String(contentsOf: folder.appendingPathComponent(name), encoding: .utf8) }
        let refused = ["Color.secondary.opacity(0.5) : ", ": Color.secondary.opacity", "Color.primary.opacity(0.74)", "Color(.systemGreen)", "Color(.systemOrange)",
                       "Color(.systemIndigo)", "Color(.systemGray)", "Color.onTile", ".strokeBorder(.accentFill"]
        for name in names {
            let code = try source(name)
            for word in refused { #expect(!code.contains(word), "\(name) writes \(word)") }
            // A destructive swipe action has its fill: the system's red is 3.5:1 under white.
            for block in code.components(separatedBy: ".swipeActions").dropFirst() {
                let actions = block.components(separatedBy: ".contextMenu").first!.components(separatedBy: "\n").prefix(14)
                #expect(!actions.joined().contains(".danger)"), "\(name): the ink of an error is no fill for white")
                for line in actions where line.contains("role: .destructive") && line.contains("Button") && !line.contains("contextMenu") {
                    #expect(actions.joined().contains("Color.deleting"), "\(name): \(line.trimmingCharacters(in: .whitespaces))")
                }
            }
        }
        #expect(try source("SpaceGradient.swift").contains("TintContrast.opacity(under:"))
        #expect(try source("Icons.swift").contains("TileStyle.ink(on:"))
        // The hint of the field of a page's `prompt()`: the system's own grey is 1.7:1 on white.
        #expect(try source("PageUI.swift").contains("prompt: Text(\"page.panel.field\").foregroundStyle(.secondaryText)"))
        // The fields laid on the colour of a space, and what the accent is laid under: the plain ink, as measured above.
        let sidebar = try source("Sidebar.swift")
        #expect(sidebar.contains(".background(Color.fieldOnTint") && sidebar.contains("portrait ? AnyShapeStyle(Color.fieldOnTint)"))
        #expect(try source("TabsSheet.swift").contains(".background(Color.fieldOnTint"))
        #expect(sidebar.components(separatedBy: "spacesShown ? Color.primary : Color.tintedSecondaryText").count == 3)
        #expect(sidebar.contains("shown ? Color.primary : Color.tintedSecondaryText)\n                    .accessibilityLabel(Text(\"tabs.close\"))"))
    }
}
