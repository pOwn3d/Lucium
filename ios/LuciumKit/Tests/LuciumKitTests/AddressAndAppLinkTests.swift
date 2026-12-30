import Foundation
import XCTest
@testable import LuciumKit

/// Where a page really is (the pill, « Not secure », the address in the command bar) and the links for other applications: rules of LuciumKit, and wiring read from the sources
/// (the views themselves need a simulator: `LuciumTests`).
final class AddressAndAppLinkTests: XCTestCase {
    private let repository = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    private func source(_ name: String) throws -> String {
        try String(contentsOf: repository.appendingPathComponent("ios/Lucium/\(name)"), encoding: .utf8)
    }

    private func pill() throws -> String {
        let bar = try source("BottomBar.swift")
        return String(bar[try XCTUnwrap(bar.range(of: "struct AddressLabel")).lowerBound...])
    }

    // MARK: The host in the pill

    /// Cut by its end, `accounts.google.com.check.example.net` hides the one name that says whose site it is.
    func testTheHostOfThePillIsCutByItsStart() throws {
        XCTAssertTrue(try pill().contains("Text(verbatim: model.host).truncationMode(.head)"))
    }

    /// Beside « Not secure » a narrow pill kept some eleven characters of the host: the words give way when the whole host does not fit with them.
    func testTheWordsOfAnInsecurePageShowOnlyWhenTheWholeHostFitsWithThem() throws {
        let body = try pill().replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
        XCTAssertTrue(body.contains("ViewThatFits(in: .horizontal) { row(words: true) row(words: false) }"))
        XCTAssertTrue(body.contains("if words { Text(\"bar.insecure\")"))
        // With no words left to drop, the name shrinks before it loses letters: at the largest sizes it kept six of them.
        XCTAssertTrue(body.contains(".minimumScaleFactor(typeSize.isAccessibilitySize ? 0.5 : 1)"))
    }

    // MARK: The connection

    func testAPageOverHttpOrWithUnprotectedContentIsNotSecure() {
        XCTAssertTrue(PageConnection.isInsecure(address: "http://example.com/a", onlySecureContent: false, isLoading: false))
        XCTAssertTrue(PageConnection.isInsecure(address: "HTTP://example.com", onlySecureContent: false, isLoading: true))
        XCTAssertTrue(PageConnection.isInsecure(address: "https://example.com", onlySecureContent: false, isLoading: false), "mixed content")
        XCTAssertFalse(PageConnection.isInsecure(address: "https://example.com", onlySecureContent: true, isLoading: false))
        // WebKit answers false before anything has arrived: no mark flashes while an https page loads.
        XCTAssertFalse(PageConnection.isInsecure(address: "https://example.com", onlySecureContent: false, isLoading: true))
        for address in ["", "about:blank", "data:text/html,a", "blob:https://example.com/1"] {
            XCTAssertFalse(PageConnection.isInsecure(address: address, onlySecureContent: false, isLoading: false), address)
        }
    }

    func testThePillSaysNotSecureAndTheModelFollowsTheView() throws {
        XCTAssertTrue(try pill().contains("if model.isInsecure"))
        XCTAssertTrue(try pill().contains("Text(\"bar.insecure\")"))
        for name in ["BottomBar.swift", "Sidebar.swift"] {
            XCTAssertTrue(try source(name).contains(".accessibilityValue(AddressLabel.spoken(model))"), name)
        }
        let model = try source("BrowserModel.swift")
        XCTAssertTrue(model.contains("view.observe(\\.hasOnlySecureContent, changeHandler: refresh)"))
        XCTAssertTrue(model.contains("isInsecure = PageConnection.isInsecure("))
    }

    func testTheCommandBarOpensWithTheAddressSelectedAndThePillCopiesIt() throws {
        XCTAssertTrue(try source("BrowserScreen.swift").contains("current: model.activeSpaceCovered ? \"\" : model.addressText"))
        let bar = try source("CommandBar.swift")
        XCTAssertTrue(bar.contains("TextSelection(range: text.startIndex..<text.endIndex)"))
        // Untouched, the address is not a search: the tabs and favourites stay listed.
        XCTAssertTrue(bar.contains("model.commandBarContent(for: text == current ? \"\" : text"))
        for name in ["BottomBar.swift", "Sidebar.swift"] {
            XCTAssertTrue(try source(name).contains("CopyAddressButton(model: model)"), name)
        }
    }

