// The translation layer of the interface: messages are looked up by key in a catalogue, French being the language of origin.
//
//   t('menu.nouvel-onglet')                     -> 'Nouvel onglet…' (French) or 'New Tab…' (English)
//   t('toolbar.zoom-de-la-page', { mark })      -> {name} placeholders are replaced by the variables
//   tp('sidebar.tabs', count)                   -> picks 'sidebar.tabs.one' or 'sidebar.tabs.other' by the language's plural rules
//
// Rules of design:
//  - The catalogue of French (i18n-fr.ts) holds the very texts the code used to hold, typed with ordinary spaces: a French text is shown with the
//    non-breaking spaces of its typography (french-typography.ts), put in when the key is first read.
//  - Every other catalogue (i18n-en.ts) has exactly the keys of the French one (i18n.test.ts fails for one more or one less, and for a placeholder that differs).
//  - A key missing from a catalogue is read in French where French is loaded (and reported once), never shown as a bare key and never a blank.
//  - A process holds the catalogue of the language it shows, not the three: the renderer loads it on demand (renderer/catalogues.ts, awaited before
//    the first frame and before a change of language), the main process reads it when first asked (main/catalogues.ts). `t()` stays synchronous.
//  - The language is a process-wide state: one per renderer window, one for the main process. The settings decide it (`interfaceTranslated`,
//    `language`), the system's language decides "automatic". Off, the interface is French whatever the system says.
//  - Text the user or a page wrote (tab titles, names of spaces) is never looked up: only the words of the interface itself.
//  - A shortcut inside a sentence is spelled the way macOS does (« ⇧⌘T », « ⌘-clic »). A process that does not run on macOS says so (`setKeyPlatform`), and the
//    text is read with the keys of its system (« Ctrl+Maj+T », « Ctrl-clic »; key-words.ts) before the variables are put in. Not told, a text is read as typed.
//  - A sentence that names a thing of macOS (the Mac, the Dock, the Finder, System Settings…) has a second key, `key.hors-mac`, in both catalogues: a
//    process that runs on Linux or Windows reads that one in place of `key` (the code asks for `key` only). off-mac-texts.test.ts holds the list.

import type { fr } from './i18n-fr'
import { frenchSpaces, NBSP } from './french-typography'
import { hasMacKeys, macKeysFor, type KeyWords } from './key-words'
import type { PlatformId } from './platform'

export const LANGUAGES = ['fr', 'en', 'es'] as const
export type Language = (typeof LANGUAGES)[number]
export const SOURCE_LANGUAGE: Language = 'fr'

/** What the setting offers: the system's language, or one of the catalogues. */
export const LANGUAGE_SETTINGS = ['auto', ...LANGUAGES] as const
export type LanguageSetting = (typeof LANGUAGE_SETTINGS)[number]

/** The keys of the interface: those of the French catalogue (a key written in code that is not there does not compile). */
export type MessageKey = keyof typeof fr
export type Vars = Readonly<Record<string, string | number>>
/** A catalogue may be partial (a language being translated): the French one fills the gaps where it is loaded. */
export type Catalogue = Readonly<Partial<Record<string, string>>>
export type Catalogues = Readonly<Record<string, Catalogue>>

// Held on the global object so that a test which loads the modules again (`vi.resetModules`) keeps what its setup registered.
const holder = globalThis as { luciumCatalogues?: Record<string, Catalogue> }
const loaded: Record<string, Catalogue> = (holder.luciumCatalogues ??= {})

/** The catalogues this process has loaded. */
export const CATALOGUES: Catalogues = loaded

export function registerCatalogue(language: Language, catalogue: Catalogue): void {
  loaded[language] = catalogue
}

export const isCatalogueLoaded = (language: Language): boolean => loaded[language] !== undefined

type CatalogueLoader = (language: Language) => Promise<Catalogue>
type CatalogueReader = (language: Language) => Catalogue

let loader: CatalogueLoader | null = null
let reader: CatalogueReader | null = null

