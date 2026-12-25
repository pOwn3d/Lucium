import Foundation

/// The accent of the interface (buttons, ticks, switches, links), worked out from the hue of the space the way `tokens.css` of the Mac works out
/// `--accent`, `--accent-text` and `--on-accent` from `--hue`. The hue is the one of the first colour of the theme (`themeHue`); a space the Mac never
/// themed gets the default hue, 250. The lightness follows the hue because a yellow or a green is light by nature: the light scheme darkens them until
/// white text holds 4.5:1, and the dark scheme uses one light value that carries dark ink at every hue. `SpaceAccentTests` measures the whole wheel.
public enum SpaceAccent {
    /// `defaultTheme()` of the Mac is `themeFromHue(250)`.
    public static let defaultHue = 250.0

    /// The hue of a space, 0..359, the Mac's `themeHue`; the default one when the space has no valid colour.
    public static func hue(of space: Space) -> Double { SpaceTheme.hue(of: space).map(normalized) ?? defaultHue }

    /// `--accent-l`: `min(44, max(26.5, 51 - hue * 0.43) + max(0, hue - 180) * 0.4)` percent.
    static func lightness(hue: Double) -> Double {
        min(44, max(26.5, 51 - hue * 0.43) + max(0, hue - 180) * 0.4) / 100
    }

    /// `--accent`: the fill of a control and the colour of a tick or a switch. With "Increase contrast" it steps away from the ground.
    public static func accent(hue: Double, dark: Bool, increasedContrast: Bool = false) -> HexColor {
        let h = normalized(hue)
        let light = lightness(hue: h) - (increasedContrast ? 0.08 : 0)
        return SpaceTheme.hex(from: .init(h: h, s: dark ? 0.80 : 0.78, l: dark ? (increasedContrast ? 0.80 : 0.70) : light))
    }

    /// `--accent-text`: the accent as a link or a small icon on the plain ground, lighter in the dark scheme and darker in the light one.
    public static func text(hue: Double, dark: Bool, increasedContrast: Bool = false) -> HexColor {
        let h = normalized(hue)
        let light = lightness(hue: h) - (increasedContrast ? 0.20 : 0.14)
        return SpaceTheme.hex(from: .init(h: h, s: 0.70, l: dark ? (increasedContrast ? 0.86 : 0.78) : light))
    }

    /// The tint of the system's controls, which write their own labels in it. In the dark scheme the fill accent is under 4.5:1 as text on the grouped
    /// ground of a form (a blue hue), so the tint is the text accent there; the dark ink of `onAccent` holds on it too. In the light scheme a yellow or a
    /// green is just under 4.5:1 on the grouped ground: it is darkened until it holds.
    public static func tint(hue: Double, dark: Bool, increasedContrast: Bool = false) -> HexColor {
        if dark { return text(hue: hue, dark: true, increasedContrast: increasedContrast) }
        let h = normalized(hue)
        let ground = increasedContrast ? HexColor(red: 0xeb, green: 0xeb, blue: 0xf0) : HexColor(red: 0xf2, green: 0xf2, blue: 0xf7)
        var light = lightness(hue: h) - (increasedContrast ? 0.08 : 0)
        var color = SpaceTheme.hex(from: .init(h: h, s: 0.78, l: light))
        while TintContrast.ratio(color, ground) < TintContrast.aaText, light > 0 {
            light -= 0.005
            color = SpaceTheme.hex(from: .init(h: h, s: 0.78, l: light))
        }
        return color
    }

    /// The ink on an accent fill, white in the light scheme and near-black in the dark one (#16141F, the rule common to the iOS boards of 24 December 2026).
    public static func onAccent(dark: Bool) -> HexColor { dark ? HexColor(red: 0x0c, green: 0x0f, blue: 0x1a) : HexColor(red: 255, green: 255, blue: 255) }

    private static func normalized(_ hue: Double) -> Double { ((hue.rounded().truncatingRemainder(dividingBy: 360)) + 360).truncatingRemainder(dividingBy: 360) }
}
