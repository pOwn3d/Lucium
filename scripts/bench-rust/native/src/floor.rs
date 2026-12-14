//! Floors: the least a Rust version could cost, bridge included, for parts where a faithful port would be a project of its own. Each does
//! only the unavoidable part of the work; the real port would be slower, so a floor that does not reach a threshold settles the question.
//! The key derivation is not a floor: it is the whole work, the one the application asks OpenSSL (BoringSSL in Electron) for.

use napi::bindgen_prelude::*;
use napi_derive::napi;
use serde::Deserialize;
use std::collections::HashMap;

#[napi]
pub fn scrypt_key(password: &[u8], salt: &[u8], log_n: u32, r: u32, p: u32) -> Result<Buffer> {
    let params = scrypt::Params::new(log_n as u8, r, p)
        .map_err(|e| Error::from_reason(e.to_string()))?;
    // 64 bytes, as the application derives them (export-crypto.ts: the AES key and the MAC key).
    let mut out = vec![0u8; 64];
    scrypt::scrypt(password, salt, &params, &mut out)
        .map_err(|e| Error::from_reason(e.to_string()))?;
    Ok(out.into())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Condition {
    url_filter: Option<String>,
    regex_filter: Option<String>,
    request_domains: Option<Vec<String>>,
    initiator_domains: Option<Vec<String>>,
    excluded_initiator_domains: Option<Vec<String>>,
    excluded_request_domains: Option<Vec<String>>,
}

#[derive(Deserialize)]
struct Rule {
    id: u32,
    condition: Condition,
}

/// declarativeNetRequest rule files: read, then filed by domain or by the longest word of the filter. No validation, no matching.
#[napi]
pub fn rules_floor(files: Vec<String>) -> Result<u32> {
    let mut by_key: HashMap<String, Vec<u32>> = HashMap::new();
    let mut rules = Vec::new();
    for file in &files {
        let parsed: Vec<Rule> =
            serde_json::from_str(file).map_err(|e| Error::from_reason(e.to_string()))?;
        rules.extend(parsed);
    }
    for rule in &rules {
        let c = &rule.condition;
        if let Some(domains) = &c.request_domains {
            for domain in domains {
                by_key.entry(domain.to_ascii_lowercase()).or_default().push(rule.id);
            }
            continue;
        }
        let token = c
            .url_filter
            .as_deref()
            .and_then(|f| f.split(|ch: char| !ch.is_ascii_alphanumeric()).max_by_key(|t| t.len()));
        by_key.entry(token.unwrap_or("").to_ascii_lowercase()).or_default().push(rule.id);
    }
    let kept = rules
        .iter()
        .filter(|r| r.condition.regex_filter.is_none())
        .count();
    let lists: usize = rules
        .iter()
        .map(|r| {
            let c = &r.condition;
            [&c.initiator_domains, &c.excluded_initiator_domains, &c.excluded_request_domains]
                .iter()
                .map(|l| l.as_ref().map_or(0, Vec::len))
                .sum::<usize>()
        })
        .sum();
    Ok((kept + by_key.len() + lists) as u32)
}

/// A JSON text: copied over the boundary and read once, counting its values without giving their positions back.
#[napi]
pub fn json_floor(text: String) -> u32 {
    let bytes = text.as_bytes();
    let mut values = 0u32;
    let mut in_string = false;
    let mut escaped = false;
    for &b in bytes {
        if in_string {
            if escaped {
                escaped = false;
            } else if b == b'\\' {
                escaped = true;
            } else if b == b'"' {
                in_string = false;
            }
        } else if b == b'"' {
            in_string = true;
        } else if matches!(b, b'{' | b'[' | b',') {
            values += 1;
        }
    }
    values
}