/** How a process that can wait gets a catalogue (the renderer). */
export function setCatalogueLoader(load: CatalogueLoader | null): void {
  loader = load
}

/** How a process that cannot wait gets a catalogue (the main process): read at the moment the language is asked for. */
export function setCatalogueReader(read: CatalogueReader | null): void {
  reader = read
}

/** How each language is named in its own words, for the choice in the settings. */
export const LANGUAGE_NAMES: Readonly<Record<Language, string>> = { fr: 'Français', en: 'English', es: 'Español' }

/** The catalogue language a system locale ("fr-CA", "es_MX", "en_US", "de-DE") falls on: French for any French, Spanish for any Spanish, English for everything else. */
export function languageOfLocale(locale: string): Language {
  const tag = String(locale).trim()
  if (/^fr(?:[-_]|$)/i.test(tag)) return 'fr'
  return /^es(?:[-_]|$)/i.test(tag) ? 'es' : 'en'
}

/** The locale that formats dates and numbers for the language of this process: French and Spanish have their own, English reads the one the caller names (en-GB, en-US). */
export const formatLocale = (english: string, language: Language = current): string => (language === 'fr' ? 'fr-FR' : language === 'es' ? 'es-ES' : english)

/** Whether the language writes a decimal comma (French, Spanish). */
export const hasDecimalComma = (language: Language = current): boolean => language === 'fr' || language === 'es'

/** A number with this many decimals and the decimal mark of the language ("1,5" in French and Spanish, "1.5" in English), with no thousands separator. */
export const formatDecimal = (value: number, digits: number, language: Language = current): string => (hasDecimalComma(language) ? value.toFixed(digits).replace('.', ',') : value.toFixed(digits))

/** The setting is a language of the list, or "auto"; anything else is "auto". */
export function cleanLanguageSetting(value: unknown): LanguageSetting {
  return (LANGUAGE_SETTINGS as readonly unknown[]).includes(value) ? (value as LanguageSetting) : 'auto'
}

/** The settings the language depends on. */
export interface LanguageSettings {
  interfaceTranslated: boolean
  language: LanguageSetting
}

/**
 * The language the interface is shown in. With the function off it is French, whatever the system's language: translating is something the
 * user asks for, and nobody who did not ask sees a change.
 */
export function resolveLanguage(settings: LanguageSettings, systemLocale: string): Language {
  if (settings.interfaceTranslated !== true) return SOURCE_LANGUAGE
  const setting = cleanLanguageSetting(settings.language)
  return setting === 'auto' ? languageOfLocale(systemLocale) : setting
}

/** `{name}` is replaced by the variable of that name; one that was not given stays as written, so that the gap is visible rather than blank. */
export function format(template: string, vars?: Vars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole))
}

/** The names of the placeholders of a message, in order of appearance, each once. */
export function placeholdersOf(template: string): string[] {
  return [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!))]
}

export type Report = (message: string) => void

export interface Translator {
  readonly language: Language
  (key: MessageKey, vars?: Vars): string
  /** A message with a count: `key.one` or `key.other`, by the plural rules of the language (`{count}` is given). */
  plural(key: PluralBase, count: number, vars?: Vars): string
}

/** The keys that have a `.one` and a `.other` form. */
type OneFormBase<K> = K extends `${infer Base}.one` ? Base : never
export type PluralBase = OneFormBase<MessageKey>

const reportToConsole: Report = (message) => console.warn(message)

/** Whether the catalogue of a language is there, read now by a process that can; a reading that fails is written to the log. */
function readNow(language: Language): boolean {
  if (isCatalogueLoaded(language)) return true
  if (!reader) return false
  try {
    registerCatalogue(language, reader(language))
    return true
  } catch (error) {
    console.error(`[i18n] the "${language}" catalogue could not be read:`, error)
    return false
  }
}

