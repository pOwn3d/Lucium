import LuciumKit
import SwiftUI

/// The pale colours of a space laid behind text (the sidebar, the sheet of tabs, the start page, the command bar, the chip of a space). How much of them is laid
/// is decided in LuciumKit (`TintContrast`): 35 % normally, nothing when the person asked for more contrast or less transparency, so that the text is on the
/// plain ground of the system then.
struct SpaceGradient: View {
    let colors: [Color]
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let dark = scheme == .dark
        let flat = TintContrast.opacity(dark: dark, increasedContrast: contrast == .increased, reduceTransparency: reduceTransparency) == 0
        LinearGradient(colors: colors.map { $0.opacity(flat ? 0 : TintContrast.opacity(under: HexColor($0, dark: dark), dark: dark)) },
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}
