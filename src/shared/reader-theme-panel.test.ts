// @vitest-environment happy-dom
// « Thème » in the reader's bar: the real script of the page, run in a document. What the popover and the sheet show, what the article
// gets while a theme is being made, and what the shell is told.

import { beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from './i18n'
import { DEFAULT_READER_PREFS, readerMessage, readerPillMarkup, readerPillScript, type ReaderPrefs } from './reader-pill'
import { readerColourTools, type ReaderTheme } from './reader-theme'

const NONCE = 'AbCdEfGhIjKlMnOpQrStUv=='
const atelier: ReaderTheme = { id: 'a1', name: 'Atelier', bg: '#EAF2E6', fg: '#20301C', link: '#2E5E1F', font: 'mono', size: 17, lineHeight: 1.6, width: 'wide' }
const root = document.documentElement

let sent: string[] = []
/** The documents of the tests before keep their listeners: each run's are removed here. */
const listeners: [string, EventListenerOrEventListenerObject][] = []
const listen = document.addEventListener.bind(document)

function open(themes: ReaderTheme[] = [], prefs: ReaderPrefs = DEFAULT_READER_PREFS, editable = true): void {
  for (const [type, fn] of listeners.splice(0)) document.removeEventListener(type, fn)
  document.addEventListener = ((type: string, fn: EventListenerOrEventListenerObject, options?: boolean) => {
    listeners.push([type, fn])
    listen(type, fn, options)
  }) as typeof document.addEventListener
  root.removeAttribute('style')
  document.body.innerHTML = readerPillMarkup(prefs)
  sent = []
  Object.defineProperty(document, 'title', { configurable: true, get: () => sent.at(-1) ?? '', set: (value: string) => void sent.push(value) })
  new Function(readerPillScript(NONCE, prefs, '{percent} %', { themes, editable }))()
}

const q = <T extends HTMLElement = HTMLButtonElement>(selector: string): T => document.querySelector(selector) as T
const press = (selector: string): void => q(selector).click()
const type = (selector: string, value: string): void => {
  const input = q<HTMLInputElement>(selector)
  input.value = value
  input.dispatchEvent(new Event('input'))
}
const last = (kind: 'theme' | 'prefs' | 'panel') => sent.map((title) => readerMessage(title, NONCE)).filter((message) => message?.kind === kind).at(-1)

beforeEach(() => setLanguage('fr'))

describe('the popover of the themes', () => {
  it('shows the five of Lucium then the person’s, and tells the shell a popover is open', () => {
    open([atelier])
    press('[data-k="themes"]')
    expect([...document.querySelectorAll('.rth-label')].map((node) => node.textContent)).toEqual(['Clair', 'Sépia', 'Gris', 'Sombre', 'Nuit', 'Atelier'])
    expect(last('panel')).toEqual({ kind: 'panel', open: true })
  })

  it('chooses a theme of the person with its colours and typography; a theme of Lucium gives the reader’s own back', () => {
    open([atelier])
    press('[data-k="themes"]')
    press('[data-ref="u:a1"]')
    expect(root.style.getPropertyValue('--bg')).toBe('#EAF2E6')
    expect(root.style.getPropertyValue('--tsize')).toBe('17px')
    expect(last('prefs')).toMatchObject({ prefs: { theme: 'u:a1', font: 'mono', width: 'wide' } })
    press('[data-ref="sepia"]')
    expect(root.style.getPropertyValue('--bg')).toBe('')
    expect(last('prefs')).toMatchObject({ prefs: { theme: 'sepia', font: 'serif', width: 'normal' } })
    // Pressed again, the system's own.
    press('[data-ref="sepia"]')
    expect(last('prefs')).toMatchObject({ prefs: { theme: 'auto' } })
  })

  it('closes on Escape and says so', () => {
    open()
    press('[data-k="themes"]')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(q('.rth-pop')).toBeNull()
    expect(last('panel')).toEqual({ kind: 'panel', open: false })
  })

  it('offers nothing to make or change where nothing is kept', () => {
    open([atelier], DEFAULT_READER_PREFS, false)
    press('[data-k="themes"]')
    expect(q('.rth-new')).toBeNull()
    q('[data-ref="u:a1"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
    expect(q('.rth-menu')).toBeNull()
  })

  it('offers no thirteenth theme', () => {
    open(Array.from({ length: 12 }, (_, i) => ({ ...atelier, id: `t${i}` })))
    press('[data-k="themes"]')
    expect(q<HTMLButtonElement>('.rth-new').disabled).toBe(true)
    expect(q('.rth-note').textContent).toContain('12 thèmes au plus')
  })

  it('never reads a name as markup', () => {
    open([{ ...atelier, name: '</script><img src=x>' }])
    press('[data-k="themes"]')
    expect(q('.rth-tiles img')).toBeNull()
    expect(readerPillScript(NONCE, DEFAULT_READER_PREFS, '', { themes: [{ ...atelier, name: '</script>' }], editable: true })).not.toContain('</script>')
  })
})

describe('the sheet of a new theme', () => {
  const create = (): void => {
    open()
    press('[data-k="themes"]')
    press('.rth-new')
  }

  it('previews in the article, then saves and chooses the theme', () => {
    create()
    type('.rth-name', 'Atelier')
    type('[data-hex="bg"]', '#eaf2e6')
    type('[data-hex="fg"]', '#20301C')
    type('[data-range="size"]', '17')
    expect(root.style.getPropertyValue('--bg')).toBe('#EAF2E6')
    expect(root.dataset['theme']).toMatch(/^u:/)
    press('.rth-primary')
    expect(last('theme')).toMatchObject({ open: false, change: { kind: 'save', use: true, theme: { name: 'Atelier', bg: '#EAF2E6', fg: '#20301C', size: 17, lineHeight: 1.6 } } })
    expect(root.style.getPropertyValue('--bg')).toBe('#EAF2E6')
  })

  it('refuses a pale text with a message, shows the passing colour and takes it', () => {
    create()
    type('[data-hex="bg"]', '#EAF2E6')
    type('[data-hex="fg"]', '#8FA88A')
    const save = q<HTMLButtonElement>('.rth-primary')
    expect(save.disabled).toBe(true)
    expect(q('.rth-read').textContent).toMatch(/^Texte 2,\d:1 · trop pâle$/)
    expect(q('.rth-need').textContent).toBe('Il faut 4,5:1 au moins pour lire longtemps.')
    const proposed = readerColourTools().passing('#8FA88A', '#EAF2E6', 4.5)
    expect(root.style.getPropertyValue('--fg')).toBe(proposed)
    save.click()
    expect(last('theme')).toBeUndefined()
    press('.rth-suggest')
    expect(q<HTMLInputElement>('[data-hex="fg"]').value).toBe(proposed)
    expect(save.disabled).toBe(false)
  })

  it('refuses pale links too', () => {
    create()
    type('[data-hex="link"]', '#E0E0E0')
    expect(q<HTMLButtonElement>('.rth-primary').disabled).toBe(true)
    expect(q('.rth-need').textContent).toBe('Les liens soulignés demandent 3:1 au moins.')
  })

  it('leaves the reader as it was when cancelled', () => {
    create()
    type('[data-hex="bg"]', '#000000')
    press('.rth-cancel')
    expect(root.style.getPropertyValue('--bg')).toBe('')
    expect(root.dataset['theme']).toBe('auto')
    expect(last('theme')).toBeUndefined()
    expect(last('panel')).toEqual({ kind: 'panel', open: false })
  })

  it('edits a copy of a theme of Lucium, never the theme itself', () => {
    open([], { ...DEFAULT_READER_PREFS, theme: 'sepia' })
    press('[data-k="themes"]')
    press('.rth-edit')
    expect(q<HTMLInputElement>('.rth-name').value).toBe('Sépia (copie)')
    expect(q<HTMLInputElement>('[data-hex="bg"]').value).toBe('#F6EEDC')
  })
})

describe('the menu of a theme of the person', () => {
  const menu = (item: string): void => {
    open([atelier], { ...DEFAULT_READER_PREFS, theme: 'u:a1' })
    press('[data-k="themes"]')
    q('[data-ref="u:a1"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
    const found = [...document.querySelectorAll<HTMLButtonElement>('.rth-item')].find((node) => node.textContent === item)!
    found.click()
  }

  it('deletes it, and the reader follows the system again', () => {
    menu('Supprimer')
    expect(last('theme')).toMatchObject({ change: { kind: 'delete', id: 'a1' }, open: true })
    expect(root.dataset['theme']).toBe('auto')
    expect(root.style.getPropertyValue('--bg')).toBe('')
  })

  it('duplicates it without choosing the copy', () => {
    menu('Dupliquer')
    expect(last('theme')).toMatchObject({ change: { kind: 'save', use: false, theme: { name: 'Atelier (copie)' } } })
    expect(root.dataset['theme']).toBe('u:a1')
  })

  it('renames it under the same id', () => {
    menu('Renommer')
    type('.rth-name', 'Établi')
    press('.rth-primary')
    expect(last('theme')).toMatchObject({ change: { kind: 'save', theme: { id: 'a1', name: 'Établi' } } })
  })
})
