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

        try await eventually("the failed address is on screen", { model.webView?.url?.absoluteString == failed })
        XCTAssertNil(model.loadFailures[tab])
    }
}
