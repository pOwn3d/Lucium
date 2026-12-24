// The bytes of the PDF a tab shows, from the cache of the browser: the document that was just loaded, read again without a request of Lucium's. A
// fetch `only-if-cached` does not reach the network by itself (Fetch standard); a service worker of the site sees it first, though, and may make a
// request of its own. It is made from the document itself, so that it looks in the same partition of the cache as the navigation did. A site that forbids storing (`no-store`) leaves nothing to read, and that is said.

export const PDF_WORLD = 4_200_091

export type CachedPdf = { kind: 'bytes'; bytes: Buffer } | { kind: 'not-kept' } | { kind: 'too-large' }

/** Whether the document is a PDF: its type only, not a byte of it. All that is asked of a PDF of a site before the person clicks. */
export const SHOWS_PDF_SCRIPT = "document.contentType === 'application/pdf'"

/** Run in an isolated world of the document: nothing for a page that is not a PDF, else `pdf <base64>`, `not-kept` or `too-large`. */
export function cachedPdfScript(maxBytes: number): string {
  return `(async () => {
  if (document.contentType !== 'application/pdf') return null
  try {
    const answer = await fetch(location.href, { cache: 'only-if-cached', mode: 'same-origin' })
    if (!answer.ok) return 'not-kept'
    const file = await answer.blob()
    if (file.size > ${Math.floor(maxBytes)}) return 'too-large'
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve('pdf ' + reader.result.slice(reader.result.indexOf(',') + 1))
      reader.onerror = () => resolve('not-kept')
      reader.readAsDataURL(file)
    })
  } catch {
    return 'not-kept'
  }
})()`
}

/** What the script answered, checked: anything else is nothing. */
export function cachedPdfOfAnswer(answer: unknown): CachedPdf | null {
  if (answer === 'not-kept' || answer === 'too-large') return { kind: answer }
  const found = typeof answer === 'string' ? /^pdf ([A-Za-z0-9+/]*={0,2})$/.exec(answer) : null
  return found ? { kind: 'bytes', bytes: Buffer.from(found[1]!, 'base64') } : null
}
