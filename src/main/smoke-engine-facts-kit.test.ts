import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { CHAIN, SUITES } from './smoke-suites'
import { ECH_PAGE, ENGINE_FACTS_PAGE, BROKEN_PDF, CHOICE_VALUE, FIELDS, FORM_PATH, FORM_VALUE, MEDIA_ACTIONS, PHONE, brokenTextScript, catchSaveScript, deviceVerdict, filledIn, inflated, isDrawOffered, onPage, pageRectScript, echVerdict, featuresOf, formPdf, holdsFieldValue, mediaScript, mediaVerdict, parallelVerdict, pdfAnnotateScript, pdfAnnotateVerdict, pdfFormVerdict, silentWav, webGpuScript, webGpuVerdict, CAPABILITY_APIS, capabilityScript, capabilityVerdict } from './smoke-engine-facts-kit'

// The verdicts of the suite `engine-facts`, which no one has run yet: what each would say for each thing the engine can do, so that the day it runs,
// a green or a red check means what its detail says. Electron is never reached.

const readyMedia = { hasSession: true, metadata: true, accepted: [...MEDIA_ACTIONS], refused: [], playing: 'playing', playbackState: 'playing' }

describe('the media keys', () => {
  it('reads the features a launch switches off', () => {
    expect(featuresOf('A, ,B,HardwareMediaKeyHandling')).toEqual(['A', 'B', 'HardwareMediaKeyHandling'])
    expect(featuresOf('')).toEqual([])
  })

  it('says the page side is ready only with a session, a title, the four handlers and no feature of the keys switched off', () => {
    expect(mediaVerdict(readyMedia, []).state).toBe('page-side-ready')
    expect(mediaVerdict(readyMedia, ['Other']).state).toBe('page-side-ready')
    expect(mediaVerdict(readyMedia, ['GlobalMediaControls'])).toMatchObject({ ok: true, state: 'keys-switched-off' })
    expect(mediaVerdict({ ...readyMedia, accepted: ['play', 'pause'] }, []).state).toBe('session-incomplete')
    expect(mediaVerdict({ ...readyMedia, metadata: false }, []).state).toBe('session-incomplete')
    expect(mediaVerdict({ ...readyMedia, hasSession: false }, []).state).toBe('no-session')
  })

  it('is a failed check, not a finding, when the page did not answer', () => {
    for (const answer of [undefined, null, 'boom', [], {}]) expect(mediaVerdict(answer, [])).toMatchObject({ ok: false, state: 'unreadable' })
  })

  it('asks the page for the four handlers and plays a real silent element', () => {
    for (const action of MEDIA_ACTIONS) expect(mediaScript()).toContain(`"${action}"`)
    expect(mediaScript()).toContain('new Audio(')
    const wav = Buffer.from(silentWav(1).split(',')[1] ?? '', 'base64')
    expect(wav.subarray(0, 4).toString()).toBe('RIFF')
    expect(wav.subarray(8, 12).toString()).toBe('WAVE')
    expect(wav.length).toBe(44 + 8000)
  })
})

describe('WebGPU', () => {
  const adapter = { vendor: 'apple', architecture: 'metal-3', description: 'Apple M3', fallback: false }

  it('tells the object, the adapter, the software adapter and the device apart', () => {
    expect(webGpuVerdict({ gpu: false, adapter: null, device: 'not tried', features: null })).toMatchObject({ ok: true, state: 'absent' })
    expect(webGpuVerdict({ gpu: true, adapter: 'none', device: 'not tried', features: null }).state).toBe('no-adapter')
    expect(webGpuVerdict({ gpu: true, adapter, device: 'ok', features: 12 })).toMatchObject({ ok: true, state: 'hardware-device' })
    expect(webGpuVerdict({ gpu: true, adapter: { ...adapter, fallback: true }, device: 'ok', features: 3 }).state).toBe('software-device')
    expect(webGpuVerdict({ gpu: true, adapter, device: 'error: OperationError: no', features: 3 }).state).toBe('adapter-without-device')
    expect(webGpuVerdict({ gpu: true, adapter, device: 'ok', features: 12 }).detail).toContain('Apple M3')
  })

  it('fails the check when requestAdapter threw or the answer is not the shape of the script', () => {
    expect(webGpuVerdict({ gpu: true, adapter: 'error: TypeError: x', device: 'not tried', features: null })).toMatchObject({ ok: false, state: 'unreadable' })
    for (const answer of [undefined, 'x', { adapter: 'none' }]) expect(webGpuVerdict(answer).ok).toBe(false)
    expect(webGpuScript()).toContain('requestAdapter()')
  })
})

