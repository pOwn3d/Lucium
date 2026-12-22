import Testing
@testable import LuciumKit

@Suite("Synchronisation: the name of this device")
struct SyncDeviceNameTests {
    @Test("a name the person gave arrives as it is")
    func kept() {
        #expect(SyncDeviceName.own("iPhone de test") == "iPhone de test")
    }

    @Test("nothing readable falls back to « iPhone »", arguments: ["", "   ", "\n\t", "\u{0}\u{202E}"])
    func fallback(name: String) {
        #expect(SyncDeviceName.own(name) == "iPhone")
    }

    @Test("a long name is cut at 80 characters")
    func cut() {
        #expect(SyncDeviceName.own(String(repeating: "é", count: 81)) == String(repeating: "é", count: 80))
    }

    @Test("control characters do not reach the Mac", arguments: [("a\u{0}b", "a b"), ("a\nb", "a b"), ("\u{202E}abc", "abc")])
    func controls(name: String, sent: String) {
        #expect(SyncDeviceName.own(name) == sent)
    }
}
