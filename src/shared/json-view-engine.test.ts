// @vitest-environment happy-dom
// The JSON viewer (json-view-engine.ts) run as a page runs it, over the documents Chromium makes for a text (read in a real Electron by smoke-json-view.ts),
// with the real words of the French catalogue. The rows that exist are the ones on screen, so what is asked of the tree is read from the DOM.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fr } from './i18n-fr'
import { createJsonScanner } from './json-scan'
import { JSON_VIEW_LIMITS, jsonDocumentParts, jsonViewEngine, type JsonViewConfig, type JsonViewHandle } from './json-view-engine'
import { JSON_VIEW_PROBE, jsonViewScript, readJsonViewState } from './json-view-script'

const messages = Object.fromEntries(Object.entries(fr).filter(([key]) => key.startsWith('json-view.')).map(([key, text]) => [key.slice('json-view.'.length), text]))
const config = (over: Partial<JsonViewConfig> = {}): JsonViewConfig => ({ messages, lang: 'fr', kind: 'json', ...JSON_VIEW_LIMITS, openLevels: 2, name: 'boutique.json', sliceMs: 8, rowHeight: 28, ...over })

const typed = (contentType: string): void => void Object.defineProperty(document, 'contentType', { value: contentType, configurable: true })

/** The document of a `text/plain` answer, as Chromium makes it. */
function textDocument(text: string): HTMLPreElement {
  typed('text/plain')
  document.body.replaceChildren()
  document.body.className = ''
  const pre = document.createElement('pre')
  pre.style.cssText = 'word-wrap: break-word; white-space: pre-wrap;'
  pre.textContent = text
  document.body.appendChild(pre)
  return pre
}

/** The document of an `application/json` answer in Chromium 156: the text, then the container of the « Pretty-print » box. */
function jsonDocument(text: string): { pre: HTMLPreElement; box: HTMLDivElement } {
  const pre = textDocument(text)
  pre.removeAttribute('style')
  typed('application/json')
  const box = document.createElement('div')
  box.className = 'json-formatter-container'
  document.body.appendChild(box)
  return { pre, box }
}

let handle: JsonViewHandle | undefined
async function show(text: string, over: Partial<JsonViewConfig> = {}, scanner: typeof createJsonScanner = createJsonScanner): Promise<JsonViewHandle> {
  textDocument(text)
  handle = await jsonViewEngine(scanner, document, config(over), jsonDocumentParts)
  return handle
}

const rows = (): string[] => [...document.querySelectorAll('.r')].map((row) => row.textContent ?? '')
const row = (index: number): HTMLElement => document.querySelector<HTMLElement>(`[data-row="${index}"]`)!
const click = (element: Element | null): void => void (element as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }))
const button = (label: string): HTMLButtonElement => [...document.querySelectorAll<HTMLButtonElement>('.jv button')].find((node) => node.getAttribute('aria-label') === label || node.textContent === label)!
const key = (name: string): void => void document.querySelector('.jv-tree')!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
/** A source file of this folder, read as the code it holds (the lines that are only comments left out). */
const sourceOf = async (file: string): Promise<string> =>
  (await readFile(join(dirname(fileURLToPath(import.meta.url)), file), 'utf8')).split('\n').filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join('\n')
const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await Promise.resolve()
}
const text = (selector: string): string => document.querySelector(selector)?.textContent ?? ''

const SHOP = '{"nom":"Atelier du Nord","ouvert":true,"note":4.5,"adresse":null,"reference":12345678901234567890,"commandes":[{"statut":"payée","lignes":[1,2]},{"statut":"à payer","lignes":[]}],"clé avec espace":{"a b":1}}'

beforeEach(() => {
  vi.useRealTimers()
})
afterEach(() => {
  handle?.stop()
  handle = undefined
  vi.restoreAllMocks()
})

