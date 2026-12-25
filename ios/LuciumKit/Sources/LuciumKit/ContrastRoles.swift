import Foundation

/// The colours of the application's own that the system's did not hold to a ratio (card 2149, WCAG 2.2: 4.5:1 for text, 3:1 for an icon or a mark).
/// Like `InterfaceRole` they live here so that `swift test` measures them (`ContrastAuditTests`), and each carries its value for "Increase contrast".
private func rgb(_ value: Int) -> HexColor { HexColor(red: (value >> 16) & 255, green: (value >> 8) & 255, blue: value & 255) }

/// The ink of a state, drawn as an icon: 3:1.
public enum StateInk: CaseIterable, Sendable {
    /// A control that cannot be used now: dimmer than an enabled one (which is drawn in the plain ink), still visible.
    case disabled
    /// Something went well: the system's green is 2.2:1 on white.
    case success

    public func color(dark: Bool, increasedContrast: Bool) -> HexColor {
        switch self {
        case .disabled: rgb(increasedContrast ? (dark ? 0xc2c2c7 : 0x48484d) : (dark ? 0xa5a5ab : 0x64646a))
        case .success: rgb(increasedContrast ? (dark ? 0x4be06c : 0x11561f) : (dark ? 0x30d158 : 0x1c7430))
        }
    }
}

/// The fill of a swipe action, under the white words and icon the system draws on it, in both schemes: the system's orange, red and grey are under
/// 4.5:1 with white.
public enum ActionFill: CaseIterable, Sendable {
    case pin, archive, remove, delete

    public func color(increasedContrast: Bool) -> HexColor {
        switch self {
        case .pin: rgb(increasedContrast ? 0x322d8f : 0x4b45c4)
        case .archive: rgb(increasedContrast ? 0x743a00 : 0x9c4d00)
        case .remove: rgb(increasedContrast ? 0x3c3c43 : 0x5f5f64)
        case .delete: rgb(increasedContrast ? 0x8a0012 : 0xbf0019)
        }
    }
}

extension TileStyle {
    /// The letter of a site tile: black or white, whichever reads better on the tile. One of the two is always 4.5:1 or more, whatever the colour.
    public static func ink(on tile: HexColor) -> HexColor {
        let black = rgb(0x000000), white = rgb(0xffffff)
        return TintContrast.ratio(black, tile) >= TintContrast.ratio(white, tile) ? black : white
    }
}
