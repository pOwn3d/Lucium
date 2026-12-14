//! The folding of src/shared/fold.ts and src/shared/page-index.ts, and the score of src/shared/command-bar-match.ts.

use unicode_normalization::UnicodeNormalization;

fn is_accent(c: char) -> bool {
    ('\u{300}'..='\u{36f}').contains(&c)
}

/// `foldAccentsAndQuotes`: NFD, accents off, typographic apostrophes and no-break spaces made ordinary, lower case.
pub fn fold(text: &str) -> String {
    if text.is_ascii() {
        return text.to_ascii_lowercase();
    }
    let stripped: String = text
        .nfd()
        .filter(|c| !is_accent(*c))
        .map(|c| match c {
            '’' | '‘' => '\'',
            '\u{a0}' | '\u{202f}' => ' ',
            other => other,
        })
        .collect();
    stripped.to_lowercase()
}

fn fold_one(c: char) -> char {
    let mut buffer = [0u8; 4];
    let one = fold(c.encode_utf8(&mut buffer));
    // One character folded to one character of the same length in UTF-16, or kept as it is.
    let mut folded = one.chars();
    match (folded.next(), folded.next()) {
        (Some(only), None) if only.len_utf16() == c.len_utf16() => only,
        _ => c,
    }
}

thread_local! {
    // What each character of the first plane folds to, filled as the characters are met (0: not yet).
    static FOLDED: std::cell::RefCell<Vec<u32>> = std::cell::RefCell::new(vec![0; 0x10000]);
}

/// `foldSameLength`: each character folded on its own, kept as it is when folding would change its length in UTF-16 units.
pub fn fold_same_length(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    FOLDED.with(|table| {
        let mut table = table.borrow_mut();
        for c in text.chars() {
            if c.is_ascii() {
                out.push(c.to_ascii_lowercase());
                continue;
            }
            let at = c as usize;
            if at >= table.len() {
                out.push(fold_one(c));
                continue;
            }
            if table[at] == 0 {
                table[at] = fold_one(c) as u32;
            }
            out.push(char::from_u32(table[at]).unwrap_or(c));
        }
    });
    out
}

/// The characters `/[\s/._'-]/` of JavaScript matches.
fn is_boundary(c: char) -> bool {
    matches!(c, '/' | '.' | '_' | '\'' | '-' | '\u{feff}') || (c.is_whitespace() && c != '\u{85}')
}

/// `scoreFolded`.
pub fn score(haystack: &str, needle: &str, finder: &memchr::memmem::Finder) -> u32 {
    if haystack.starts_with(needle) {
        return 100;
    }
    if let Some(at) = finder.find(haystack.as_bytes()) {
        return match haystack[..at].chars().next_back() {
            Some(before) if is_boundary(before) => 70,
            _ => 50,
        };
    }
    let mut rest = haystack;
    for c in needle.chars() {
        match rest.find(c) {
            Some(at) => rest = &rest[at + c.len_utf8()..],
            None => return 0,
        }
    }
    20
}