describe('the tree', () => {
  it('opens two levels, folds what is deeper under a summary, and shows a number of 20 digits as it was written', async () => {
    const view = await show(SHOP)
    expect(view.state).toEqual({ ok: true, values: 17 })
    expect(rows()).toEqual([
      '{7 clés',
      '"nom": "Atelier du Nord",',
      '"ouvert": true,',
      '"note": 4.5,',
      '"adresse": null,',
      '"reference": 12345678901234567890,',
      '"commandes": [2 éléments',
      '{ … },2 clés',
      '{ … }2 clés',
      '],',
      '"clé avec espace": {1 clé',
      '"a b": 1',
      '}',
      '}'
    ])
    // The shell of the page: the text of Chromium is hidden (not removed), the viewer is in the page.
    expect((document.querySelector('pre') as HTMLElement).style.display).toBe('none')
    expect(document.body.classList.contains('jv-page')).toBe(true)
  })

  it('tells each kind of value by a class, and an empty container is written on one row', async () => {
    await show('{"s":"x","n":-1.5e3,"t":true,"f":false,"z":null,"o":{},"a":[]}')
    const classes = [...document.querySelectorAll('.r')].map((r) => [...r.querySelectorAll('span')].map((s) => s.className).filter((c) => /^(s|n|b|z|k)$/.test(c)).join(' '))
    expect(classes.slice(1, 8)).toEqual(['k s', 'k n', 'k b', 'k b', 'k z', 'k', 'k'])
    expect(rows()).toContain('"o": {},')
    expect(rows()).toContain('"a": []')
  })

  it('gives each row the tree roles a screen reader needs: its level, its place among its brothers, and whether it is open', async () => {
    await show(SHOP)
    expect(document.querySelector('.jv-tree')!.getAttribute('role')).toBe('tree')
    expect(document.querySelector('.jv-tree')!.getAttribute('aria-label')).toBe('boutique.json')
    expect(row(0).getAttribute('aria-level')).toBe('1')
    expect(row(0).getAttribute('aria-expanded')).toBe('true')
    expect(row(1).getAttribute('aria-level')).toBe('2')
    expect(row(1).getAttribute('aria-setsize')).toBe('7')
    expect(row(1).getAttribute('aria-posinset')).toBe('1')
    expect(row(7).getAttribute('aria-expanded')).toBe('false')
  })

  it('opens and closes a container by its arrow, and by the keyboard', async () => {
    await show(SHOP)
    click(row(7).querySelector('.tg'))
    expect(rows().slice(6, 11)).toEqual(['"commandes": [2 éléments', '{3 clés'.replace('3', '2'), '"statut": "payée",', '"lignes": [ … ]2 éléments', '},'])
    click(row(7).querySelector('.tg'))
    expect(rows()[7]).toBe('{ … },2 clés')
    // Right opens, Down moves, Left closes (or goes to the container).
    click(row(7))
    key('ArrowRight')
    expect(rows()[8]).toBe('"statut": "payée",')
    key('ArrowDown')
    expect(document.querySelector('.jv-tree')!.getAttribute('aria-activedescendant')).toBe('jv-r-8')
    key('ArrowLeft')
    expect(document.querySelector('.jv-tree')!.getAttribute('aria-activedescendant')).toBe('jv-r-7')
    key('ArrowLeft')
    expect(rows()[7]).toBe('{ … },2 clés')
    key('End')
    expect(document.querySelector('.jv-tree')!.getAttribute('aria-activedescendant')).toMatch(/^jv-r-1\d$/)
    key('Home')
    expect(document.querySelector('.jv-tree')!.getAttribute('aria-activedescendant')).toBe('jv-r-0')
  })

  it('folds everything but the root with « Tout replier », and opens everything with « Tout déplier »', async () => {
    await show(SHOP)
    click(button('Tout replier'))
    expect(rows()).toEqual(['{7 clés', '"nom": "Atelier du Nord",'.replace(/.*/, '"nom": "Atelier du Nord",'), '"ouvert": true,', '"note": 4.5,', '"adresse": null,', '"reference": 12345678901234567890,', '"commandes": [ … ],2 éléments', '"clé avec espace": { … }1 clé', '}'])
    click(button('Tout déplier'))
    expect(rows().some((r) => r.startsWith('"lignes": ['))).toBe(true)
    expect(rows()).toContain('"a b": 1')
    expect(rows().filter((r) => r.includes('…'))).toEqual([])
  })

  it('draws only the rows that are on screen: ten thousand rows are an array of numbers and a few dozen elements', async () => {
    const view = await show(`[${Array.from({ length: 10_000 }, (_, i) => i).join(',')}]`)
    expect(view.state).toEqual({ ok: true, values: 10_001 })
    const drawn = document.querySelectorAll('.r').length
    expect(drawn).toBeGreaterThan(10)
    expect(drawn).toBeLessThan(80)
    // The tree is as high as all its rows, so that the scroll bar says how long it is.
    expect((document.querySelector('.jv-tree') as HTMLElement).style.height).toBe(`${10_002 * 28}px`)
    expect(row(0).getAttribute('aria-setsize')).toBeNull()
    expect(row(5).getAttribute('aria-setsize')).toBe('10000')
    expect(row(5).getAttribute('aria-posinset')).toBe('5')
  })

  it('shows what it is reading only once it is done: the page keeps its text while a big one is read in slices', async () => {
    textDocument(`[${'1,'.repeat(20_000)}1]`)
    const pending = jsonViewEngine(createJsonScanner, document, config({ sliceMs: 0 }), jsonDocumentParts)
    expect(document.querySelector('.jv')).toBeNull()
    expect((document.querySelector('pre') as HTMLElement).style.display).not.toBe('none')
    handle = await pending
    expect(handle.state).toEqual({ ok: true, values: 20_002 })
    expect(document.querySelector('.jv')).not.toBeNull()
  })
})

