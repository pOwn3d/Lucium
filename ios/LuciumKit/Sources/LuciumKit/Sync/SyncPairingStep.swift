/// Where a pairing is, for the sheet that shows it.
public enum SyncPairingStep: Equatable, Sendable {
    case idle
    /// Looking for the Mac at the addresses of the code.
    case connecting
    /// The request is sent: the person has to say yes on the Mac (it waits 60 seconds).
    case waitingForMac
    /// The Mac proved it holds the secret and nothing is kept yet: the person compares the code with the one on the Mac and says yes or no (§4.6).
    case comparing(SyncPairingProposal)
    /// The Mac is kept: the sheet says so until the person closes it. No name when the Mac's has nothing readable.
    case paired(macName: String?)

    /// The step a pairing ends on: success when a Mac was kept (its name), nothing otherwise (a failure and a cancellation go back to the form).
    public static func ended(keptMacName: String?) -> SyncPairingStep {
        guard let keptMacName else { return .idle }
        let name = SyncDeviceName.readable(keptMacName)
        return .paired(macName: name.isEmpty ? nil : name)
    }
}
