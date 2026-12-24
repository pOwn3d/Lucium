import Foundation

/// A licence text is written with hard line breaks at some seventy columns. Drawn on a phone they leave a very ragged edge, and one `Text` holding the
/// whole GPL is not drawn at all at the largest sizes (the page stays white). This gives back the paragraphs, each on one line that the screen wraps.
public enum TextReflow {
    /// A break was made by the column when the first word of the next line would not have fitted under this many characters.
    static let width = 66

    public static func paragraphs(_ text: String) -> [String] {
        var paragraphs: [String] = []
        var current = ""
        var previousLength = 0
        func close() {
            if !current.isEmpty { paragraphs.append(current) }
            current = ""
        }
        for line in text.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline) {
            let words = line.trimmingCharacters(in: .whitespacesAndNewlines)
            // A blank line ends a paragraph; so does the line under a heading ("=====", "-----"), which says nothing by itself.
            if words.isEmpty || words.allSatisfy({ $0 == "=" || $0 == "-" }) {
                close()
                continue
            }
            let first = words.prefix { !$0.isWhitespace }.count
            if !current.isEmpty, !startsItem(words), previousLength + 1 + first > width {
                current += " " + words
            } else {
                close()
                current = words
            }
            previousLength = line.count
        }
        close()
        return paragraphs
    }

    /// "- x", "* x", "a) x", "1. x": a line of a list, kept on its own.
    private static func startsItem(_ words: String) -> Bool {
        words.wholeMatch(of: /(?:[-*•]|[a-z]\)|[0-9]{1,2}\.)\s.*/) != nil
    }
}
