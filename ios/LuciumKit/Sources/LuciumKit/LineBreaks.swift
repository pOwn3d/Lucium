/// Where a line of a text of the interface may break, so that its words can be kept whole at the accessibility sizes of text (audit of 24 December 2026,
/// board 8: a word wider than its line is hyphenated by the system, « Synchroni-sation », and nothing turns that off).
public enum LineBreaks {
    /// The parts no line may cut: the words, and each half of a compound word after its own hyphen (« au- », « dessus »). A no-break space holds two
    /// words together, as it does on screen.
    public static func pieces(of text: String) -> [String] {
        var pieces: [String] = []
        var piece = ""
        for character in text {
            if character == " " || character == "\n" {
                if !piece.isEmpty { pieces.append(piece) }
                piece = ""
                continue
            }
            piece.append(character)
            if character == "-" {
                pieces.append(piece)
                piece = ""
            }
        }
        if !piece.isEmpty { pieces.append(piece) }
        return pieces
    }
}
