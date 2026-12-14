//! The Rust variants of the study (docs/etude-rust.md), measured from Node through Node-API. Not part of the application.

mod floor;
mod fold;
mod pages;

use adblock::lists::{FilterSet, ParseOptions};
use adblock::request::Request;
use adblock::Engine;
use napi::bindgen_prelude::*;
use napi_derive::napi;

// ---------- content blocking: Brave's engine (adblock-rust) in the place of @ghostery/adblocker ----------

#[napi]
pub struct AdEngine {
    engine: Engine,
}

#[napi]
impl AdEngine {
    #[napi(factory)]
    pub fn build(lists: Vec<String>) -> AdEngine {
        let mut set = FilterSet::new(false);
        for list in lists {
            set.add_filter_list(list, ParseOptions::default());
        }
        AdEngine {
            engine: Engine::new_with_filter_set(set),
        }
    }

    #[napi(factory)]
    pub fn load(bytes: &[u8]) -> Result<AdEngine> {
        let mut engine = Engine::default();
        engine
            .deserialize(bytes)
            .map_err(|e| Error::from_reason(format!("{e:?}")))?;
        Ok(AdEngine { engine })
    }

    #[napi]
    pub fn serialize(&self) -> Buffer {
        self.engine.serialize().into()
    }

    /// 1 block, 2 redirect, 4 rewritten address.
    #[napi]
    pub fn check(&self, url: String, source: String, kind: String, method: String) -> u32 {
        let source = if source.is_empty() { &url } else { &source };
        let Ok(request) = Request::new(&url, source, &kind, &method) else {
            return 0;
        };
        let result = self.engine.check_network_request(&request);
        let mut out = 0;
        if result.should_block() {
            out |= 1;
        }
        if result.redirect.is_some() {
            out |= 2;
        }
        if result.rewritten_url.is_some() {
            out |= 4;
        }
        out
    }

    /// The hiding stylesheet of a page, from its address and the classes and ids it holds.
    #[napi]
    pub fn cosmetic(&self, url: String, classes: Vec<String>, ids: Vec<String>) -> String {
        let resources = self.engine.url_cosmetic_resources(&url);
        let mut selectors: Vec<String> = resources.hide_selectors.into_iter().collect();
        if !resources.generichide {
            selectors.extend(self.engine.hidden_class_id_selectors(
                &classes,
                &ids,
                &resources.exceptions,
            ));
        }
        let mut css = String::new();
        for selector in selectors {
            css.push_str(&selector);
            css.push_str("{display:none!important}\n");
        }
        css
    }
}

// ---------- history search (src/main/history.ts) ----------

struct Visit {
    title: String,
    url: String,
    count: u32,
    last: f64,
}

#[napi]
pub struct HistoryIndex {
    visits: Vec<Visit>,
}

#[napi]
impl HistoryIndex {
    #[napi(constructor)]
    pub fn new(titles: Vec<String>, urls: Vec<String>, counts: &[u32], lasts: &[f64]) -> HistoryIndex {
        let visits = titles
            .iter()
            .zip(&urls)
            .enumerate()
            .map(|(i, (title, url))| Visit {
                title: fold::fold(title),
                url: fold::fold(url),
                count: counts[i],
                last: lasts[i],
            })
            .collect();
        HistoryIndex { visits }
    }

    /// The indexes of the best matches, as `HistoryStore.search` orders them.
    #[napi]
    pub fn search(&self, query: String, limit: u32) -> Uint32Array {
        let folded = fold::fold(&query);
        let needle = folded.trim();
        let finder = memchr::memmem::Finder::new(needle);
        let mut found: Vec<(u32, u32)> = Vec::new();
        for (i, visit) in self.visits.iter().enumerate() {
            let mut score = fold::score(&visit.title, needle, &finder);
            if score < 100 {
                score = score.max(fold::score(&visit.url, needle, &finder));
            }
            if score > 0 {
                found.push((score, i as u32));
            }
        }
        let order = |a: &(u32, u32), b: &(u32, u32)| {
            let (va, vb) = (&self.visits[a.1 as usize], &self.visits[b.1 as usize]);
            b.0.cmp(&a.0)
                .then(vb.count.cmp(&va.count))
                .then(vb.last.total_cmp(&va.last))
                .then(a.1.cmp(&b.1))
        };
        let limit = limit as usize;
        if found.len() > limit && limit > 0 {
            found.select_nth_unstable_by(limit - 1, order);
            found.truncate(limit);
        }
        found.sort_unstable_by(order);
        found.truncate(limit);
        found.into_iter().map(|(_, i)| i).collect::<Vec<_>>().into()
    }
}