describe('the device mode', () => {
  const desk = { width: 1200, height: 800, dpr: 2, touchPoints: 0, coarse: false, hoverNone: false, mobileUa: false }
  const phone = { width: PHONE.width, height: PHONE.height, dpr: PHONE.scaleFactor, touchPoints: 5, coarse: true, hoverNone: true, mobileUa: false }

  it('measures in a page that asks for the width of the device', () => {
    expect(ENGINE_FACTS_PAGE).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">')
    expect(readFileSync(join(__dirname, 'smoke-engine-facts.ts'), 'utf8')).toContain('res.end(ENGINE_FACTS_PAGE)')
  })

  it('says the size followed and came back, and reports touch and pointer', () => {
    expect(deviceVerdict(desk, phone, desk)).toMatchObject({ ok: true, state: 'size-followed-touch-coarse' })
    expect(deviceVerdict(desk, { ...phone, touchPoints: 0, coarse: false }, desk).state).toBe('size-followed-no-touch-fine')
  })

  it('says when the page did not follow, or did not come back', () => {
    expect(deviceVerdict(desk, desk, desk).state).toBe('size-not-followed')
    expect(deviceVerdict(desk, phone, phone).state).toBe('not-restored')
  })

  it('fails the check on an answer that is not a reading', () => {
    expect(deviceVerdict(desk, undefined, desk)).toMatchObject({ ok: false, state: 'unreadable' })
    expect(deviceVerdict(desk, { width: 'x' }, desk).ok).toBe(false)
  })
})

/** A script of the viewer, run against a stand-in for its document. */
const inViewer = (script: string, document: unknown, window: unknown = {}): Promise<unknown> => new Function('document', 'window', 'btoa', `return ${script}`)(document, window, btoa)
/** A document whose `selector` sits `depth` shadow roots down. */
const nested = (found: Record<string, unknown>): unknown => {
  const inner = { querySelector: (s: string) => found[s] ?? null, querySelectorAll: () => [] }
  return { querySelector: () => null, querySelectorAll: () => [{ shadowRoot: null }, { shadowRoot: inner }] }
}

