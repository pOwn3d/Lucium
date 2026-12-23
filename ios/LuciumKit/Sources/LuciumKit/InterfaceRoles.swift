import Foundation

/// The colours of the secondary texts that iOS' own semantic colours held under 4.5:1 (card 2072). The light values are the ones the designer measured
/// (23 December 2026); in the dark scheme the system's own secondary colour passes and is kept (`Tokens.swift`), except where a value is written here.
/// They live here, and not in the application, so that the ratios are proved with `swift test`; `Tokens.swift` turns them into the colours the views name.
/// A fixed colour does not follow "Increase contrast" on its own, so each role carries the two values for that setting too.
public enum InterfaceRole: CaseIterable, Sendable {
    /// Values, section titles, explanations, addresses, on a plain ground.
    case secondaryText
    /// The hint of the search field, and the same kind of text on a filled field.
    case fieldHint
    /// A secondary text over the pale colour of a space or in a filled box, where the two greys above are too light (`texte-2` of the Mac).
    case tintedSecondaryText

    /// The second line of a row of the command bar. A chosen row is tinted with 14 % of the accent, and the plain grey is about 4:1 on it.
    public static func rowDetail(chosen: Bool) -> InterfaceRole { chosen ? .tintedSecondaryText : .secondaryText }

    /// In the dark scheme, without "Increase contrast", the system colour is the one drawn: the value here is what it measures, for the tests.
    public var keepsTheSystemColorInDark: Bool { self == .secondaryText }

    public func color(dark: Bool, increasedContrast: Bool) -> HexColor {
        func pair(_ light: Int, _ darkValue: Int) -> HexColor {
            let value = dark ? darkValue : light
            return HexColor(red: (value >> 16) & 255, green: (value >> 8) & 255, blue: value & 255)
        }
        switch (self, increasedContrast) {
        case (.secondaryText, false): return pair(0x6c6c70, 0x98989f)
        case (.secondaryText, true), (.fieldHint, true): return pair(0x3c3c43, 0xcfcdda)
        case (.fieldHint, false): return pair(0x5f5f64, 0x98989f)
        case (.tintedSecondaryText, false): return pair(0x4a4757, 0xcfcdda)
        case (.tintedSecondaryText, true): return pair(0x1b1a24, 0xf2f2f6)
        }
    }
}
