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
}
