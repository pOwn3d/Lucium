/// How the tabs and the bar are laid out. A phone held sideways is short (compact vertical size class): the bar took two rows, and the spaces, the
/// search, the favourites and the two buttons of the sheet left no tab on screen. The designer's boards: IL01 (the bar), IL02 (the sheet).
public struct TabsSheetLayout: Equatable, Sendable {
    /// One bar at the top holds the space in a menu, « + » and « Done », in place of the header and of the two buttons of the foot.
    public let topBar: Bool
    /// Favourites and pinned tabs on the left, Today and the rest on the right.
    public let twoColumns: Bool
    /// The search is in the top bar; with the largest text it has a line of its own.
    public let searchInTopBar: Bool
    /// One column with the largest text: the tabs first, the favourites after them.
    public let favoritesLast: Bool
    public let showsProfile: Bool
    /// One row for the bar at the bottom, the spaces in a menu.
    public let singleRowBar: Bool

    public static func choose(compactHeight: Bool, largeText: Bool) -> TabsSheetLayout {
        TabsSheetLayout(topBar: compactHeight, twoColumns: compactHeight && !largeText, searchInTopBar: compactHeight && !largeText,
                        favoritesLast: compactHeight && largeText, showsProfile: !compactHeight, singleRowBar: compactHeight)
    }
}

/// The bar of a phone held sideways slides away as the page is scrolled down, and comes back on the way up, at the top of the page, or on a touch.
public struct BarCollapse: Equatable, Sendable {
    /// How far the page has to move one way before the bar follows: a finger that trembles moves nothing.
    public static let threshold = 24.0

    public private(set) var hidden = false
    /// The furthest point reached the way that would not change anything.
    private var anchor = 0.0

    public init() {}

    /// `offset` and `end` are the position of the page and the last one it can have. A page with little to scroll keeps its bar, and the positions
    /// past the end (a bounce, or the page growing as the bar leaves) change nothing: without that the bar would come and go by itself.
    public mutating func scrolled(to offset: Double, end: Double, byFinger: Bool) {
        if offset <= 0 { hidden = false; anchor = 0; return }
        if offset >= end && hidden { return }
        guard byFinger else { anchor = offset; return }
        anchor = hidden ? max(anchor, offset) : min(anchor, offset)
        if !hidden && offset - anchor > Self.threshold && end > 3 * Self.threshold {
            hidden = true
            anchor = offset
        } else if hidden && anchor - offset > Self.threshold {
            hidden = false
            anchor = offset
        }
    }

    public mutating func reveal() { hidden = false }
}
