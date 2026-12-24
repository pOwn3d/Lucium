import LuciumKit
import SwiftUI

/// A host name, never cut inside one of its parts (`HostLines`); the end is truncated when no cut fits. Its cuts on several lines override the
/// `lineLimit` of the row around it, which would otherwise keep the first part alone.
struct HostText: View {
    let host: String

    var body: some View {
        ViewThatFits(in: .horizontal) {
            ForEach(HostLines.candidates(host), id: \.self) { lines in Text(verbatim: lines).lineLimit(nil).fixedSize() }
            Text(verbatim: host).lineLimit(1).truncationMode(.middle)
        }
    }
}
