import Foundation

/// A name a device gave itself, shown as text.
public enum SyncDeviceName {
    /// A control character or a mark that turns the text round becomes a space, so that a name cannot disguise the line it is in (the Mac does the same for the
    /// name of an iPhone). Empty when nothing readable is left.
    public static func readable(_ name: String) -> String {
        String(String.UnicodeScalarView(name.unicodeScalars.map { scalar in
            switch scalar.properties.generalCategory {
            case .control, .format, .lineSeparator, .paragraphSeparator: " "
            default: scalar
            }
        })).trimmingCharacters(in: .whitespaces)
    }

    /// The name this iPhone gives itself to the Mac, from what `UIDevice.name` returns: readable, no longer than the protocol allows, and « iPhone » when nothing is
    /// left (the system gives only a generic name to an application without the entitlement for the person's own).
    public static func own(_ systemName: String) -> String {
        let kept = String(String.UnicodeScalarView(readable(systemName).unicodeScalars.prefix(SyncLimits.maxDeviceNameCharacters)))
        return kept.isEmpty ? "iPhone" : kept
    }
}
