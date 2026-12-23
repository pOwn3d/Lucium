import LuciumKit
import SwiftUI
import WebKit

/// Follows the scroll of the page on screen for the bar of a phone held sideways (`BarCollapse` decides).
@MainActor
@Observable
final class BarScroll {
    private(set) var collapse = BarCollapse()
    @ObservationIgnored private var observation: NSKeyValueObservation?

    func follow(_ view: WKWebView?) {
        collapse.reveal()
        observation = view?.scrollView.observe(\.contentOffset) { [weak self] scroll, _ in
            // UIKit moves a scroll view on the main thread only.
            MainActor.assumeIsolated {
                let insets = scroll.adjustedContentInset
                self?.collapse.scrolled(to: scroll.contentOffset.y + insets.top,
                                        end: scroll.contentSize.height + insets.top + insets.bottom - scroll.bounds.height,
                                        byFinger: scroll.isDragging || scroll.isDecelerating)
            }
        }
    }

    func reveal() { collapse.reveal() }
}