describe('what the JSON can say', () => {
  it('is only ever text: a key or a value that looks like HTML is shown as written, and builds nothing', async () => {
    await show('{"<img src=x onerror=alert(1)>":"<script>alert(2)</script>","__proto__":{"polluted":true},"<b>":"&amp;"}')
    expect(document.querySelectorAll('.jv img, .jv script, .jv b').length).toBe(0)
    expect(rows()[1]).toBe('"<img src=x onerror=alert(1)>": "<script>alert(2)</script>",')
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined()
    expect(rows()).toContain('"<b>": "&amp;"')
  })

  it('cuts a long value on screen and copies it whole', async () => {
    const long = 'x'.repeat(5000)
    await show(`{"long":"${long}"}`)
    const shown = rows()[1]!
    expect(shown.length).toBeLessThan(400)
    expect(shown).toContain('…')
    const write = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    click(row(1).querySelector('[data-copy="value"]'))
    expect(write).toHaveBeenCalledWith(long)
  })

  it('makes no link of an address: it stays text', async () => {
    await show('{"home":"https://example.org/a"}')
    expect(document.querySelectorAll('.jv a').length).toBe(0)
  })
})

describe('the copies', () => {
  const write = vi.fn()
  beforeEach(() => {
    write.mockReset().mockResolvedValue(undefined)
    Object.defineProperty(window.navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
  })

  it('copies the path of a value in the form $.a[0], with a key that is not a name written between brackets', async () => {
    await show(SHOP)
    click(button('Tout déplier'))
    const copyPath = async (label: string): Promise<string> => {
      write.mockClear()
      const index = rows().findIndex((r) => r.startsWith(label))
      click(row(index).querySelector('[data-copy="path"]'))
      return write.mock.calls[0]![0] as string
    }
    expect(await copyPath('"nom"')).toBe('$.nom')
    expect(await copyPath('"statut": "à payer"')).toBe('$.commandes[1].statut')
    expect(await copyPath('"a b"')).toBe('$["clé avec espace"]["a b"]')
    click(row(0).querySelector('[data-copy="path"]'))
    expect(write).toHaveBeenLastCalledWith('$')
    // The path is in the foot too, and says what the row is.
    click(row(rows().findIndex((r) => r.startsWith('"note"'))))
    expect(text('.jv-fp')).toBe('Chemin $.note · nombre')
  })

  it('copies a value as it is: a string without its quotes and with its escapes read, a number as written, a container as its text', async () => {
    await show('{"s":"a\\nb \\u00e9","n":12345678901234567890,"o":{"k":[1, 2]}}')
    const copyValue = (index: number): unknown => {
      write.mockClear()
      click(row(index).querySelector('[data-copy="value"]'))
      return write.mock.calls[0]![0]
    }
    expect(copyValue(1)).toBe('a\nb é')
    expect(copyValue(2)).toBe('12345678901234567890')
    expect(copyValue(3)).toBe('{"k":[1, 2]}')
    await flush()
    expect(text('.jv-ok')).toBe('Valeur copiée')
  })

  it('copies the value with the c key and the path with the p key, for the row that has the focus', async () => {
    await show(SHOP)
    click(row(1))
    key('c')
    expect(write).toHaveBeenLastCalledWith('Atelier du Nord')
    key('p')
    expect(write).toHaveBeenLastCalledWith('$.nom')
  })

  it('copies the whole text as it was received', async () => {
    await show(' {"a" : 1}\n')
    click(button('Copier tout'))
    expect(write).toHaveBeenCalledWith(' {"a" : 1}\n')
  })

  it('saves the whole text as it was received, under the name of the document (board B12)', async () => {
    const blobs: Blob[] = []
    vi.spyOn(window.URL, 'createObjectURL').mockImplementation((blob) => {
      blobs.push(blob as Blob)
      return 'blob:saved'
    })
    const saved: Array<[string, string]> = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push([this.getAttribute('href')!, this.download])
    })
    await show(' {"a" : 1}\n', { name: 'canal' })
    click(button(config().messages['save'] ?? 'save'))
    expect(saved).toEqual([['blob:saved', 'canal.json']])
    expect(await blobs[0]!.text()).toBe(' {"a" : 1}\n')
  })

  it('falls back to the copy command of the page when the clipboard is not there, and says when nothing worked', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true })
    const exec = vi.fn().mockReturnValue(true)
    ;(document as unknown as { execCommand: unknown }).execCommand = exec
    await show('{"a":1}')
    click(row(1).querySelector('[data-copy="value"]'))
    expect(exec).toHaveBeenCalledWith('copy')
    expect(text('.jv-ok')).toBe('Valeur copiée')
    exec.mockReturnValue(false)
    click(row(1).querySelector('[data-copy="value"]'))
    expect(text('.jv-ok')).toBe('La copie a échoué. Sélectionnez le texte et copiez-le à la main.')
  })
})

