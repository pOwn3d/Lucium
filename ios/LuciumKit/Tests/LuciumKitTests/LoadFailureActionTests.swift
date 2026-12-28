import Foundation
import XCTest
@testable import LuciumKit

final class LoadFailureActionTests: XCTestCase {
    private func failure(_ kind: LoadFailure.Kind, _ address: String = "https://example.org/a") -> LoadFailure {
        LoadFailure(kind: kind, address: address)
    }

    func testEachOfTheTenKindsHasItsOneAction() {
        let expected: [LoadFailure.Kind: LoadFailure.Action] = [
            .offline: .retry, .hostNotFound: .retry, .timedOut: .retry, .cannotConnect: .retry, .connectionLost: .retry, .secureConnection: .goBack,
            .other: .retry, .processEnded: .retry, .badAddress: .editAddress, .certificate: .goBack, .tooManyRedirects: .eraseSiteData,
        ]
        XCTAssertEqual(expected.count, LoadFailure.Kind.allCases.count)
        for kind in LoadFailure.Kind.allCases { XCTAssertEqual(failure(kind).action(canGoBack: true), expected[kind], kind.rawValue) }
    }

    func testNoDeadButton() {
        XCTAssertNil(failure(.badAddress, "").action(canGoBack: true))
        XCTAssertNil(failure(.certificate, "").action(canGoBack: false))
        XCTAssertEqual(failure(.certificate).action(canGoBack: false), .retry)
        XCTAssertNil(failure(.tooManyRedirects, "").action(canGoBack: true))
        XCTAssertNil(failure(.timedOut, "").action(canGoBack: true))
    }

    func testRetryIsTheSecondButtonOnlyWhereTheFirstIsSomethingElse() {
        let second: Set<LoadFailure.Kind> = [.certificate, .secureConnection, .tooManyRedirects]
        for kind in LoadFailure.Kind.allCases {
            XCTAssertEqual(failure(kind).secondaryAction(canGoBack: true), second.contains(kind) ? .retry : kind == .badAddress ? .search : nil, kind.rawValue)
        }
        XCTAssertNil(failure(.certificate).secondaryAction(canGoBack: false))
    }

    func testAWrongAddressCanBeSearchedForEvenThoughItReadsAsOne() {
        XCTAssertNil(failure(.badAddress, "").secondaryAction(canGoBack: false))
        XCTAssertEqual(AddressResolver.searchAddress(for: "exemple.org", template: "https://moteur.example/?q=%s"), "https://moteur.example/?q=exemple.org")
    }

    func testADeviceOfTheLocalNetworkKeepsTryAgainAsItsMainButton() {
        for address in ["https://homeassistant.local:8123/", "https://192.168.1.20:8123/"] {
            for kind in [LoadFailure.Kind.certificate, .secureConnection] {
                XCTAssertEqual(failure(kind, address).action(canGoBack: true), .retry, address)
                XCTAssertNil(failure(kind, address).secondaryAction(canGoBack: true), address)
                XCTAssertNotNil(failure(kind, address).httpAddress, address)
            }
        }
    }

    @MainActor
    func testTheReloadOnlyLeavesOnceTheErasureIsOver() async {
        var order: [String] = []
        let loop = failure(.tooManyRedirects)
        let erased = await LoadFailure.eraseThenReload(loop, host: "example.org", page: { "https://example.org/a" }, erase: {
            await Task.yield()
            order.append("erased")
            return 3
        }, reload: { order.append("reload \($0)") })
        XCTAssertEqual(erased, 3)
        XCTAssertEqual(order, ["erased", "reload https://example.org/a"])
    }

    @MainActor
    func testNothingIsReloadedForAnotherSiteAnotherFailureOrNoScreen() async {
        for (shown, host) in [(failure(.tooManyRedirects), "other.example"), (failure(.timedOut), "example.org"), (nil, "example.org")] {
            _ = await LoadFailure.eraseThenReload(shown, host: host, page: { nil }, erase: { 0 }, reload: { XCTFail("reloaded \($0)") })
        }
    }

    @MainActor
    func testAnAddressThePersonLeftDuringTheErasureIsNotLoadedAgain() async {
        var page = "https://example.org/a"
        _ = await LoadFailure.eraseThenReload(failure(.tooManyRedirects), host: "example.org", page: { page }, erase: {
            page = "https://elsewhere.example/"
            return 1
        }, reload: { XCTFail("reloaded \($0)") })
    }

    func testAPrivateTabIsNotOfferedTheErasureOfTheProfile() {
        XCTAssertEqual(failure(.tooManyRedirects).action(canGoBack: false, isPrivate: true), .retry)
    }

    func testGoingBackShowsThePageThatWasThereBeforeSkippingPastIt() {
        let refused = failure(.certificate)
        XCTAssertEqual(refused.backStep(currentPage: "https://before.example/", canGoBack: true), .reveal)
        XCTAssertEqual(refused.backStep(currentPage: "https://before.example/", canGoBack: false), .reveal)
        XCTAssertEqual(refused.backStep(currentPage: refused.address, canGoBack: true), .goBack)
        XCTAssertNil(refused.backStep(currentPage: nil, canGoBack: false))
    }
}
