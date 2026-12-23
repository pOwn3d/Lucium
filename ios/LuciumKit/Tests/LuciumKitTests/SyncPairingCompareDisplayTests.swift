import Testing
@testable import LuciumKit

@Suite("SyncPairing: the code as it is drawn")
struct SyncPairingCompareDisplayTests {
    @Test func twoGroupsOfThreeAndTheValueStaysTheSame() {
        #expect(SyncPairingCompare.display("ABCDEF") == "ABC DEF")
        #expect(SyncPairingCompare.display("Q2W7ZK") == "Q2W 7ZK")
        #expect(SyncPairingCompare.display("Q2W7ZK").filter { $0 != " " } == "Q2W7ZK")
        #expect(SyncPairingCompare.display("") == "")
    }
}
