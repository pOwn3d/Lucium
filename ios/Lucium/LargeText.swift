import LuciumKit
import SwiftUI

/// What keeps the words whole at the accessibility sizes of text (Lucium-ios-retours-graphiste.md, §2): a line breaks between two words, never inside one.

/// A switch beside its words leaves them half a line, and the system then hyphenates them: at those sizes the switch goes under the words.
struct LargeTextToggleStyle: ToggleStyle {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.spaceHue) private var spaceHue
    @Environment(\.colorScheme) private var scheme

    func makeBody(configuration: Configuration) -> some View {
        // This style rebuilds the switch, so it gives it the accent itself: the system's green otherwise.
        let accent = Color(SpaceAccent.accent(hue: spaceHue, dark: scheme == .dark))
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: Gap.s) {
                configuration.label
                // The words stay the name of the switch for VoiceOver.
                Toggle(isOn: configuration.$isOn) { configuration.label }.labelsHidden().toggleStyle(SwitchToggleStyle(tint: accent))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Toggle(configuration).toggleStyle(SwitchToggleStyle(tint: accent))
        }
    }
}

/// A label whose words are never hyphenated: at the accessibility sizes of text, when its longest word is wider than the line, the whole label takes the
/// largest smaller size at which that word fits (at the usual sizes it is a plain text).
struct WholeWords: View {
    private let text: String
    @Environment(\.dynamicTypeSize) private var typeSize

    init(_ key: String.LocalizationValue) { text = String(localized: key) }
    init(verbatim text: String) { self.text = text }

    var body: some View {
        if typeSize.isAccessibilitySize {
            ViewThatFits(in: .horizontal) {
                ForEach(DynamicTypeSize.allCases.filter { $0 >= .xxxLarge && $0 <= typeSize }.reversed(), id: \.self) { size in
                    candidate.dynamicTypeSize(size)
                }
            }
        } else {
            Text(verbatim: text)
        }
    }

    /// The text, as wide as its widest word when it is asked how wide it would like to be: the hidden words say that width.
    private var candidate: some View {
        let pieces = LineBreaks.pieces(of: text)
        return ZStack(alignment: .leading) {
            ForEach(pieces.indices, id: \.self) { index in Text(verbatim: pieces[index]).fixedSize().hidden() }
            Text(verbatim: text).frame(idealWidth: 0, maxWidth: .infinity, alignment: .leading)
        }
    }
}

extension View {
    /// For a value that is one word (the name of a search engine): no line can break it, so it gets smaller instead of being cut.
    func wholeWord() -> some View { lineLimit(1).minimumScaleFactor(0.5) }

    /// Centres an icon on the first line of the words beside it, in a row aligned on its top. `height` is the height of that line.
    func onFirstLine(_ height: CGFloat) -> some View { frame(height: height) }
}

extension View {
    /// The red of a destructive button written in a list or a form: the system's own is under 4.5:1 on a cell. A disabled one still looks disabled.
    func destructiveInk() -> some View { modifier(DestructiveInk()) }

    /// A form of the iPad is a column in the middle, not a band across the screen.
    func formColumn() -> some View {
        frame(maxWidth: 600).frame(maxWidth: .infinity).background(Color(.systemGroupedBackground))
    }
}

private struct DestructiveInk: ViewModifier {
    @Environment(\.isEnabled) private var isEnabled

    func body(content: Content) -> some View {
        content.foregroundStyle(isEnabled ? Color.danger : Color.disabledInk)
    }
}
