import Foundation

/// Which navigation the screen has: the bar at the bottom (approach C of the mockups, `C1`) or the permanent sidebar of the iPad in landscape
/// (the `iPad · paysage` mockup). The choice follows the room the window has, not the device, so a window of the iPad that is narrowed (Split View,
/// Slide Over, a small Stage Manager window) goes back to the bar by itself and comes back to the sidebar when it grows.
public enum NavigationLayout: Equatable, Sendable {
    case bottomBar
    case sidebar

    /// The width of the sidebar, in points (the mockup's).
    public static let sidebarWidth = 320.0
    /// The narrowest window that gets the sidebar: it leaves the page at least 380 points next to the 320 of the sidebar.
    public static let minimumWidth = 700.0

    /// The sidebar needs the room of an iPad: a window that is wide in both the horizontal and the vertical size class (an iPhone in landscape is
    /// short, a half of Split View is narrow, so both keep the bar) and at least `minimumWidth` wide, in either orientation (board IP02: in portrait
    /// it starts folded and opens over the page, `SidebarPreference`). The largest sizes of text (the accessibility ones) keep the bar too: 320 points hold
    /// a line of such text for a word or two, where the full-screen sheet of tabs, drawn for them, holds it whole.
    public static func choose(width: Double, height: Double, regularWidth: Bool, regularHeight: Bool, largeText: Bool = false) -> NavigationLayout {
        guard regularWidth, regularHeight, !largeText, width >= minimumWidth else { return .bottomBar }
        return .sidebar
    }
}

/// Whether the iPad's sidebar is shown, chosen by hand and kept for each orientation (boards IP01 and IP02): open in landscape, folded in portrait
/// until the person says otherwise. In portrait an open sidebar lies over the page, and a choice made in it (a tab, a touch on the page) closes it.
public struct SidebarPreference: Codable, Equatable, Sendable {
    public var landscape = true
    public var portrait = false
    public static let fileName = "sidebar.json"

    public init(landscape: Bool = true, portrait: Bool = false) {
        self.landscape = landscape
        self.portrait = portrait
    }

    public func isShown(portrait isPortrait: Bool) -> Bool { isPortrait ? portrait : landscape }

    public mutating func set(_ shown: Bool, portrait isPortrait: Bool) {
        if isPortrait { portrait = shown } else { landscape = shown }
    }
}