describe('the search', () => {
  it('looks in keys and in values, opens what holds a result, and counts them', async () => {
    vi.useFakeTimers()
    await show(SHOP)
    const input = document.querySelector<HTMLInputElement>('.jv-find input')!
    input.value = 'payée'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    vi.advanceTimersByTime(200)
    expect(text('.jv-count')).toBe('1 / 1')
    // « payée » is inside a container that was folded: it is open now, and the result has its mark.
    expect(rows()).toContain('"statut": "payée",')
    expect(document.querySelectorAll('mark').length).toBe(1)
    expect(document.querySelector('mark')!.className).toBe('cur')
    input.value = 'a'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    vi.advanceTimersByTime(200)
    // Keys and values both count, a container's own text does not, and the same value is one result.
    expect(text('.jv-count')).toMatch(/^1 \/ \d+$/)
    expect(Number(text('.jv-count').split('/')[1])).toBeGreaterThan(3)
  })

  it('goes from one result to the next, round the end, by the buttons and by Enter', async () => {
    vi.useFakeTimers()
    await show('{"a1":"x","b":"a2","c":["a3"]}')
    const input = document.querySelector<HTMLInputElement>('.jv-find input')!
    input.value = 'a'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    vi.advanceTimersByTime(200)
    expect(text('.jv-count')).toBe('1 / 3')
    click(button('Résultat suivant'))
    expect(text('.jv-count')).toBe('2 / 3')
    click(button('Résultat précédent'))
    click(button('Résultat précédent'))
    expect(text('.jv-count')).toBe('3 / 3')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    expect(text('.jv-count')).toBe('1 / 3')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }))
    expect(text('.jv-count')).toBe('3 / 3')
  })

  it('says so when nothing is found, in words and not by a colour, and leaves the tree as it was', async () => {
    vi.useFakeTimers()
    await show(SHOP)
    const before = rows()
    const input = document.querySelector<HTMLInputElement>('.jv-find input')!
    input.value = 'zzz'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    vi.advanceTimersByTime(200)
    expect(text('.jv-count')).toBe('0 / 0')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(text('.jv-nores')).toBe('Aucun résultat pour « zzz ». Le texte cherché n’est ni dans une clé ni dans une valeur.')
    expect((document.querySelector('.jv-nores') as HTMLElement).hidden).toBe(false)
    expect(rows()).toEqual(before)
    input.value = ''
    input.dispatchEvent(new Event('input', { bubbles: true }))
    vi.advanceTimersByTime(200)
    expect((document.querySelector('.jv-nores') as HTMLElement).hidden).toBe(true)
    expect(input.hasAttribute('aria-invalid')).toBe(false)
  })

  it('stops at five thousand results, and says it', async () => {
    vi.useFakeTimers()
    await show(`[${'"a",'.repeat(6000)}"a"]`)
    const input = document.querySelector<HTMLInputElement>('.jv-find input')!
    input.value = 'a'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    vi.advanceTimersByTime(200)
    expect(text('.jv-count')).toMatch(/^1 \/ 5.000\+$/)
  })

  it('takes the slash to the field, unless the keyboard is already in a field', async () => {
    await show(SHOP)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(document.querySelector('.jv-find input'))
  })
})

