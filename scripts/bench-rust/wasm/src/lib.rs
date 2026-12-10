//! The same work as ../../native, compiled to WebAssembly with a hand-written boundary: texts are copied into the memory of the module,
//! the fields of one call separated by U+0000. One instance serves one process of the bench.

#[path = "../../native/src/fold.rs"]
mod fold;
#[path = "../../native/src/pages.rs"]
mod pages;

use adblock::lists::{FilterSet, ParseOptions};
use adblock::request::Request;
use adblock::Engine;
use std::cell::RefCell;

thread_local! {
    static ENGINE: RefCell<Option<Engine>> = const { RefCell::new(None) };
    static HISTORY: RefCell<Vec<(String, String, u32, f64)>> = const { RefCell::new(Vec::new()) };
    static OUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buffer = Vec::<u8>::with_capacity(len);
    let ptr = buffer.as_mut_ptr();
    std::mem::forget(buffer);
    ptr
}

/// Takes back a buffer made by `alloc` and filled by the caller.
unsafe fn take(ptr: *mut u8, len: usize) -> Vec<u8> {
    Vec::from_raw_parts(ptr, len, len)
}

unsafe fn text(ptr: *mut u8, len: usize) -> String {
    String::from_utf8_lossy(&take(ptr, len)).into_owned()
}

#[no_mangle]
pub extern "C" fn out_ptr() -> *const u8 {
    OUT.with(|o| o.borrow().as_ptr())
}

fn give(bytes: Vec<u8>) -> usize {
    let len = bytes.len();
    OUT.with(|o| *o.borrow_mut() = bytes);
    len
}

#[no_mangle]
pub unsafe extern "C" fn engine_build(ptr: *mut u8, len: usize) {
    let all = text(ptr, len);
    let mut set = FilterSet::new(false);
    for list in all.split('\0') {
        set.add_filter_list(list.to_string(), ParseOptions::default());
    }
    ENGINE.with(|e| *e.borrow_mut() = Some(Engine::new_with_filter_set(set)));
}

#[no_mangle]
pub extern "C" fn engine_serialize() -> usize {
    ENGINE.with(|e| give(e.borrow().as_ref().map(|e| e.serialize()).unwrap_or_default()))
}

#[no_mangle]
pub unsafe extern "C" fn engine_load(ptr: *mut u8, len: usize) -> u32 {
    let bytes = take(ptr, len);
    let mut engine = Engine::default();
    let ok = engine.deserialize(&bytes).is_ok();
    ENGINE.with(|e| *e.borrow_mut() = Some(engine));
    u32::from(ok)
}

#[no_mangle]
pub unsafe extern "C" fn engine_check(ptr: *mut u8, len: usize) -> u32 {
    let call = text(ptr, len);
    let mut fields = call.split('\0');
    let (url, source, kind, method) = (
        fields.next().unwrap_or(""),
        fields.next().unwrap_or(""),
        fields.next().unwrap_or(""),
        fields.next().unwrap_or(""),
    );
    let source = if source.is_empty() { url } else { source };
    let Ok(request) = Request::new(url, source, kind, method) else {
        return 0;
    };
    ENGINE.with(|e| {
        let borrow = e.borrow();
        let Some(engine) = borrow.as_ref() else {
            return 0;
        };
        let result = engine.check_network_request(&request);
        u32::from(result.should_block())
            | (u32::from(result.redirect.is_some()) << 1)
            | (u32::from(result.rewritten_url.is_some()) << 2)
    })
}

/// Lines of "title \0 url \0 count \0 last", joined by \u{1}.
#[no_mangle]
pub unsafe extern "C" fn history_build(ptr: *mut u8, len: usize) {
    let all = text(ptr, len);
    let visits = all
        .split('\u{1}')
        .map(|line| {
            let mut f = line.split('\0');
            (
                fold::fold(f.next().unwrap_or("")),
                fold::fold(f.next().unwrap_or("")),
                f.next().and_then(|v| v.parse().ok()).unwrap_or(0),
                f.next().and_then(|v| v.parse().ok()).unwrap_or(0.0),
            )
        })
        .collect();
    HISTORY.with(|h| *h.borrow_mut() = visits);
}

#[no_mangle]
pub unsafe extern "C" fn history_search(ptr: *mut u8, len: usize, limit: usize) -> usize {
    let folded = fold::fold(&text(ptr, len));
    let needle = folded.trim();
    let finder = memchr::memmem::Finder::new(needle);
    HISTORY.with(|h| {
        let visits = h.borrow();
        let mut found: Vec<(u32, u32)> = Vec::new();
        for (i, v) in visits.iter().enumerate() {
            let mut score = fold::score(&v.0, needle, &finder);
            if score < 100 {
                score = score.max(fold::score(&v.1, needle, &finder));
            }
            if score > 0 {
                found.push((score, i as u32));
            }
        }
        let order = |a: &(u32, u32), b: &(u32, u32)| {
            let (va, vb) = (&visits[a.1 as usize], &visits[b.1 as usize]);
            b.0.cmp(&a.0)
                .then(vb.2.cmp(&va.2))
                .then(vb.3.total_cmp(&va.3))
                .then(a.1.cmp(&b.1))
        };
        if found.len() > limit && limit > 0 {
            found.select_nth_unstable_by(limit - 1, order);
            found.truncate(limit);
        }
        found.sort_unstable_by(order);
        found.truncate(limit);
        give(found.iter().flat_map(|(_, i)| i.to_le_bytes()).collect())
    })
}

/// The key derivation of the vault: password then salt in one buffer, the key left in the output buffer.
#[no_mangle]
pub unsafe extern "C" fn scrypt_key(ptr: *mut u8, len: usize, password: usize, log_n: u32) -> usize {
    let bytes = take(ptr, len);
    let Ok(params) = scrypt::Params::new(log_n as u8, 8, 1) else {
        return 0;
    };
    let mut out = vec![0u8; 64];
    if scrypt::scrypt(&bytes[..password], &bytes[password..], &params, &mut out).is_err() {
        return 0;
    }
    give(out)
}

thread_local! {
    static PAGES: RefCell<Vec<pages::Page>> = const { RefCell::new(Vec::new()) };
}

/// Pages separated by U+0001, each `title U+0000 text U+0000 time`.
#[no_mangle]
pub unsafe extern "C" fn pages_build(ptr: *mut u8, len: usize) {
    let all = text(ptr, len);
    let built = all
        .split('\u{1}')
        .map(|line| {
            let mut f = line.split('\0');
            pages::Page {
                title: fold::fold(f.next().unwrap_or("")),
                text: fold::fold_same_length(f.next().unwrap_or("")),
                at: f.next().and_then(|v| v.parse().ok()).unwrap_or(0.0),
            }
        })
        .collect();
    PAGES.with(|p| *p.borrow_mut() = built);
}

/// The folded words separated by U+0000; the answer is the pairs (page, position) as 32-bit numbers in the output buffer.
#[no_mangle]
pub unsafe extern "C" fn pages_search(ptr: *mut u8, len: usize, limit: usize) -> usize {
    let query = text(ptr, len);
    let words: Vec<&str> = query.split('\0').collect();
    PAGES.with(|p| give(pages::search(&p.borrow(), &words, limit).iter().flat_map(|n| n.to_le_bytes()).collect()))
}
