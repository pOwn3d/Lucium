import XCTest
@testable import Lucium

/// Audit of 24 December 2026: what only the application can prove.
@MainActor
final class AuditTests: XCTestCase {
    func testAFailedDownloadOfTheNetworkIsSaidByTheCatalogue() {
        let expected: [Int: String] = [
            NSURLErrorNetworkConnectionLost: String(localized: "download.failed.connection-lost"),
            NSURLErrorNotConnectedToInternet: String(localized: "download.failed.offline"),
            NSURLErrorTimedOut: String(localized: "download.failed.timed-out"),
            NSURLErrorCannotFindHost: String(localized: "download.failed.unreachable"),
        ]
        for (code, message) in expected {
            XCTAssertEqual(DownloadsModel.failureMessage(NSError(domain: NSURLErrorDomain, code: code)), message, "\(code)")
        }
        let other = NSError(domain: "test", code: 1, userInfo: [NSLocalizedDescriptionKey: "disk full"])
        XCTAssertEqual(DownloadsModel.failureMessage(other), "disk full")
    }

    /// The pictures named by LuciumKit and by the icons exist in the catalogue of the application.
    func testTheNewPicturesAreInTheApplication() {
        for icon in [Icon.alert, .errorNotFound, .errorTimeout, .palette, .shield, .key, .lock, .spaces, .sync, .info, .document] {
            XCTAssertNotNil(UIImage(named: icon.rawValue), icon.rawValue)
        }
    }
}
