import LuciumKit
import SwiftUI
import UIKit

/// The design tokens of Lucium on iOS: the roles that `src/renderer/tokens.css` gives the Mac (radius, rhythm, status colours, accent),
/// so that a view names a role and never a number or a colour of its own. `LuciumKitTests/DesignTokensTests.swift` refuses a
/// literal corner radius, a hex colour or a named system colour in any other file of this folder.
/// Colours come from the system (they follow light, dark and increased contrast), from `InterfaceRole` in LuciumKit (the secondary
/// texts the system's colours held under 4.5:1) or from the asset catalogue (`AccentColor`).

/// Corner radii, from the smallest (a tag) to the largest (a card). Same names as `--r-s … --r-xl` of the Mac.
enum Radius {
    static let s: CGFloat = 8
    static let m: CGFloat = 10
    static let l: CGFloat = 12
    static let xl: CGFloat = 14
    /// A site tile scales its corner with its size (27 %), so that it stays the same shape at every size.
    static func tile(size: CGFloat) -> CGFloat { size * 0.27 }
}

/// The rhythm: the steps of the gaps and paddings (`--sp-1 … --sp-5` of the Mac, plus the 2 pt hairline gap of two stacked lines).
enum Gap {
    static let hair: CGFloat = 2
    static let xs: CGFloat = 4
    static let s: CGFloat = 8
    static let m: CGFloat = 12
    static let l: CGFloat = 16
    static let xl: CGFloat = 24
}

/// The width of a line: a hairline border, and the ring of a selection.
enum Stroke {
    static let hairline: CGFloat = 1
    static let ring: CGFloat = 2
}

/// Roles of colour. The accent is the one of the space (`SpaceAccentStyle.swift`; `AccentColor` is only the fallback); the status colours are the system's, which adapt to the scheme.
extension ShapeStyle where Self == Color {
    static var secondaryText: Color { Color.secondaryText }
    static var fieldHint: Color { Color.fieldHint }
    static var tintedSecondaryText: Color { Color.tintedSecondaryText }
}

extension Color {
    /// An error or a destructive action.
    static let danger = Color("Danger")
    /// The veil over the page while the sidebar lies on it, on an iPad held in portrait (board IP02).
    static let sidebarVeil = Color("SidebarVeil")
    /// The paper of a QR code: white in both schemes, a camera reads dark on light.
    static let qrPaper = Color("QrPaper")
    /// A success (a conflict settled, a step done).
    static let success = Color { StateInk.success.color(dark: $0, increasedContrast: $1) }
    /// A control that cannot be used now.
    static let disabledInk = Color { StateInk.disabled.color(dark: $0, increasedContrast: $1) }
    /// The fills of the swipe actions, under white: a pinned tab, an action that archives, a quiet one (remove from a list), a deletion.
    static let pinned = Color { ActionFill.pin.color(increasedContrast: $1) }
    static let archiving = Color { ActionFill.archive.color(increasedContrast: $1) }
    static let neutralAction = Color { ActionFill.remove.color(increasedContrast: $1) }
    static let deleting = Color { ActionFill.delete.color(increasedContrast: $1) }
    /// A field or a box over the colour of a space: the system's fill darkens it under the hint.
    static let fieldOnTint = Color(.systemBackground).opacity(0.72)
    /// The part of a mask that lets its view through (the fade at the edge of a row that scrolls).
    static let maskOpaque = Color.black
    /// The scrim that dims the page behind the sliding sidebar.
    static let scrim = Color.black.opacity(0.32)
    /// The shadow of a floating surface.
    static let shadow = Color.black.opacity(0.28)

    /// A secondary line that has to be read (the system's `.secondary` is 3.4:1 on white): 4.5:1 and more in both schemes (`HistoryListTests`).
    static let detailText = Color("DetailText")

    /// A secondary text on a plain ground. Never `.secondary`: the system's is under 4.5:1 on a light ground.
    static let secondaryText = Color(role: .secondaryText)
    /// The hint of a search field, and a secondary text on a filled field.
    static let fieldHint = Color(role: .fieldHint)
    /// A secondary text over the pale colour of a space or in a filled box.
    static let tintedSecondaryText = Color(role: .tintedSecondaryText)

    /// The second line of a row that may be tinted as chosen (`InterfaceRole.rowDetail`).
    static func rowDetail(chosen: Bool) -> Color { Color(role: .rowDetail(chosen: chosen)) }

    /// A colour of LuciumKit that follows the scheme and "Increase contrast", as the system colours do.
    private init(_ color: @escaping @Sendable (_ dark: Bool, _ high: Bool) -> HexColor) {
        self.init(uiColor: UIColor { UIColor(Color(color($0.userInterfaceStyle == .dark, $0.accessibilityContrast == .high))) })
    }

    /// Follows the scheme and "Increase contrast", as the system colours do.
    private init(role: InterfaceRole) {
        self.init(uiColor: UIColor { traits in
            let dark = traits.userInterfaceStyle == .dark
            if dark, role.keepsTheSystemColorInDark { return UIColor.secondaryLabel.resolvedColor(with: traits) }
            return UIColor(Color(role.color(dark: dark, increasedContrast: traits.accessibilityContrast == .high)))
        })
    }

    /// A colour that is data, read from the state (the theme of a space, written by the Mac): the only place where an RGB value becomes a colour.
    init(_ hex: HexColor) {
        self.init(.sRGB, red: Double(hex.red) / 255, green: Double(hex.green) / 255, blue: Double(hex.blue) / 255, opacity: 1)
    }
}

extension HexColor {
    /// The sRGB value a colour is drawn with in a scheme, to measure it (the letter of a tile, the colour of a space under a text).
    init(_ color: Color, dark: Bool) {
        var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
        UIColor(color).resolvedColor(with: UITraitCollection(userInterfaceStyle: dark ? .dark : .light)).getRed(&red, green: &green, blue: &blue, alpha: &alpha)
        self.init(red: Int((red * 255).rounded()), green: Int((green * 255).rounded()), blue: Int((blue * 255).rounded()))
    }
}
