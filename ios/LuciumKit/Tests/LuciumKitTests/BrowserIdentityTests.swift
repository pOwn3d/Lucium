import Testing
@testable import LuciumKit

@Suite("What a page is told the browser is")
struct BrowserIdentityTests {
    @Test func theTailHasTheSafariShapeAndTheVersionOfTheSystem() {
        #expect(BrowserIdentity.applicationName(major: 26, minor: 5) == "Version/26.5 Mobile/15E148 Safari/604.1")
    }
}
