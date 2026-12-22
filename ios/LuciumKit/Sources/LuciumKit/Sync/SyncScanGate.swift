/// Which of the QR codes the camera reports is tried. The camera reports the same code many times a second, so a text is tried once: after a refusal or a failure
/// it is not read again by itself (trying it again is the person's gesture, a button of the sheet), while another code is tried at once.
public struct SyncScanGate: Sendable {
    private var lastScanned: String?

    public init() {}

    /// True when this text is to be tried, and remembered as tried.
    public mutating func accepts(_ text: String) -> Bool {
        guard text != lastScanned else { return false }
        lastScanned = text
        return true
    }

    /// The next reading of the same code is tried again: the person went to the settings of iOS to allow the local network.
    public mutating func forget() { lastScanned = nil }
}
