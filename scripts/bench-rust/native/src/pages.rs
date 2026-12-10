//! The search in the content of the pages (src/shared/page-index.ts), shared by the native module and the WebAssembly one.

use memchr::memmem::Finder;

pub struct Page {
    pub title: String,
    pub text: String,
    pub at: f64,
}

/// For each result, in order: the page, then the position (in UTF-16 units) the snippet is cut around. `words` are already folded.
pub fn search(pages: &[Page], words: &[&str], limit: usize) -> Vec<u32> {
    if words.is_empty() {
        return Vec::new();
    }
    let phrase = words.join(" ");
    let phrase_finder = Finder::new(phrase.as_bytes());
    let finders: Vec<Finder> = words.iter().map(|w| Finder::new(w.as_bytes())).collect();
    let mut found: Vec<(u32, f64, usize)> = Vec::new();
    for (i, page) in pages.iter().enumerate() {
        let holds = |f: &Finder| {
            f.find(page.title.as_bytes()).is_some() || f.find(page.text.as_bytes()).is_some()
        };
        if !finders.iter().all(holds) {
            continue;
        }
        let rank = u32::from(words.len() > 1 && phrase_finder.find(page.text.as_bytes()).is_some());
        found.push((rank, page.at, i));
    }
    found.sort_by(|a, b| b.0.cmp(&a.0).then(b.1.total_cmp(&a.1)).then(a.2.cmp(&b.2)));
    found.truncate(limit);
    let mut out = Vec::with_capacity(found.len() * 2);
    // The positions are worked out for the results that are given back only.
    for (_, _, i) in found {
        let text = &pages[i].text;
        let at = finders
            .iter()
            .find_map(|f| f.find(text.as_bytes()))
            .unwrap_or(0);
        out.push(i as u32);
        out.push(text[..at].encode_utf16().count() as u32);
    }
    out
}