// ---------- search in the content of the pages (src/shared/page-index.ts) ----------

#[derive(serde::Deserialize)]
struct Saved {
    url: String,
    title: String,
    text: String,
    at: f64,
}

#[napi]
pub struct PageIndex {
    pages: Vec<pages::Page>,
    /// The address, the title and the text as kept, for an index read from its file (empty otherwise: JavaScript holds them).
    kept: Vec<(String, String, String)>,
}

/// `cleanIndexText`: NFC, control characters and runs of white space made one space, trimmed, cut at 20 000 UTF-16 units.
fn clean_text(raw: &str) -> String {
    use unicode_normalization::{is_nfc_quick, IsNormalized, UnicodeNormalization};
    // Text that the quick check says is already composed is read as it is.
    let composed: std::borrow::Cow<str> = if is_nfc_quick(raw.chars()) == IsNormalized::Yes { raw.into() } else { raw.nfc().collect::<String>().into() };
    let space = |c: char| c <= '\u{1f}' || c == '\u{7f}' || c == '\u{feff}' || (c.is_whitespace() && c != '\u{85}');
    let mut out = String::with_capacity(raw.len());
    let mut units = 0;
    let mut pending = false;
    for c in composed.chars() {
        if space(c) {
            pending = !out.is_empty();
            continue;
        }
        let needed = c.len_utf16() + usize::from(pending);
        if units + needed > 20_000 {
            // `slice` cuts after the white space was made one space: that space stays when it fits.
            if pending && units < 20_000 {
                out.push(' ');
            }
            break;
        }
        if pending {
            out.push(' ');
            pending = false;
        }
        out.push(c);
        units += needed;
    }
    out
}

#[napi]
impl PageIndex {
    #[napi(constructor)]
    pub fn new(titles: Vec<String>, texts: Vec<String>, ats: &[f64]) -> PageIndex {
        let pages = titles
            .iter()
            .zip(&texts)
            .enumerate()
            .map(|(i, (title, text))| pages::Page {
                title: fold::fold(title),
                text: fold::fold_same_length(text),
                at: ats[i],
            })
            .collect();
        PageIndex { pages, kept: Vec::new() }
    }

    /// The whole first use in Rust: read the file, clean it as `cleanIndex` does, fold it. The check of the address is reduced to its scheme,
    /// which can only favour Rust.
    #[napi(factory)]
    pub fn from_file(path: String) -> Result<PageIndex> {
        let bytes = std::fs::read(path)?;
        let saved: Vec<Saved> = serde_json::from_slice(&bytes).map_err(|e| Error::from_reason(e.to_string()))?;
        let mut seen = std::collections::HashSet::new();
        let mut index = PageIndex { pages: Vec::new(), kept: Vec::new() };
        let mut total = 0;
        for page in saved {
            if index.pages.len() >= 2_000 || !(page.url.starts_with("https://") || page.url.starts_with("http://")) {
                continue;
            }
            let text = clean_text(&page.text);
            let size = text.encode_utf16().count();
            if size < 40 || !seen.insert(page.url.clone()) {
                continue;
            }
            total += size + page.url.len() + page.title.encode_utf16().count();
            if total > 20_000_000 && !index.pages.is_empty() {
                break;
            }
            index.pages.push(pages::Page { title: fold::fold(&page.title), text: fold::fold_same_length(&text), at: page.at });
            index.kept.push((page.url, page.title, text));
        }
        Ok(index)
    }

    /// The address, title and text of a page of an index read from its file.
    #[napi]
    pub fn page(&self, at: u32) -> Vec<String> {
        self.kept.get(at as usize).map(|(u, t, x)| vec![u.clone(), t.clone(), x.clone()]).unwrap_or_default()
    }

    #[napi]
    pub fn search(&self, words: Vec<String>, limit: u32) -> Uint32Array {
        let words: Vec<&str> = words.iter().map(String::as_str).collect();
        pages::search(&self.pages, &words, limit as usize).into()
    }
}
