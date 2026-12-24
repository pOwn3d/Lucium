import LuciumKit
import WebKit
import XCTest
@testable import Lucium

/// Audit IOS-01: what a page asks of the browser itself. Real web views and real pages from a local server; no window.
@MainActor
final class PageUITests: BrowserCoreTestCase {
    func testALinkThatAsksForANewWindowOpensATab() async throws {
        let model = await makeModel()
        try await load("/a.html", in: model)
        let first = try XCTUnwrap(model.activeTab)
        let view = try XCTUnwrap(model.webView)
        let link = "var a = document.createElement('a'); a.href = '/b.html'; a.target = '_blank'; document.body.appendChild(a); a.click()"
        try await view.evaluateJavaScript(link + "; true")
        try await eventually("a second tab is on screen") { model.activeTab?.id != first.id && model.webView?.url?.path == "/b.html" }
        XCTAssertEqual(model.state.tabs.count, 2)
    }

    func testAConfirmWaitsForTheAnswerOfThePerson() async throws {
        let model = await makeModel()
        try await load("/a.html", in: model)
        let tab = try XCTUnwrap(model.activeTab)
        let view = try XCTUnwrap(model.webView)
        try await view.evaluateJavaScript("setTimeout(function () { document.title = String(confirm('Go on?')) }, 0); true")
        try await eventually("the dialog is shown") { model.pagePanels[tab.id] != nil }
        XCTAssertEqual(model.pagePanels[tab.id]?.message, "Go on?")
        model.answerPanel(tab: tab.id, "")
        try await eventually("the page got yes") { view.title == "true" }
        XCTAssertTrue(model.pagePanels.isEmpty)
    }

    func testClosingATabAnswersItsDialog() async throws {
        let model = await makeModel()
        try await load("/a.html", in: model)
        let tab = try XCTUnwrap(model.activeTab)
        try await XCTUnwrap(model.webView).evaluateJavaScript("setTimeout(function () { alert('Bye') }, 0); true")
        try await eventually("the dialog is shown") { model.pagePanels[tab.id] != nil }
        model.close(tab)
        XCTAssertTrue(model.pagePanels.isEmpty)
    }

    /// The rule below is only worth something if WebKit can reach it: an optional method under a wrong name is never called, and no test of the rule sees it.
    func testWebKitReachesTheCameraAndMicrophoneRule() async {
        let model = await makeModel()
        let selector = NSSelectorFromString("webView:requestMediaCapturePermissionForOrigin:initiatedByFrame:type:decisionHandler:")
        XCTAssertTrue(model.pageUI.responds(to: selector))
    }

    func testAPageThatIsNotOnScreenGetsNeitherCameraNorMicrophone() async throws {
        let model = await makeModel()
        try await load("/a.html", in: model)
        let first = try XCTUnwrap(model.webView)
        XCTAssertEqual(model.capturePermission(for: first), .prompt)
        model.newTab()
        XCTAssertEqual(model.capturePermission(for: first), .deny)
    }
}
