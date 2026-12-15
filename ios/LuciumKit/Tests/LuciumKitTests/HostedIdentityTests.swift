#if canImport(AppKit)
import AppKit
import SwiftUI
import Testing
import LuciumKit

/// The screen places a view the model owns (the web view of a tab). Checked on the Mac host, with AppKit's twin of the representable and no window.
@MainActor
struct HostedIdentityTests {
    private struct Placed: NSViewRepresentable {
        let view: NSView
        func makeNSView(context: Context) -> NSView { view }
        func updateNSView(_ nsView: NSView, context: Context) {}
    }

    private func screen(_ view: NSView) -> some View {
        Placed(view: view).identity(ofHosted: view).frame(width: 100, height: 100)
    }

    @Test func aNewViewOfTheSameTabIsTheOneShown() {
        let old = NSView()
        let host = NSHostingView(rootView: screen(old))
        host.frame = NSRect(x: 0, y: 0, width: 100, height: 100)
        host.layoutSubtreeIfNeeded()
        #expect(old.isDescendant(of: host))

        // What a change of profile does: the old view is taken out, and the same tab wakes with another one.
        old.removeFromSuperview()
        let new = NSView()
        host.rootView = screen(new)
        host.layoutSubtreeIfNeeded()
        #expect(new.isDescendant(of: host))
        #expect(!old.isDescendant(of: host))
    }
}
#endif
