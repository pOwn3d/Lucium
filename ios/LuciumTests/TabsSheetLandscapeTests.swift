import LuciumKit
import SwiftUI
import UIKit
import XCTest
@testable import Lucium

/// A phone held sideways: with eight favourites the first tab of the sheet is still on screen without scrolling, and the bar is one row. Drawn off screen.
@MainActor
final class TabsSheetLandscapeTests: BrowserCoreTestCase {
    func testAnOpenTabIsOnScreenWithoutScrolling() async throws {
        let now = 1_790_000_000_000.0
        var state = BrowserModel.defaultState()
        state.openTab(id: "pinned", in: "work", url: "https://carnet.example/", title: "Carnet", now: now)
        state.pin(tabId: "pinned")
        for index in 0..<8 { state.addFavorite(id: "fav\(index)", url: "https://site\(index).example/", title: "Site", in: "work") }
        let model = BrowserModel(state: state, clock: { now })
        await model.prepare()

        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first, "the host has no scene")
        // SwiftUI builds its accessibility nodes only for an assistive technology or a test driver: say there is one.
        let library = try XCTUnwrap(dlopen("/usr/lib/libAccessibility.dylib", RTLD_NOW), "no accessibility library")
        let symbol = try XCTUnwrap(dlsym(library, "_AXSSetAutomationEnabled"), "no automation switch")
        let setAutomation = unsafeBitCast(symbol, to: (@convention(c) (Int32) -> Void).self)
        setAutomation(1)
        defer { setAutomation(0) }

        let window = UIWindow(windowScene: scene)
        window.frame = CGRect(x: 0, y: 0, width: 750, height: 381)
        let controller = UIHostingController(rootView: TabsSheet(model: model))
        controller.traitOverrides.verticalSizeClass = .compact
        window.rootViewController = controller
        window.isHidden = false
        defer { window.isHidden = true }
        try await Task.sleep(for: .milliseconds(900))

        let list = try XCTUnwrap(Self.collectionView(in: controller.view), "the sheet has no list")
        let elements = Self.accessibilityElements(in: controller.view)
        // Found by its title, not by its index path: whatever is put above the tabs takes the first cell.
        let row = try XCTUnwrap(elements.first { $0.accessibilityLabel?.contains("Carnet") == true }, "the tab « Carnet » is not laid out")
        let visible = list.convert(list.bounds.inset(by: list.adjustedContentInset), to: nil).intersection(window.bounds)
        XCTAssertTrue(visible.contains(row.accessibilityFrame), "the tab « Carnet » \(row.accessibilityFrame) is outside \(visible)")

        let plus = try XCTUnwrap(elements.first { $0.accessibilityLabel == String(localized: "tabs.new") }, "the sheet has no « + »")
        XCTAssertTrue(window.bounds.contains(plus.accessibilityFrame), "« + » \(plus.accessibilityFrame) is off screen")
        XCTAssertLessThanOrEqual(plus.accessibilityFrame.maxY, visible.minY + 1, "« + » is not above the list")
    }

    func testTheBarIsOneRowOfFortyEightPoints() async {
        let model = BrowserModel(state: BrowserModel.defaultState(), clock: { 0 })
        await model.prepare()
        let controller = UIHostingController(rootView: BottomBar(model: model))
        controller.traitOverrides.verticalSizeClass = .compact
        controller.safeAreaRegions = []
        guard let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first else { return XCTFail("the host has no scene") }
        let window = UIWindow(windowScene: scene)
        window.frame = CGRect(x: 0, y: 0, width: 750, height: 381)
        window.rootViewController = controller
        window.isHidden = false
        defer { window.isHidden = true }
        window.layoutIfNeeded()
        try? await Task.sleep(for: .milliseconds(300))
        XCTAssertEqual(controller.sizeThatFits(in: CGSize(width: 750, height: 381)).height, 48, accuracy: 2)
    }

    /// Every node VoiceOver could reach under `node`, the views and the elements SwiftUI draws in them.
    private static func accessibilityElements(in node: NSObject) -> [NSObject] {
        var children = (node.accessibilityElements as? [NSObject]) ?? []
        if children.isEmpty, let view = node as? UIView { children = view.subviews }
        return [node] + children.flatMap { accessibilityElements(in: $0) }
    }

    private static func collectionView(in view: UIView) -> UICollectionView? {
        if let list = view as? UICollectionView { return list }
        return view.subviews.lazy.compactMap { collectionView(in: $0) }.first
    }
}