describe('a PDF form', () => {
  it('builds a PDF with a text field, a checkbox and a list, and a valid cross-reference table', () => {
    const text = formPdf().toString('latin1')
    for (const part of ['/AcroForm', '/FT /Tx', '/FT /Btn', '/FT /Ch', `(${CHOICE_VALUE})`]) expect(text).toContain(part)
    const xref = Number(/startxref\n(\d+)/.exec(text)?.[1])
    expect(text.slice(xref, xref + 4)).toBe('xref')
    const offsets = Array.from(text.matchAll(/(\d{10}) 00000 n /g), (match) => Number(match[1]))
    expect(offsets).toHaveLength(10)
    offsets.forEach((offset, i) => expect(text.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`))
    expect(filledIn(formPdf())).toEqual({ text: false, check: false, choice: false })
  })

  it('finds a typed value as a string or as UTF-16 hexadecimal, and nothing else', () => {
    expect(holdsFieldValue(Buffer.from('5 0 obj << /FT /Tx /V (Lucium) >>', 'latin1'), 'Lucium')).toBe(true)
    expect(holdsFieldValue(Buffer.from('<< /V<FEFF004C0075006300690075006D> >>', 'latin1'), 'Lucium')).toBe(true)
    expect(holdsFieldValue(Buffer.from('<< /T (Lucium) >>', 'latin1'), 'Lucium')).toBe(false)
    expect(holdsFieldValue(Buffer.from('<< /V (Lucium2) >>', 'latin1'), 'Lucium')).toBe(false)
    expect(holdsFieldValue(Buffer.from('<< /V (a.b) >>', 'latin1'), 'a+b')).toBe(false)
  })

  it('judges each of the three fields of the saved file, and fails when there is no viewer or no file', () => {
    const all = Buffer.from(`/V (${FORM_VALUE}) /V /Yes /V (${CHOICE_VALUE})`)
    expect(pdfFormVerdict({ viewer: true, saved: all })).toMatchObject({ ok: true, state: 'values-kept' })
    expect(pdfFormVerdict({ viewer: true, saved: Buffer.from(`/V (${FORM_VALUE}) /V /Off /V (un)`) })).toMatchObject({ state: 'partly-kept', detail: expect.stringContaining('text true, checkbox false, list false') })
    expect(pdfFormVerdict({ viewer: true, saved: formPdf() })).toMatchObject({ state: 'values-not-found' })
    expect(pdfFormVerdict({ viewer: true, saved: null })).toMatchObject({ ok: false, state: 'no-file' })
    expect(pdfFormVerdict({ viewer: false, saved: all })).toMatchObject({ ok: false, state: 'no-viewer' })
    const unshown = pdfFormVerdict({ viewer: true, saved: null, noEmbed: 'no page on screen' })
    expect(unshown).toMatchObject({ ok: false, state: 'no-embed', detail: expect.stringContaining('no page on screen') })
  })

  it('opens the whole page, so that every field is where a click can reach it', () => {
    expect(FORM_PATH).toBe('/form.pdf#view=Fit')
    expect(readFileSync(join(__dirname, 'smoke-engine-facts.ts'), 'utf8')).toContain('openTab(`${base}${FORM_PATH}`)')
  })

  it('turns a point of the page, counted from its bottom, into a point of the window', () => {
    expect(onPage({ x: 10, y: 20, w: 600, h: 400 }, 0, 200)).toEqual({ x: 10, y: 20 })
    expect(onPage({ x: 10, y: 20, w: 600, h: 400 }, FIELDS.check[0], FIELDS.check[1])).toEqual({ x: 50, y: 240 })
  })

  it('reads where the page is, through the shadow roots of the viewer', async () => {
    const embed = { getBoundingClientRect: () => ({ x: 5, y: 7 }) }
    const viewer = { shadowRoot: nested({ embed }), viewport: { getPageScreenRect: () => ({ x: 1, y: 2, width: 30, height: 20 }) } }
    expect(await inViewer(pageRectScript(), nested({ 'pdf-viewer': viewer }))).toEqual({ x: 6, y: 9, w: 30, h: 20 })
    expect(await inViewer(pageRectScript(), nested({}))).toBeNull()
  })

  it('keeps the bytes the viewer would have written through the dialog of the system', async () => {
    const window: { __saved?: string | null; showSaveFilePicker?: () => Promise<{ createWritable(): Promise<{ write(part: unknown): Promise<void>; close(): Promise<void> }> }> } = {}
    await inViewer(catchSaveScript(), nested({}), window)
    const writable = await (await window.showSaveFilePicker!()).createWritable()
    await writable.write(Buffer.from('%PDF'))
    expect(window.__saved).toBeNull()
    await writable.write(Buffer.from('-1.7'))
    await writable.close()
    expect(Buffer.from(window.__saved!, 'base64').toString()).toBe('%PDF-1.7')
  })
})

describe('the annotations of a PDF', () => {
  const run = (ids: string[] | null): Promise<unknown> => inViewer(pdfAnnotateScript(), nested(ids ? { 'viewer-toolbar': { shadowRoot: { querySelector: (s: string) => (ids.includes(s) ? {} : null) } } } : {}))
  const stream = (content: string): string => `<< /Filter /FlateDecode >>stream\n${deflateSync(content).toString('latin1')}\nendstream`

  it('reads the annotation buttons of the toolbar, and judges an answer it cannot read', async () => {
    expect(await run(null)).toBeNull()
    expect(pdfAnnotateVerdict(await run(['#annotate']))).toMatchObject({ ok: true, state: 'draw' })
    expect(pdfAnnotateVerdict(await run(['#annotate', '#text-annotate']))).toMatchObject({ state: 'draw-and-text' })
    expect(pdfAnnotateVerdict(await run(['#text-annotate']))).toMatchObject({ state: 'text' })
    expect(pdfAnnotateVerdict(await run([]))).toMatchObject({ state: 'not-offered' })
    expect(pdfAnnotateVerdict(await run(null))).toMatchObject({ ok: false, state: 'unreadable' })
    expect(pdfAnnotateVerdict({ draw: true })).toMatchObject({ ok: false, state: 'unreadable' })
    expect([isDrawOffered({ draw: true }), isDrawOffered({ draw: false }), isDrawOffered('no viewer')]).toEqual([true, false, false])
  })

  it('counts the strokes written into the page, compressed or not, apart from the annotation objects', () => {
    const drawn = Buffer.from(`${stream('/GOOG:INKIsInker BMC S EMC /GOOG:INKIsInker BMC S EMC')} << /Subtype /Widget >>`, 'latin1')
    expect(inflated(drawn)).toContain('/GOOG:INKIsInker')
    expect(pdfAnnotateVerdict({ draw: true, text: false }, drawn).detail).toContain('2 stroke(s) in the page, 0 annotation object(s)')
    expect(pdfAnnotateVerdict({ draw: true, text: false }, Buffer.from('<< /Subtype /Ink >>')).detail).toContain('0 stroke(s) in the page, 1 annotation object(s)')
    expect(pdfAnnotateVerdict({ draw: true, text: false }).detail).toContain('no copy saved')
    expect(inflated(Buffer.from('stream\nplain\nendstream'))).toContain('plain')
  })

  it('quotes what the viewer says of a broken file', async () => {
    const dialog = { shadowRoot: { textContent: '  Erreur \n Échec de chargement  ' } }
    const said = await inViewer(brokenTextScript(), nested({ 'viewer-error-dialog': dialog }))
    expect(said).toBe('Erreur Échec de chargement')
    expect(await inViewer(brokenTextScript(), nested({}))).toBeNull()
    expect(pdfAnnotateVerdict({ draw: true, text: false }, null, said as string).detail).toContain('for a broken file: Erreur Échec de chargement')
    expect(pdfAnnotateVerdict({ draw: true, text: false }).detail).toContain('no message for a broken file')
    expect(BROKEN_PDF.toString().startsWith('%PDF-')).toBe(true)
  })
})

describe('Encrypted Client Hello', () => {
  it('reads the line sni= of the trace page', () => {
    expect(echVerdict('fl=1\nsni=encrypted\ntls=TLSv1.3\nhttp=http/2\n')).toEqual({ ok: true, state: 'encrypted', detail: 'sni=encrypted, tls=TLSv1.3, http=http/2' })
    expect(echVerdict('sni=plaintext\n')).toMatchObject({ ok: true, state: 'plaintext' })
    expect(echVerdict('sni=odd\n').state).toBe('other')
  })

  it('fails the check when the page is not the trace page', () => {
    expect(echVerdict('<html>blocked</html>')).toMatchObject({ ok: false, state: 'unreadable' })
    expect(echVerdict(undefined).ok).toBe(false)
    expect(ECH_PAGE).toMatch(/^https:\/\//)
  })
})

describe('parallel downloads', () => {
  it('fails when the saved file is not the one served, however it was fetched', () => {
    expect(parallelVerdict({ ranges: ['bytes=0-', 'bytes=8388608-'], mostOpen: 2, intact: false }, false)).toMatchObject({ ok: false, state: 'damaged' })
    expect(parallelVerdict({ ranges: ['bytes=0-', 'bytes=8388608-'], mostOpen: 2, intact: true }, false)).toMatchObject({ ok: true, state: 'parallel' })
  })

  it('says parallel when several streams were open or several starts were asked for', () => {
    expect(parallelVerdict({ ranges: ['bytes=0-', 'bytes=6000000-'], mostOpen: 2 }, false)).toMatchObject({ ok: true, state: 'parallel' })
    expect(parallelVerdict({ ranges: [undefined, 'bytes=100-'], mostOpen: 1 }, false).state).toBe('parallel')
    expect(parallelVerdict({ ranges: ['bytes=0-'], mostOpen: 2 }, false).state).toBe('parallel')
  })

  it('says single stream for one request, whole or from the first byte', () => {
    expect(parallelVerdict({ ranges: [undefined], mostOpen: 1 }, false).state).toBe('single-stream')
    expect(parallelVerdict({ ranges: ['bytes=0-'], mostOpen: 1 }, false).state).toBe('single-stream')
  })

  it('does not measure when the launch switched the feature off, and fails when the server saw nothing', () => {
    expect(parallelVerdict({ ranges: ['bytes=0-', 'bytes=9-'], mostOpen: 2 }, true).state).toBe('not-measured')
    expect(parallelVerdict({ ranges: [], mostOpen: 0 }, false)).toMatchObject({ ok: false, state: 'unreadable' })
  })
})

describe('the place of the suite in the table', () => {
  it('is loaded from its own file, outside the chain, with the reason and the way to run it', () => {
    const entry = SUITES.find((suite) => suite.name === 'engine-facts')
    expect(entry?.chain).toBe(false)
    expect(entry?.driver).toBeUndefined()
    expect(entry?.what).toMatch(/media keys.*WebGPU.*device mode.*PDF form.*Encrypted Client Hello.*parallel downloads/)
    expect(entry?.order).toMatch(/LUCIUM_SMOKE_ONLY=engine-facts/)
    expect(readFileSync(join(__dirname, 'smoke-suites.ts'), 'utf8')).toContain(`run: async (context) => (await import('./smoke-engine-facts')).runEngineFactsSmoke(context)`)
    expect(CHAIN.map((suite) => suite.name)).not.toContain('engine-facts')
  })

  it('announces as many facts as it measures, in the suite, its file and the document, the PDF annotations among them', () => {
    const read = (path: string) => readFileSync(join(__dirname, path), 'utf8')
    const what = SUITES.find((suite) => suite.name === 'engine-facts')?.what
    const doc = read('../../docs/limites-web.md')
    expect(read('smoke-engine-facts.ts').match(/await measure\('/g)).toHaveLength(8)
    expect(read('smoke-engine-facts.ts')).toContain('measure eight things')
    expect(what).toContain('Measures eight things')
    expect(what).toContain('PDF annotations')
    expect(what).toContain('capability APIs')
    expect(doc).toContain('Ce que le moteur fait déjà : huit questions')
    expect(doc).toContain('Huit lignes de la liste')
  })
})

describe('96 · the capability APIs', () => {
  const all = Object.fromEntries(CAPABILITY_APIS.map((name) => [name, true]))

  it('names what a page does not see, and refuses an answer with a hole', () => {
    expect(capabilityVerdict(all)).toMatchObject({ ok: true, state: 'all-present' })
    expect(capabilityVerdict({ ...all, contactPicker: false }).state).toBe('absent: contactPicker')
    expect(capabilityVerdict({ gamepad: true }).ok).toBe(false)
    for (const name of CAPABILITY_APIS) expect(capabilityScript()).toContain(`${name}:`)
  })
})
