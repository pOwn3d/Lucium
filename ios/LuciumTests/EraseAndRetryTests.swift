import LuciumKit
import WebKit
import XCTest
@testable import Lucium

/// « Delete the cookies of this site » on the screen of a loop of redirects: the data goes, then the address that failed is loaded again. No window.
@MainActor
final class EraseAndRetryTests: BrowserCoreTestCase {
    func testTheFailedAddressIsLoadedOnceTheDataIsErased() async throws {
        let model = await makeModel()
        try await load("/b.html", in: model)
        let tab = try XCTUnwrap(model.activeTab?.id)
        let failed = address("/a.html").absoluteString
        model.loadFailures[tab] = LoadFailure(kind: .tooManyRedirects, address: failed)

        _ = await model.clearSiteDataAndRetry(host: try XCTUnwrap(SiteData.host(of: failed)))

        // The URL of a web view is the requested one as soon as `load` is called, before WebKit has told anything: the proof is the page that was served,
        // its title, and the screen of the failure taken down by the navigation.
        try await eventually("the failed address is loaded", {
            model.webView?.url?.absoluteString == failed && model.activeTab?.title == "Page A" && model.loadFailures[tab] == nil
        })
        XCTAssertTrue(server.requestedPaths.contains("/a.html"), "\(server.requestedPaths)")
    }
}
