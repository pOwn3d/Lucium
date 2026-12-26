// The pill of the reader: what the page may tell the shell, the document it is part of, and the script that runs in it (against a stand-in for the page).

import { beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from './i18n'
import { cleanArticle, readerDocument } from './reader'
import { ASSISTED_READER_PREFS, DEFAULT_READER_PREFS, READER_PILL_STYLE, READER_SIZE_MAX, READER_SIZE_MIN, parseReaderPrefs, readerMessage, readerPillScript, type ReaderPrefs } from './reader-pill'

const NONCE = 'AbCdEfGhIjKlMnOpQrStUv=='
const article = cleanArticle({ title: 'Un titre', content: '<p>Du texte.</p>', byline: null, siteName: 'Le Journal', lang: 'fr', dir: 'ltr', textLength: 1200 })!

beforeEach(() => setLanguage('fr'))

describe('what the page tells the shell', () => {
  it('takes the choices only when every one is a value the pill offers', () => {
    expect(parseReaderPrefs(DEFAULT_READER_PREFS)).toEqual(DEFAULT_READER_PREFS)
    expect(parseReaderPrefs({ ...DEFAULT_READER_PREFS, font: 'sans', size: READER_SIZE_MIN, width: 'wide', theme: 'night' })).toEqual({ ...DEFAULT_READER_PREFS, font: 'sans', size: READER_SIZE_MIN, width: 'wide', theme: 'night' })
    expect(parseReaderPrefs({ ...DEFAULT_READER_PREFS, size: READER_SIZE_MAX })).toEqual({ ...DEFAULT_READER_PREFS, size: READER_SIZE_MAX })
    // Only the choices of the pill are kept: anything else the page adds is left behind.
    expect(parseReaderPrefs({ ...DEFAULT_READER_PREFS, style: 'x' })).toEqual(DEFAULT_READER_PREFS)
    for (const bad of [null, 'x', {}, { ...DEFAULT_READER_PREFS, font: 'comic' }, { ...DEFAULT_READER_PREFS, size: READER_SIZE_MIN - 1 }, { ...DEFAULT_READER_PREFS, size: READER_SIZE_MAX + 1 }, { ...DEFAULT_READER_PREFS, size: 1.5 }, { ...DEFAULT_READER_PREFS, width: 'huge' }, { ...DEFAULT_READER_PREFS, theme: 'neon' }, { ...DEFAULT_READER_PREFS, lineHeight: 'huge' }, { ...DEFAULT_READER_PREFS, letters: 2 }, { ...DEFAULT_READER_PREFS, words: null }, { ...DEFAULT_READER_PREFS, focus: 2 }, { ...DEFAULT_READER_PREFS, focus: '3' }, { font: 'serif', size: 0, width: 'normal', theme: 'auto' }]) {
      expect(parseReaderPrefs(bad), JSON.stringify(bad)).toBeNull()
    }
  })

  it('takes the two new backgrounds, the readable font, the spacings and the focus, and nothing beyond their lists', () => {
    for (const theme of ['contrast', 'gray']) expect(parseReaderPrefs({ ...DEFAULT_READER_PREFS, theme })?.theme).toBe(theme)
    expect(parseReaderPrefs({ ...DEFAULT_READER_PREFS, font: 'readable' })?.font).toBe('readable')
    const spaced = { ...DEFAULT_READER_PREFS, lineHeight: 'wider', letters: 'wide', words: 'wider', focus: 5 }
    expect(parseReaderPrefs(spaced)).toEqual(spaced)
    for (const focus of [0, 1, 3, 5]) expect(parseReaderPrefs({ ...DEFAULT_READER_PREFS, focus })?.focus).toBe(focus)
  })

  it('hears a title that begins with the nonce of the document, and no other: the title of the article is not a message', () => {
    const prefs: ReaderPrefs = { ...DEFAULT_READER_PREFS, font: 'sans', size: 2, width: 'narrow', theme: 'sepia' }
    expect(readerMessage(`${NONCE}:quit`, NONCE)).toEqual({ kind: 'quit' })
    expect(readerMessage(`${NONCE}:${JSON.stringify(prefs)}`, NONCE)).toEqual({ kind: 'prefs', prefs })
    expect(readerMessage('quit', NONCE)).toBeNull()
    expect(readerMessage(`Autre:quit`, NONCE)).toBeNull()
    expect(readerMessage(`${NONCE}:${JSON.stringify({ ...prefs, size: 99 })}`, NONCE)).toBeNull()
    expect(readerMessage(`${NONCE}:{pas du json`, NONCE)).toBeNull()
    // Same length as the nonce and its colon, but not the nonce.
    expect(readerMessage(`${'z'.repeat(NONCE.length)}:quit`, NONCE)).toBeNull()
  })

  it('refuses a theme to keep when `use` is not a boolean', () => {
    const save = { id: 'a1', name: 'Atelier', bg: '#EAF2E6', fg: '#20301C', link: '#2E5E1F', font: 'serif', size: 17, lineHeight: 1.6, width: 'normal' }
    const title = (use: unknown): string => `${NONCE}:theme:${JSON.stringify({ save, use, open: true })}`
    // The same message with a boolean is taken: only `use` makes the other one a refusal.
    expect(readerMessage(title(true), NONCE)?.kind).toBe('theme')
    expect(readerMessage(title('yes'), NONCE)).toBeNull()
  })
})

describe('the reader with a pill', () => {
  it('has the pill, the line of progress and one script, allowed by the nonce of the document; the choices it opens with are pressed', () => {
    const html = readerDocument(article, 'https://example.org/a', undefined, { nonce: NONCE, prefs: { ...DEFAULT_READER_PREFS, font: 'sans', size: 1, width: 'wide', theme: 'sepia' } })
    expect(html).toContain('class="rbar"')
    expect(html).toContain('role="toolbar" aria-label="Réglages de lecture"')
    expect(html).toContain('data-font="sans" data-width="wide" data-theme="sepia" data-lh="normal" data-ls="normal" data-ws="normal" data-focus="0" style="--step:1"')
    expect(html).toMatch(/data-k="font" data-v="sans" aria-pressed="true"/)
    expect(html).toMatch(/data-k="themes" class="themes" aria-haspopup="dialog" aria-expanded="false"[^>]*>.*?Thème</)
    expect(html.match(/<script/g)).toHaveLength(1)
    expect(html).toContain(`script-src 'nonce-${NONCE}'`)
    // A way out is on the pill, so the page does not need the hint under the title.
    expect(html).not.toContain('Échap pour quitter')
    expect(html).toContain('title="Quitter (Échap)" aria-keyshortcuts="Escape">Quitter</button>')
    expect(html).not.toContain('<kbd>')
    // The article comes before the script, so that nothing it holds can come first.
    expect(html.indexOf('<article>')).toBeLessThan(html.indexOf('<script nonce='))
  })

  it('shares its nonce with the voice when both are on: two scripts, one policy', () => {
    const html = readerDocument(article, 'https://example.org/a', NONCE, { nonce: NONCE, prefs: DEFAULT_READER_PREFS })
    expect(html.match(/<script nonce="/g)).toHaveLength(2)
    expect(html.match(/script-src/g)).toHaveLength(1)
    expect(html).toContain('listen-play')
  })

  it('has no pill and no script for a nonce that could leave the policy', () => {
    const html = readerDocument(article, 'https://example.org/a', undefined, { nonce: "x'; script-src *", prefs: DEFAULT_READER_PREFS })
    expect(html).not.toContain('<script')
    expect(html).not.toContain('rbar')
    expect(html).toContain('Échap pour quitter')
  })
})

describe('the look of the bar (mockup T05)', () => {
  const html = readerDocument(article, 'https://example.org/a', undefined, { nonce: NONCE, prefs: DEFAULT_READER_PREFS })

  it('has a bar of four commands, three of them named in words, and two panels that open closed', () => {
    const bar = /<div class="rp" role="toolbar".*?<\/div>/.exec(html)![0]
    expect([...bar.matchAll(/data-k="([^"]+)"/g)].map((m) => m[1])).toEqual(['drawer', 'themes', 'drawer', 'quit'])
    expect(bar.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).toBe('Aa Texte Thème Focus de ligne Quitter')
    expect([...html.matchAll(/data-drawer="([a-z]+)" role="dialog" aria-label="([^"]+)" hidden/g)].map((m) => [m[1], m[2]])).toEqual([['text', 'Texte'], ['focus', 'Focus de ligne']])
    expect(READER_PILL_STYLE).toContain('min-width:min(470px,calc(100% - 24px))')
  })

  it('keeps every setting in the panels, each row under its name', () => {
    const text = /data-drawer="text".*?data-drawer="focus"/.exec(html)![0]
    for (const k of ['size', 'lineHeight', 'width', 'letters', 'words']) for (const s of [-1, 1]) expect(text).toContain(`data-k="${k}" data-s="${s}"`)
    for (const v of ['serif', 'sans', 'readable']) expect(text).toContain(`data-k="font" data-v="${v}"`)
    for (const name of ['Police', 'Taille', 'Interligne', 'Largeur', 'Lettres', 'Mots', 'Lecture assistée (espacement augmenté)']) expect(text, name).toContain(`>${name}<`)
    for (const n of [0, 1, 3, 5]) expect(html).toContain(`data-k="focus" data-v="${n}"`)
  })

  it('takes its colours from the interface and follows the appearance of Lucium, not the theme of the reading', () => {
    expect(READER_PILL_STYLE).toContain('.rp{--surface:var(--theme-surface, light-dark(#FFFFFF, #2A2A33));')
    expect(READER_PILL_STYLE).toContain('.rp{color-scheme:light dark;')
    expect(READER_PILL_STYLE).toContain('.rp button[aria-pressed=true],.rp button[aria-expanded=true]{background:var(--accent-doux);color:var(--accent)}')
    expect(READER_PILL_STYLE).toContain('.rp button:focus-visible{outline:2px solid var(--accent)')
  })
})

/** A stand-in for the page, as far as the script of the bar touches it. */
function pageFor(prefs: ReaderPrefs) {
  class FakeElement {
    attrs: Record<string, string> = {}
    hidden = false
    textContent = ''
    focused = 0
    constructor(public dataset: Record<string, string>) {}
    setAttribute(name: string, value: string) {
      this.attrs[name] = value
    }
    closest() {
      return this
    }
    focus() {
      this.focused++
    }
    contains() {
      return false
    }
  }
  const button = (k: string, data: Record<string, string> = {}) => new FakeElement({ k, ...data })
  const bar = { text: button('drawer', { v: 'text' }), themes: button('themes'), focus: button('drawer', { v: 'focus' }), quit: button('quit') }
  const inside = {
    serif: button('font', { v: 'serif' }),
    sans: button('font', { v: 'sans' }),
    smaller: button('size', { s: '-1' }),
    larger: button('size', { s: '1' }),
    tighter: button('lineHeight', { s: '-1' }),
    airier: button('lineHeight', { s: '1' }),
    narrower: button('width', { s: '-1' }),
    wider: button('width', { s: '1' }),
    assist: button('assist')
  }
  const lines = [0, 1, 3, 5].map((n) => button('focus', { v: String(n) }))
  const said = Object.fromEntries(['size', 'lineHeight', 'width', 'letters', 'words'].map((k) => [k, new FakeElement({ val: k })]))
  const listeners: Array<(event: unknown) => void> = []
  const box = (name: string, buttons: InstanceType<typeof FakeElement>[], values: InstanceType<typeof FakeElement>[]) => {
    const node = new FakeElement({ drawer: name })
    node.hidden = true
    return Object.assign(node, {
      addEventListener: (_type: string, fn: (event: unknown) => void) => void listeners.push(fn),
      querySelectorAll: (selector: string) => (selector === '[data-val]' ? values : buttons),
      querySelector: () => buttons[0]
    })
  }
  const drawers = [box('text', Object.values(inside), Object.values(said)), box('focus', lines, [])]
  const pill = {
    addEventListener: (_type: string, fn: (event: unknown) => void) => void listeners.push(fn),
    querySelectorAll: () => Object.values(bar),
    querySelector: (selector: string) => (selector.includes('data-v="text"') ? bar.text : selector.includes('data-v="focus"') ? bar.focus : bar.themes),
    contains: () => false
  }
  const root = { dataset: {} as Record<string, string>, style: { props: {} as Record<string, string>, setProperty(name: string, value: string) { this.props[name] = value }, removeProperty(name: string) { delete this.props[name] } }, scrollHeight: 1000, clientHeight: 500, scrollTop: 250 }
  const line = { style: { transform: '' } }
  const hint = { textContent: '' }
  const keys: Array<(event: unknown) => void> = []
  const document = { documentElement: root, body: {}, title: '', addEventListener: (type: string, fn: (event: unknown) => void) => void (type === 'keydown' && keys.push(fn)), querySelector: (selector: string) => (selector === '.rp' ? pill : selector === '.rbar' ? line : selector === '.rfocus' ? {} : hint), querySelectorAll: () => drawers }
  const scroll: Record<string, (event?: unknown) => void> = {}
  // 30 px a line, a window 500 px high (root.clientHeight).
  new Function('document', 'addEventListener', 'Element', 'getComputedStyle', readerPillScript(NONCE, prefs, 'Lu à {percent} %'))(document, (type: string, fn: () => void) => (scroll[type] = fn), FakeElement, () => ({ lineHeight: '30px' }))
  // One listener per box (the bar and the two panels), all the same function.
  const click = (b: InstanceType<typeof FakeElement>) => listeners[0]!({ target: b })
  const escape = () => keys.forEach((fn) => fn({ key: 'Escape', preventDefault: () => undefined }))
  return { bar: { ...bar, line }, inside, lines, said, drawers, listeners, click, escape, document, root, hint, scroll }
}

describe('the script of the pill', () => {
  it('compiles', () => {
    expect(() => new Function(readerPillScript(NONCE, DEFAULT_READER_PREFS, 'Lu à {percent} %'))).not.toThrow()
  })

  it('applies a choice at once and tells the shell the new choices', () => {
    const page = pageFor(DEFAULT_READER_PREFS)
    expect(page.listeners).toHaveLength(3)
    page.click(page.inside.sans)
    expect(page.root.dataset['font']).toBe('sans')
    expect(page.inside.sans.attrs['aria-pressed']).toBe('true')
    expect(page.inside.serif.attrs['aria-pressed']).toBe('false')
    expect(readerMessage(page.document.title, NONCE)).toEqual({ kind: 'prefs', prefs: { ...DEFAULT_READER_PREFS, font: 'sans' } })
  })

  it('steps each value, stops at the ends and writes the value beside its name', () => {
    const page = pageFor({ ...DEFAULT_READER_PREFS, size: READER_SIZE_MAX })
    expect(page.said['lineHeight']!.textContent).toBe('1,7')
    page.click(page.inside.larger)
    expect(page.root.style.props['--step']).toBe(String(READER_SIZE_MAX))
    page.click(page.inside.smaller)
    expect(page.said['size']!.textContent).toBe(`${20 + (READER_SIZE_MAX - 1) * 2}\u00a0px`)
    expect(page.said['width']!.textContent).toBe('680\u00a0px')
    page.click(page.inside.wider)
    page.click(page.inside.wider)
    expect(page.root.dataset['width']).toBe('wide')
    expect(page.said['width']!.textContent).toBe('860\u00a0px')
    for (let i = 0; i < 3; i++) page.click(page.inside.airier)
    expect(page.root.dataset['lh']).toBe('wider')
    page.click(page.inside.tighter)
    expect(page.said['lineHeight']!.textContent).toBe('1,9')
    expect(readerMessage(page.document.title, NONCE)?.kind).toBe('prefs')
  })

  it('opens one panel at a time and says so to the shell, so that Escape closes the panel before the reader', () => {
    const page = pageFor(DEFAULT_READER_PREFS)
    page.click(page.bar.text)
    expect(page.drawers.map((d) => d.hidden)).toEqual([false, true])
    expect(page.bar.text.attrs['aria-expanded']).toBe('true')
    expect(readerMessage(page.document.title, NONCE)).toEqual({ kind: 'panel', open: true })
    page.click(page.bar.focus)
    expect(page.drawers.map((d) => d.hidden)).toEqual([true, false])
    page.escape()
    expect(page.drawers.map((d) => d.hidden)).toEqual([true, true])
    expect(page.bar.focus.focused).toBe(1)
    expect(readerMessage(page.document.title, NONCE)).toEqual({ kind: 'panel', open: false })
  })

  it('asks to leave with the nonce, and follows the scroll with its line and its figure', () => {
    const page = pageFor(DEFAULT_READER_PREFS)
    page.click(page.bar.quit)
    expect(page.document.title).toBe(`${NONCE}:quit`)
    expect(page.hint.textContent).toBe('Lu à 50 %')
    expect(page.bar.line.style.transform).toBe('scaleX(0.5)')
    page.root.scrollTop = 500
    page.scroll['scroll']!()
    expect(page.hint.textContent).toBe('Lu à 100 %')
  })

  it('takes the focus of 1, 3, 5 lines or none, and lights a band of that many lines around the pointer', () => {
    const page = pageFor(DEFAULT_READER_PREFS)
    page.click(page.lines[1]!)
    expect(page.root.dataset['focus']).toBe('1')
    expect(page.bar.focus.attrs['aria-pressed']).toBe('true')
    // On one line (30 px) with the pointer at y = 200: the band is 185..215.
    page.scroll['pointermove']!({ clientY: 200 })
    expect(page.root.style.props['--fy1']).toBe('185px')
    expect(page.root.style.props['--fy2']).toBe('215px')
    // On three lines: 90 px around the pointer; at the top of the window the band stops at the edge.
    page.click(page.lines[2]!)
    page.scroll['pointermove']!({ clientY: 10 })
    expect(page.root.style.props['--fy1']).toBe('0px')
    expect(page.root.style.props['--fy2']).toBe('90px')
    page.click(page.lines[0]!)
    expect(page.bar.focus.attrs['aria-pressed']).toBe('false')
    expect(readerMessage(page.document.title, NONCE)).toEqual({ kind: 'prefs', prefs: DEFAULT_READER_PREFS })
  })

  it('sets the assisted reading in one press and gives it back in the next', () => {
    const page = pageFor(DEFAULT_READER_PREFS)
    page.click(page.inside.assist)
    expect(page.root.dataset['font']).toBe('readable')
    expect(page.root.dataset['lh']).toBe(ASSISTED_READER_PREFS.lineHeight)
    expect(page.root.dataset['ls']).toBe('wide')
    expect(page.root.dataset['ws']).toBe('wide')
    expect(page.said['letters']!.textContent).toBe('Large')
    expect(page.inside.assist.attrs['aria-pressed']).toBe('true')
    page.click(page.inside.assist)
    expect(page.root.dataset['font']).toBe('serif')
    expect(page.root.dataset['lh']).toBe('normal')
    expect(page.inside.assist.attrs['aria-pressed']).toBe('false')
  })
})

describe('the style and the markup of the new choices', () => {
  it('writes every choice on <html> and offers a button for each', () => {
    const prefs: ReaderPrefs = { font: 'readable', size: 0, width: 'normal', theme: 'contrast', lineHeight: 'wider', letters: 'wide', words: 'wider', focus: 3 }
    const html = readerDocument(article, 'https://example.org/a', undefined, { nonce: NONCE, prefs })
    expect(html).toContain('data-font="readable" data-width="normal" data-theme="contrast" data-lh="wider" data-ls="wide" data-ws="wider" data-focus="3"')
    expect(html).toMatch(/data-k="focus" data-v="3" aria-pressed="true"/)
    expect(html).toMatch(/data-k="assist" class="rpp-check" aria-pressed="false"/)
    expect(html).toContain('class="rfocus"')
  })

  it('dims no line without the focus, and does not animate it when the system asks for less motion', () => {
    expect(READER_PILL_STYLE).toContain('html[data-focus="0"] .rfocus{display:none}')
    expect(READER_PILL_STYLE).toMatch(/@media \(prefers-reduced-motion:no-preference\)\{\.rfocus i\{transition/)
    expect(READER_PILL_STYLE).not.toMatch(/animation/)
  })

  it('keeps the policy as narrow as before: one script by nonce, no font, no connection, no frame', () => {
    const prefs: ReaderPrefs = { ...DEFAULT_READER_PREFS, focus: 5, font: 'readable' }
    const html = readerDocument(article, 'https://example.org/a', undefined, { nonce: NONCE, prefs })
    const policy = /Content-Security-Policy" content="([^"]+)"/.exec(html)![1]!
    expect(policy).toBe(`default-src 'none'; img-src http: https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; script-src 'nonce-${NONCE}'`)
    expect(READER_PILL_STYLE).not.toMatch(/@font-face|@import|url\(/)
  })
})