    // MARK: Links for other applications

    private func link(_ address: String, byPerson: Bool = true) -> AppLink.Decision {
        AppLink.decide(URL(string: address)!, byPerson: byPerson)
    }

    func testTheListedSchemesAreAskedForOnTheGestureOfThePersonOnly() {
        let cases: [(String, AppLink.Kind)] = [
            ("mailto:a@example.com?subject=Hi", .mail), ("MAILTO:a@example.com", .mail), ("tel:+33123456789", .call), ("sms:+33123456789", .message),
            ("facetime:a@example.com", .faceTime), ("facetime-audio:a@example.com", .faceTime), ("itms-apps://apps.apple.com/app/id1", .appStore),
            ("itms-appss://apps.apple.com/app/id1", .appStore),
        ]
        for (address, kind) in cases {
            XCTAssertEqual(link(address), .ask(kind), address)
            XCTAssertEqual(link(address, byPerson: false), .refuse, address)
        }
    }

    func testAnyOtherApplicationSchemeIsAskedForOnTheGestureOfThePersonOnly() {
        for address in ["mybank://pay", "ZoomMtg://zoom.us/join?confno=1", "shortcuts://run-shortcut?name=x", "spotify:track:1"] {
            XCTAssertEqual(link(address), .ask(.other), address)
            XCTAssertEqual(link(address, byPerson: false), .refuse, address)
        }
        XCTAssertEqual(link(String(repeating: "a", count: AppLink.maxSchemeLength) + ":x"), .ask(.other))
        XCTAssertEqual(link(String(repeating: "a", count: AppLink.maxSchemeLength + 1) + ":x"), .refuse)
    }

    func testSomeSchemesNeverLeaveAndAWebAddressStaysWithWebKit() {
        for address in [
            "itms-services://?action=download-manifest", "lucium://x", "LUCIUM-UI://x", "prefs:root", "App-Prefs:root", "x-apple-reminderkit://x",
            "smb://host/share", "ssh://host", "vnc://host", "ftp://host/a",
        ] {
            XCTAssertEqual(link(address), .refuse, address)
        }
        for address in ["https://example.com", "http://example.com", "about:blank", "about:srcdoc", "data:text/html,a", "blob:https://example.com/1", "javascript:void(0)", "file:///a.html"] {
            XCTAssertEqual(link(address), .web, address)
        }
        XCTAssertEqual(link("mailto:" + String(repeating: "a", count: ExternalLink.maxLength)), .refuse)
    }

    func testTheQuestionForAnotherSchemeNamesItInEveryLanguage() throws {
        XCTAssertTrue(try source("PrivacyScreen.swift").contains("case .other: \"applink.other \\("))
        let catalogue = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(try source("Localizable.xcstrings").utf8)) as? [String: Any])
        let entry = try XCTUnwrap((catalogue["strings"] as? [String: Any])?["applink.other %@"] as? [String: Any])
        let languages = try XCTUnwrap(entry["localizations"] as? [String: Any])
        for language in ["en", "es", "fr"] {
            let unit = (languages[language] as? [String: Any])?["stringUnit"] as? [String: Any]
            XCTAssertTrue((unit?["value"] as? String)?.contains("%@") == true, language)
        }
    }

    func testTheNavigationDelegateAsksBeforeAnotherAppIsOpened() throws {
        let navigation = try source("PrivacyNavigation.swift")
        XCTAssertTrue(navigation.contains("AppLink.decide(url, byPerson:"))
        XCTAssertFalse(navigation.contains("UIApplication.shared.open(url)"), "no scheme is opened without the question")
        XCTAssertTrue(try source("PrivacyScreen.swift").contains("model.navigationPolicy.openApp(request)"))
    }
}