describe('raw and formatted', () => {
  it('gives the text of Chromium back with « Brut », without a new reading, and the tree again with « Formaté »', async () => {
    await show(SHOP)
    click(button('Brut'))
    expect((document.querySelector('pre') as HTMLElement).style.display).toBe('')
    expect((document.querySelector('.jv-tree') as HTMLElement).hidden).toBe(true)
    expect(button('Brut').getAttribute('aria-checked')).toBe('true')
    expect(button('Formaté').getAttribute('aria-checked')).toBe('false')
    expect(button('Tout replier').getAttribute('aria-disabled')).toBe('true')
    expect(document.querySelector('.jv-find input')!.getAttribute('aria-disabled')).toBe('true')
    expect(text('.jv-fr')).toMatch(/^Texte tel que reçu · 1 ligne · /)
    // A fold button does nothing while the text is raw.
    click(button('Tout replier'))
    click(button('Formaté'))
    expect((document.querySelector('pre') as HTMLElement).style.display).toBe('none')
    expect((document.querySelector('.jv-tree') as HTMLElement).hidden).toBe(false)
    expect(rows().length).toBe(14)
  })

  it('puts the bar above the text in both modes, so « Formaté » is reached without going down a long answer', async () => {
    await show(SHOP)
    const bar = document.querySelector('.jv-bar')!
    const barIsAboveText = (): boolean => !!(bar.compareDocumentPosition(document.querySelector('body > pre')!) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(barIsAboveText()).toBe(true)
    click(button('Brut'))
    expect(barIsAboveText()).toBe(true)
    // The sheet takes the box of the viewer out of the layout then: the bar sticks over the whole text.
    expect(document.querySelector('.jv')!.classList.contains('jv-raw')).toBe(true)
    click(button('Formaté'))
    expect(document.querySelector('.jv')!.classList.contains('jv-raw')).toBe(false)
  })

  it('says the size and the number of lines in the foot', async () => {
    await show(SHOP)
    expect(text('.jv-fr')).toBe('14 lignes · 207 o')
  })
})

describe('the document Chromium makes for a JSON type', () => {
  const run = async (): Promise<unknown> => (0, eval)(jsonViewScript(config()))
  afterEach(() => {
    ;(globalThis as { __luciumJsonView?: JsonViewHandle }).__luciumJsonView?.stop()
    delete (globalThis as { __luciumJsonView?: JsonViewHandle }).__luciumJsonView
  })

  it('shows the viewer next to the box of Chromium, hides the box with the text, and gives both back with « Brut »', async () => {
    const { pre, box } = jsonDocument(SHOP)
    expect((0, eval)(JSON_VIEW_PROBE)).toBe(true)
    expect(await run()).toEqual({ ok: true, values: 17 })
    expect([pre.style.display, box.style.display]).toEqual(['none', 'none'])
    click(button('Brut'))
    expect([pre.style.display, box.style.display]).toEqual(['', ''])
    // The box ticked by the person rewrites the text: the tree stays the one of the answer.
    pre.textContent = JSON.stringify(JSON.parse(SHOP), null, 2)
    click(button('Formaté'))
    expect([pre.style.display, box.style.display]).toEqual(['none', 'none'])
    expect(rows()).toContain('"reference": 12345678901234567890,')
    ;(globalThis as { __luciumJsonView?: JsonViewHandle }).__luciumJsonView!.stop()
    expect([pre.style.display, box.style.display]).toEqual(['', ''])
  })

  it('keeps the bar under the box of Chromium in « Brut », and at the top again in « Formaté »', async () => {
    const { box } = jsonDocument(SHOP)
    box.getBoundingClientRect = () => ({ height: 34 }) as DOMRect
    await run()
    const bar = document.querySelector<HTMLElement>('.jv-bar')!
    expect([bar.style.top, bar.style.marginTop]).toEqual(['', ''])
    click(button('Brut'))
    expect([bar.style.top, bar.style.marginTop]).toEqual(['34px', '34px'])
    click(button('Formaté'))
    expect([bar.style.top, bar.style.marginTop]).toEqual(['', ''])
  })

  it('starts the band of a page left raw under the box of Chromium, which is drawn over the top of the page', async () => {
    const { box } = jsonDocument('{"a": 1,}')
    box.getBoundingClientRect = () => ({ height: 34 }) as DOMRect
    expect(await run()).toEqual({ ok: false, reason: 'syntax' })
    expect(document.querySelector<HTMLElement>('.jv-band')!.style.marginTop).toBe('34px')
    expect(box.style.display).toBe('')
  })

  it.each(['application/json', 'text/json', 'application/problem+json', 'text/plain'])('takes a document of the type %s', (type) => {
    jsonDocument(SHOP)
    typed(type)
    expect((0, eval)(JSON_VIEW_PROBE)).toBe(true)
  })

  it.each([
    ['an HTML page with one <pre> of JSON', () => (textDocument(SHOP), typed('text/html'))],
    ['an HTML page that copies the shape of Chromium', () => (jsonDocument(SHOP), typed('text/html'))],
    ['another element after the text', () => (textDocument(SHOP), document.body.appendChild(document.createElement('div')))],
    ['a third element', () => (jsonDocument(SHOP), document.body.appendChild(document.createElement('div')))],
    ['a container that holds elements of the page', () => jsonDocument(SHOP).box.appendChild(document.createElement('p'))]
  ])('leaves alone %s', async (_what, build) => {
    build()
    expect((0, eval)(JSON_VIEW_PROBE)).toBe(false)
    expect(await run()).toEqual({ ok: false, reason: 'not-a-text-document' })
    expect(document.querySelector('.jv')).toBeNull()
  })
})

describe('what is left raw', () => {
  const band = (): HTMLElement | null => document.querySelector('.jv-band')

  it('keeps the page for a text that is not JSON, and says where and why: the line, the column, the cause and the line itself', async () => {
    const view = await show('{\n  "nom": "Atelier",\n  "ouvert": true,\n  "note": 4.5,\n}')
    expect(view.state).toEqual({ ok: false, reason: 'syntax' })
    expect(document.querySelector('.jv')).toBeNull()
    expect((document.querySelector('pre') as HTMLElement).style.display).not.toBe('none')
    expect(band()!.getAttribute('role')).toBe('alert')
    expect(band()!.textContent).toContain('Ce document n’est pas du JSON valide.')
    expect(band()!.textContent).toContain('Erreur à la ligne 4, colonne 14 : virgule en trop avant « } ». La page brute est affichée telle quelle.')
    expect(document.querySelector('.jv-where')!.textContent).toBe('  "note": 4.5,\n             ^')
    // The band comes before the text, and goes with a click.
    expect(band()!.nextElementSibling!.localName).toBe('pre')
    click(band()!.querySelector('button'))
    expect(band()).toBeNull()
  })

  it('names each kind of mistake', async () => {
    const cause = async (source: string): Promise<string> => {
      handle?.stop()
      await show(source)
      return text('.jv-band')
    }
    expect(await cause('{"a":1')).toContain('le texte s’arrête trop tôt')
    expect(await cause('["abc')).toContain('chaîne de caractères non fermée')
    expect(await cause('[1 2]')).toContain('caractère inattendu « 2 »')
  })

  it('leaves a text it was only guessing at (a .json file that said plain text) exactly as it is, with no word', async () => {
    const view = await show('{"a":1,}', { kind: 'maybe' })
    expect(view.state).toEqual({ ok: false, reason: 'syntax' })
    expect(band()).toBeNull()
    expect(document.querySelector('.jv')).toBeNull()
    expect((document.querySelector('pre') as HTMLElement).style.display).not.toBe('none')
  })

  it('analyses nothing above the size limit, and says how big it is and how big it may be', async () => {
    const scanner = vi.fn(createJsonScanner)
    const view = await show(`[${'1,'.repeat(3000)}1]`, { maxLength: 2048 }, scanner as unknown as typeof createJsonScanner)
    expect(view.state).toEqual({ ok: false, reason: 'too-large' })
    expect(scanner).not.toHaveBeenCalled()
    expect(document.querySelector('.jv')).toBeNull()
    expect(band()!.getAttribute('role')).toBe('status')
    expect(text('.jv-band')).toContain('Ce fichier est trop volumineux pour la visionneuse.')
    expect(text('.jv-band')).toMatch(/5,9 Ko, le maximum est 2 Ko\. Lucium n’a rien analysé/)
    // Even a text that is only a guess gets the word: nothing was read, and a big file that stays raw should not seem broken.
    handle?.stop()
    await show(`[${'1,'.repeat(3000)}1]`, { maxLength: 2048, kind: 'maybe' })
    expect(band()).not.toBeNull()
  })

  it('keeps the page for a text nested deeper than the limit or holding more values than it', async () => {
    const deep = await show('[[[[[1]]]]]', { maxDepth: 3 })
    expect(deep.state).toEqual({ ok: false, reason: 'too-deep' })
    expect(text('.jv-band')).toContain('Il dépasse 3 niveaux.')
    expect(document.querySelector('.jv')).toBeNull()
    deep.stop()
    const many = await show('[1,2,3,4,5]', { maxValues: 4 })
    expect(many.state).toEqual({ ok: false, reason: 'too-many-values' })
    expect(text('.jv-band')).toContain('Il dépasse 4 valeurs.')
    expect(document.querySelector('.jv')).toBeNull()
  })

  it('touches nothing of a page that is not the document of a text, or a text that does not start like JSON', async () => {
    document.body.replaceChildren()
    const heading = document.createElement('h1')
    heading.textContent = 'Hello'
    const paragraph = document.createElement('p')
    paragraph.textContent = '{"a":1}'
    document.body.append(heading, paragraph)
    const html = document.documentElement.outerHTML
    const page = await jsonViewEngine(createJsonScanner, document, config(), jsonDocumentParts)
    expect(page.state).toEqual({ ok: false, reason: 'not-a-text-document' })
    expect(document.documentElement.outerHTML).toBe(html)
    const plain = await show('just some text')
    expect(plain.state).toEqual({ ok: false, reason: 'not-json' })
    expect(band()).toBeNull()
    const scalar = await show('12345')
    expect(scalar.state).toEqual({ ok: false, reason: 'not-json' })
  })

  it('takes the viewer off, and shows the text again, when it is stopped', async () => {
    const view = await show(SHOP)
    view.stop()
    expect(document.querySelector('.jv')).toBeNull()
    expect(document.body.classList.contains('jv-page')).toBe(false)
    expect((document.querySelector('pre') as HTMLElement).style.display).toBe('')
  })
})

describe('the scripts that put it in a page', () => {
  it('runs as text: the probe answers whether the page is a text that starts like JSON, and the viewer script answers with its short state', async () => {
    textDocument(' \n {"a":1}')
    expect((0, eval)(JSON_VIEW_PROBE)).toBe(true)
    textDocument('hello')
    expect((0, eval)(JSON_VIEW_PROBE)).toBe(false)
    document.body.replaceChildren(document.createElement('p'))
    expect((0, eval)(JSON_VIEW_PROBE)).toBe(false)
    textDocument(SHOP)
    const answer = await (0, eval)(jsonViewScript(config()))
    expect(answer).toEqual({ ok: true, values: 17 })
    expect(document.querySelectorAll('.jv').length).toBe(1)
    // Put in twice (the same document read again), it takes the first one off: there is one viewer, not two.
    const again = await (0, eval)(jsonViewScript(config()))
    expect(again).toEqual({ ok: true, values: 17 })
    expect(document.querySelectorAll('.jv').length).toBe(1)
    ;((globalThis as Record<string, unknown>)['__luciumJsonView'] as JsonViewHandle).stop()
    delete (globalThis as Record<string, unknown>)['__luciumJsonView']
  })

  it('is read again by the main process: only a short fixed shape is taken from the page', () => {
    expect(readJsonViewState({ ok: true, values: 5 })).toEqual({ ok: true, values: 5 })
    expect(readJsonViewState({ ok: false, reason: 'too-large' })).toEqual({ ok: false, reason: 'too-large' })
    for (const bad of [null, undefined, 'ok', 3, [], {}, { ok: true }, { ok: true, values: -1 }, { ok: true, values: 1.5 }, { ok: true, values: '5' }, { ok: false, reason: 'because' }, { ok: false }, { ok: false, reason: 5 }]) {
      expect(readJsonViewState(bad), JSON.stringify(bad)).toBeNull()
    }
  })

  it('carries the sentences and the limits as data, not as code: a word with quotes or a script tag stays a word', () => {
    const script = jsonViewScript(config({ messages: { ...messages, raw: '"; alert(1); //' } }))
    expect(() => new Function(script)).not.toThrow()
    expect(script).toContain(JSON.stringify('"; alert(1); //'))
  })
})

describe('the source of the viewer', () => {
  it('builds nothing from the text of the page but with textContent and text nodes: no innerHTML, outerHTML, insertAdjacentHTML, document.write, eval or new Function, and no import', async () => {
    for (const file of ['json-view-engine.ts', 'json-scan.ts', 'json-view-script.ts']) {
      const code = await sourceOf(file)
      expect(code, file).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new Function|\.srcdoc|createContextualFragment|DOMParser|\.innerText\s*=/)
    }
    const engine = await sourceOf('json-view-engine.ts')
    expect(engine.split('\n').filter((line) => /^\s*import\s/.test(line))).toEqual([])
    expect(engine).toMatch(/\.textContent = content/)
  })

  it('has no network and no storage: nothing in it can send the document or keep it', async () => {
    for (const file of ['json-view-engine.ts', 'json-scan.ts', 'json-view-script.ts', 'json-document.ts']) {
      const code = await sourceOf(file)
      expect(code, file).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|document\.cookie|postMessage|new Worker|navigator\.serviceWorker/)
    }
  })

  it('is self-contained: the text of its function runs where this module does not exist', async () => {
    const alone = <T>(fn: T): T => new Function(`return (${String(fn)})`)() as T
    textDocument('{"a":[1,2]}')
    const view = await alone(jsonViewEngine)(createJsonScanner, document, config(), alone(jsonDocumentParts))
    expect(view.state).toEqual({ ok: true, values: 4 })
    handle = view
  })
})
