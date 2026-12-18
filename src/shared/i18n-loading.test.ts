// A process holds the catalogue of the language it shows: loaded on demand by the renderer, read at once by the main process (i18n.ts). Each test
// starts with an empty registry, as a process does; the registry the setup filled is put back afterwards.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CATALOGUES, createTranslator, getLanguage, loadLanguage, registerCatalogue, setCatalogueLoader, setCatalogueReader, setKeyPlatform, setLanguage, t, tp, type Catalogue, type Language } from './i18n'

const registry = CATALOGUES as Record<string, Catalogue>
const all = { ...registry } as Record<Language, Catalogue>
const empty = (): void => Object.keys(registry).forEach((key) => delete registry[key])

/** French, then only what a test loads: the others are forgotten. */
beforeEach(() => {
  setLanguage('fr')
  empty()
  registerCatalogue('fr', all.fr)
})
afterEach(() => {
  setCatalogueLoader(null)
  setCatalogueReader(null)
  setKeyPlatform(undefined)
  Object.assign(registry, all)
  setLanguage('fr')
  vi.restoreAllMocks()
})

/** A text, and the two forms of a count, in the language of the process. */
const said = (): string[] => [t('menu.annuler'), tp('taskmanager.tabs', 1), tp('taskmanager.tabs', 2)]
const expected = {
  fr: ['Annuler', '1 onglet', '2 onglets'],
  en: ['Undo', '1 tab', '2 tabs'],
  es: ['Deshacer', '1 pestaña', '2 pestañas']
}

describe.each([
  ['loaded on demand, as the renderer does', async (language: Language) => {
    setCatalogueLoader(async (wanted) => all[wanted])
    await loadLanguage(language)
    setLanguage(language)
  }],
  ['read at once, as the main process does', async (language: Language) => {
    setCatalogueReader((wanted) => all[wanted])
    setLanguage(language)
  }]
])('a change of language, its catalogue %s', (_name, change) => {
  it('reads each language in turn, plurals included, with no bare key', async () => {
    empty()
    for (const language of ['fr', 'en', 'es', 'fr'] as const) {
      await change(language)
      expect(getLanguage()).toBe(language)
      // The catalogue is really there, not a translator kept from an earlier test.
      expect(registry[language]).toBe(all[language])
      expect(said()).toEqual(expected[language])
    }
  })
})

describe('a catalogue that is not there', () => {
  it('is refused by setLanguage, which keeps the language and says so', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    setLanguage('en')
    expect(getLanguage()).toBe('fr')
    expect(t('menu.annuler')).toBe('Annuler')
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('"en" catalogue is not loaded'))
  })

  it.each([
    ['loaded', () => setCatalogueLoader(() => Promise.reject(new Error('no such piece')))],
    ['read', () => setCatalogueReader(() => { throw new Error('no such piece') })]
  ])('that cannot be %s is written to the log with its language, and the language stays', async (_how, fail) => {
    fail()
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await expect(loadLanguage('es')).resolves.toBe(false)
    setLanguage('es')
    expect(getLanguage()).toBe('fr')
    expect(t('menu.annuler')).toBe('Annuler')
    expect(logged.mock.calls.some(([message, error]) => String(message).includes('"es"') && error instanceof Error)).toBe(true)
  })
})

describe('away from macOS, with the French catalogue not loaded', () => {
  it.each(['en', 'es'] as const)('reads the `.hors-mac` sentence and the words of the keys in "%s" alone', (language) => {
    const key = Object.keys(all[language]).find((name) => name.endsWith('.hors-mac') && all[language][name] !== all[language][name.slice(0, -'.hors-mac'.length)] && !/[{⌘⌥⇧⌃]/.test(all[language][name]!))!
    setKeyPlatform('linux')
    // A translator over that catalogue alone, as in a process that shows this language.
    const translate = createTranslator(language, { [language]: all[language] })
    expect(translate(key.slice(0, -'.hors-mac'.length) as never)).toBe(all[language][key])
  })
})
