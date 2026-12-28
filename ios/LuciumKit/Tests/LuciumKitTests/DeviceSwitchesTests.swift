import Foundation
import Testing
@testable import LuciumKit

private func temporaryFile() throws -> URL {
    let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString, directoryHint: .isDirectory)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder.appending(path: "device-switches.json")
}

@Suite("The switches of this phone")
struct DeviceSwitchesTests {
    @Test func onlyTheFraudWarningIsOnUntilThePersonChooses() throws {
        #expect(DeviceSwitches.load(from: try temporaryFile()) == DeviceSwitches(warnFraudulentSites: true, allowLocation: false, openLinksInApps: false))
    }

    @Test func whatIsSavedIsReadBack() throws {
        let file = try temporaryFile()
        let switches = DeviceSwitches(warnFraudulentSites: false, allowLocation: true, openLinksInApps: false)
        try switches.save(to: file)
        #expect(DeviceSwitches.load(from: file) == switches)
    }

    @Test func aMissingKeyAndADamagedFileGiveTheDefaults() throws {
        let file = try temporaryFile()
        try Data(#"{"allowLocation":true}"#.utf8).write(to: file)
        #expect(DeviceSwitches.load(from: file) == DeviceSwitches(allowLocation: true))
        try Data("{".utf8).write(to: file)
        #expect(DeviceSwitches.load(from: file) == DeviceSwitches())
    }

    @Test func theRefusalScriptReplacesBothCallsOfTheGeolocation() {
        #expect(LocationRefusal.script.contains("'getCurrentPosition'"))
        #expect(LocationRefusal.script.contains("'watchPosition'"))
        #expect(LocationRefusal.script.contains("code: 1"))
    }
}

@Suite("A link that another application claims")
struct UniversalLinkRuleTests {
    private func stays(_ target: String, from current: String = "https://news.example/", activated: Bool = true, method: String = "GET",
                       isPrivate: Bool = false, open: Bool = false) -> Bool {
        UniversalLinkRule.staysInBrowser(target: URL(string: target)!, current: URL(string: current), linkActivated: activated, method: method,
                                         isPrivate: isPrivate, openLinksInApps: open)
    }

    @Test func itStaysWhileTheSwitchIsOff() {
        #expect(stays("https://video.example/watch"))
    }

    @Test func theSwitchLetsTheApplicationOpenButNeverFromAPrivateTab() {
        #expect(!stays("https://video.example/watch", open: true))
        #expect(stays("https://video.example/watch", isPrivate: true, open: true))
    }

    @Test func onlyAFollowedLinkToAnotherSiteIsTouched() {
        #expect(!stays("https://news.example/other"))
        #expect(!stays("https://video.example/", activated: false))
        #expect(!stays("https://video.example/", method: "POST"))
        #expect(!stays("mailto:someone@video.example"))
    }
}