/** Loads the catalogue of a language, to be awaited before `setLanguage`. False when it cannot be: the log says which, and the language stays. */
export async function loadLanguage(language: Language): Promise<boolean> {
  if (readNow(language)) return true
  if (!loader) {
    console.error(`[i18n] the "${language}" catalogue cannot be loaded: this process was not told how`)
    return false
  }
  try {
    registerCatalogue(language, await loader(language))
    return true
  } catch (error) {
    console.error(`[i18n] the "${language}" catalogue could not be loaded, the language stays ${current}:`, error)
    return false
  }
}

// ---------- the system the sentences are read on ----------

/** The ending of the key that holds the sentence read away from macOS. */
export const OFF_MAC_SUFFIX = '.hors-mac'

/** The system this process runs on, for the keys written inside a sentence; undefined until a process says it, and then the text is read as typed. */
let keyPlatform: PlatformId | undefined

/**
 * Says which system the keys named in the sentences are those of (the renderer reads it in the snapshot, the main process in `process.platform`). The
 * catalogues spell the keys of macOS; elsewhere they are read as Ctrl, Alt and the words of the system. Undefined: no reading, the text as it is typed.
 */
export function setKeyPlatform(platform: PlatformId | undefined): void {
  keyPlatform = platform
}

export function getKeyPlatform(): PlatformId | undefined {
  return keyPlatform
}

/** The words of the keys in a language: the `platform.*` texts of its catalogue, French where it has none. */
function keyWordsOf(own: Catalogue | undefined, source: Catalogue | undefined): KeyWords {
  const word = (key: string): string => own?.[key] ?? source?.[key] ?? key
  return { shift: word('platform.maj'), enter: word('platform.entree'), backspace: word('platform.retour-arriere'), delete: word('platform.suppr'), space: word('platform.espace') }
}

/** A text with its keys read for the system of this process; the same text when no system was told, or when it is macOS. */
function withKeys(text: string, words: KeyWords): string {
  return keyPlatform === undefined || keyPlatform === 'darwin' || !hasMacKeys(text) ? text : macKeysFor(text, keyPlatform, words)
}

/**
 * A translator for a language over some catalogues (the real ones, or ones a test hands in). A key the language does not have is read in French
 * and reported once per key and translator; a key nobody has is shown as itself, which can only be a bug the report names.
 */
export function createTranslator(language: Language, catalogues: Catalogues = CATALOGUES, report: Report = reportToConsole): Translator {
  const own = catalogues[language] ?? {}
  const source = catalogues[SOURCE_LANGUAGE] ?? {}
  const reported = new Set<string>()
  // A French text gets its non-breaking spaces here, once per key: the catalogue is typed with ordinary ones (french-typography.ts).
  const typeset = new Map<string, string>()
  const french = (key: string, text: string): string => {
    let done = typeset.get(key)
    if (done === undefined) {
      done = frenchSpaces(text)
      typeset.set(key, done)
    }
    return done
  }
  const words = keyWordsOf(catalogues[language], catalogues[SOURCE_LANGUAGE])
  // Asked at each lookup: the system may be said after the translator was made.
  const keyHere = (key: string): string => {
    if (keyPlatform === undefined || keyPlatform === 'darwin') return key
    const other = `${key}${OFF_MAC_SUFFIX}`
    return (own[other] ?? source[other]) === undefined ? key : other
  }
  const lookup = (asked: string): string => {
    const key = keyHere(asked)
    const found = own[key]
    if (found !== undefined) return withKeys(language === 'fr' ? french(key, found) : found, words)
    if (language !== SOURCE_LANGUAGE && !reported.has(key)) {
      reported.add(key)
      report(`[i18n] no "${language}" text for "${key}": the French one is shown`)
    }
    const fallback = source[key]
    if (fallback !== undefined) return withKeys(french(key, fallback), words)
    if (!reported.has(`!${key}`)) {
      reported.add(`!${key}`)
      report(`[i18n] unknown key "${key}"`)
    }
    return key
  }
  const rules = new Intl.PluralRules(language)
  const translate = ((key: MessageKey, vars?: Vars) => format(lookup(key), vars)) as Translator
  Object.defineProperty(translate, 'language', { value: language, enumerable: true })
  Object.defineProperty(translate, 'plural', {
    value: (key: string, count: number, vars?: Vars) => {
      // "many" (French, for millions) reads as "other": the catalogues have the two forms the code needs.
      const form = rules.select(count) === 'one' ? 'one' : 'other'
      return format(lookup(`${key}.${form}`), { count, ...vars })
    },
    enumerable: true
  })
  return translate
}

