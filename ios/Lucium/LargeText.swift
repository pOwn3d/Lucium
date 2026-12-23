import SwiftUI

/// What keeps the words whole at the accessibility sizes of text (Lucium-ios-retours-graphiste.md, §2): a line breaks between two words, never inside one.

/// A switch beside its words leaves them half a line, and the system then hyphenates them: at those sizes the switch goes under the words.
struct LargeTextToggleStyle: ToggleStyle {
    @Environment(\.dynamicTypeSize) private var typeSize

    func makeBody(configuration: Configuration) -> some View {
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: Gap.s) {
                configuration.label
                // The words stay the name of the switch for VoiceOver.
                Toggle(isOn: configuration.$isOn) { configuration.label }.labelsHidden().toggleStyle(.switch)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Toggle(configuration).toggleStyle(.switch)
        }
    }
}

extension View {
    /// For a value that is one word (the name of a search engine): no line can break it, so it gets smaller instead of being cut.
    func wholeWord() -> some View { lineLimit(1).minimumScaleFactor(0.5) }

    /// Centres an icon on the first line of the words beside it, in a row aligned on its top. `height` is the height of that line.
    func onFirstLine(_ height: CGFloat) -> some View { frame(height: height) }
}
