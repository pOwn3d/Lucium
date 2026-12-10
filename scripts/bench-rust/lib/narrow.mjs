// The best JavaScript found for folding the text of a page: one pass over its units, straight into a one-byte string. A unit outside
// Latin-1 becomes U+0001 (positions are kept): V8 searches one-byte strings faster, and a query written in Latin-1 finds the same places.
// (A query holding a character outside Latin-1 has to be answered on the full folded text.)
const WIDE_QUERY = /[\u0001Ā-\uffff]/

export const isWide = (query) => WIDE_QUERY.test(query)

export function narrowFolder(foldAccentsAndQuotes) {
  const table = new Uint8Array(0x10000)
  const slot = (unit) => {
    const one = unit >= 0xd800 && unit < 0xe000 ? '\u0001' : foldAccentsAndQuotes(String.fromCharCode(unit))
    const code = one.length === 1 ? one.charCodeAt(0) : unit
    return (table[unit] = code > 0 && code < 256 ? code : 1)
  }
  // One buffer for every page (no allocation per page), grown when a text is longer.
  let out = Buffer.allocUnsafe(20_000)
  return (text) => {
    if (text.length > out.length) out = Buffer.allocUnsafe(text.length)
    for (let i = 0; i < text.length; i++) {
      const unit = text.charCodeAt(i)
      out[i] = table[unit] || slot(unit)
    }
    return out.toString('latin1', 0, text.length)
  }
}