// ---------- the language of this process ----------

const translators = new Map<Language, Translator>()
let current: Language = SOURCE_LANGUAGE

const unloaded = new Set<Language>()

function translatorFor(language: Language): Translator {
  let found = translators.get(language)
  if (!found) {
    if (!readNow(language)) {
      // Not kept: the catalogue may still come.
      if (unloaded.has(language)) return createTranslator(language, CATALOGUES, () => undefined)
      unloaded.add(language)
      console.error(`[i18n] a text was read before the "${language}" catalogue was loaded`)
      return createTranslator(language, CATALOGUES, () => undefined)
    }
    found = createTranslator(language)
    translators.set(language, found)
  }
  return found
}

/**
 * Sets the language of this process (idempotent, and safe to call while a view renders: it notifies nobody, the views re-render from their state).
 * A language whose catalogue is not loaded and cannot be read now is refused: the language stays.
 */
export function setLanguage(language: Language): void {
  const wanted = (LANGUAGES as readonly string[]).includes(language) ? language : SOURCE_LANGUAGE
  if (!readNow(wanted)) {
    console.error(`[i18n] the "${wanted}" catalogue is not loaded, the language stays ${current}`)
    return
  }
  current = wanted
}

export function getLanguage(): Language {
  return current
}

/** Sets the language from the settings and the system's locale; returns it. */
export function applyLanguage(settings: LanguageSettings, systemLocale: string): Language {
  setLanguage(resolveLanguage(settings, systemLocale))
  return current
}

/** The text of a key in the language of this process. */
export const t = (key: MessageKey, vars?: Vars): string => translatorFor(current)(key, vars)

/** `text` between the quotation marks of a language (this process's by default): « text » in French, spaced the French way, «text» in Spanish, “text” in English. */
export const quoted = (text: string, language: Language = current): string =>
  language === 'en' ? `“${text}”` : language === 'es' ? `«${text}»` : `«${NBSP}${text}${NBSP}»`

/** The text of a key that depends on a count, in the language of this process. */
export const tp = (key: PluralBase, count: number, vars?: Vars): string => translatorFor(current).plural(key, count, vars)

/** The text of a key in a given language, whatever the one of this process is (the settings show each language's own name; tests compare). */
export const tIn = (language: Language, key: MessageKey, vars?: Vars): string => translatorFor(language)(key, vars)

// ---------- the catalogues' own consistency (what the test of i18n.test.ts runs; exported so that it can be run on any pair) ----------

export interface CatalogueDiff {
  /** Keys of the reference the other does not have. */
  missing: string[]
  /** Keys the other has that the reference does not. */
  extra: string[]
  /** Keys whose placeholders differ from the reference's. */
  placeholders: string[]
  /** Keys with a blank text. */
  blank: string[]
}

export function diffCatalogues(reference: Catalogue, other: Catalogue): CatalogueDiff {
  const refKeys = Object.keys(reference)
  const otherKeys = Object.keys(other)
  return {
    missing: refKeys.filter((key) => !Object.hasOwn(other, key)),
    extra: otherKeys.filter((key) => !Object.hasOwn(reference, key)),
    placeholders: refKeys.filter((key) => Object.hasOwn(other, key) && placeholdersOf(reference[key] ?? '').sort().join() !== placeholdersOf(other[key] ?? '').sort().join()),
    blank: otherKeys.filter((key) => (other[key] ?? '').trim() === '')
  }
}

export const isConsistent = (diff: CatalogueDiff): boolean => Object.values(diff).every((list) => list.length === 0)
