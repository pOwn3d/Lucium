// "À propos de Lucium": who makes it, under which licence, where the code lives. The texts and addresses below are the only copy:
// the About group of Settings › À propos et mises à jour and the macOS About panel both read them, so the two cannot disagree. Nothing here reaches the
// network; an address is only ever followed when the user clicks it, and then it is an ordinary tab of the browser.

import { getLanguage, t, type Language } from './i18n'
import type { LinuxPackaging } from './linux-install'
import { updatesByHand } from './platform'

export const ABOUT_NAME = 'Lucium'
export const ABOUT_LICENSE = 'GPL-3.0-or-later'
export const ABOUT_YEAR = 2026
export const ABOUT_COMPANY = 'ConsilioWEB'

/** The company's site, shown as "consilioweb.fr". */
export const COMPANY_URL = 'https://consilioweb.fr'
/**
 * The address of the repository. This one line moves the "source", "issues" and "news" links; the files that cannot import it write the same address
 * (electron-builder.yml, the issue forms, the user agents of the scripts: test src/main/platform/build-files.test.ts).
 */
export const REPOSITORY_URL = 'https://github.com/pOwn3d/Lucium'
export const ISSUES_URL = `${REPOSITORY_URL}/issues`
/** The licences of the components, in the documentation shipped with the application (docs/ of the resources). */
export const LICENSES_DOC = 'docs/licences-tierces.md'

// The sentences are read in the language of the interface when they are shown: functions, not constants (a constant would be French forever).
export const aboutTagline = (): string => t('about.navigateur-libre-et-communautaire-licence', { license: ABOUT_LICENSE })
export const aboutCredit = (): string => t('about.un-projet-de-company', { company: ABOUT_COMPANY })
export const aboutCopyright = (): string => t('about-window.droits', { year: ABOUT_YEAR, company: ABOUT_COMPANY })
export const aboutFootnote = (): string => t('about.rien-n-est-envoye-a-company', { company: ABOUT_COMPANY })

/** What a link of the About group can ask for. The interface sends one of these words, never an address. */
export const ABOUT_TARGETS = ['site', 'source', 'issues', 'news', 'licenses', 'tweaks'] as const
export type AboutTarget = (typeof ABOUT_TARGETS)[number]

/** The word a message from the interface carries, or null when it is anything else (an address, a path, another type). */
export function parseAboutTarget(raw: unknown): AboutTarget | null {
  return typeof raw === 'string' && (ABOUT_TARGETS as readonly string[]).includes(raw) ? (raw as AboutTarget) : null
}

/** The online gallery of the Tweaks, a page of the site: a link of Settings, followed on a click. Lucium reads nothing from it by itself. */
const TWEAK_GALLERY: Readonly<Record<Language, string>> = { fr: 'https://lucium.app/retouches/', en: 'https://lucium.app/en/tweaks/', es: 'https://lucium.app/en/tweaks/' }

const WEB_ADDRESSES = { site: COMPANY_URL, source: REPOSITORY_URL, issues: ISSUES_URL, news: `${REPOSITORY_URL}/releases/latest` } as const

/** The address a link opens in a tab, or null for the licences: a file of the documentation, which the system opens. */
export function aboutUrl(target: AboutTarget): string | null {
  if (target === 'tweaks') return TWEAK_GALLERY[getLanguage()]
  return target === 'licenses' ? null : WEB_ADDRESSES[target]
}

/** An address as it is shown next to its link: no scheme, no closing slash ("github.com/pOwn3d/Lucium"). */
export function displayAddress(url: string): string {
  return url.replace(/^https:\/\//, '').replace(/\/$/, '')
}

export interface AboutRow {
  target: AboutTarget
  label: string
  /** Where the link leads, as the group shows it. */
  detail: string
}

/** The five links of the group, in order. */
export const ABOUT_ROWS: readonly AboutRow[] = [
  { target: 'site', get label() { return aboutCredit() }, detail: displayAddress(COMPANY_URL) },
  { target: 'source', get label() { return t('about.code-source-et-contributions') }, detail: displayAddress(REPOSITORY_URL) },
  { target: 'issues', get label() { return t('about.signaler-un-probleme') }, detail: displayAddress(ISSUES_URL) },
  { target: 'news', get label() { return t('about.nouveautes') }, detail: displayAddress(`${REPOSITORY_URL}/releases/latest`) },
  { target: 'licenses', get label() { return t('about.licences-des-composants') }, detail: LICENSES_DOC }
]

/** What a row of « À propos » shows of where it leads: the file of the licences is named for what it holds, not by its path in the repository. */
export const aboutShownDetail = (detail: string): string => (detail === LICENSES_DOC ? t('about.voir-la-liste') : detail)

const VERSION = /^\d+(?:\.\d+){0,3}(?:[-+][0-9A-Za-z.-]{1,32})?$/

/** The version of the application ("0.1.0"), or '' when what the main process reported is not a version. */
export function aboutVersion(raw: unknown): string {
  return typeof raw === 'string' && VERSION.test(raw) ? raw : ''
}

/** "Version 0.1.0", or "Version inconnue" when there is none to show. */
export function aboutVersionLabel(raw: unknown): string {
  const version = aboutVersion(raw)
  return version ? t('about.version-version', { version }) : t('about.version-inconnue')
}

/** The options of `app.setAboutPanelOptions` (macOS About panel), all text, in the language of the main process when they are built. */
export interface AboutPanelOptions {
  applicationName: string
  applicationVersion: string
  /** The build number the panel shows in parentheses after the version: empty, since the version is the only number there is. */
  version: string
  copyright: string
  credits: string
}

export function aboutPanelOptions(version: unknown): AboutPanelOptions {
  return {
    applicationName: ABOUT_NAME,
    applicationVersion: aboutVersion(version) || t('about.inconnue'),
    version: '',
    copyright: aboutCopyright(),
    credits: [t('about.navigateur-libre-et-communautaire-gratuit'), t('about.licence-license', { license: ABOUT_LICENSE }), COMPANY_URL].join('\n')
  }
}

/** The engine under the browser, as the About window says it (major versions: "Chromium 156"). */
export interface AboutEngine {
  chromium: string
  electron: string
  platform: string
  /** This copy has no update path (a Linux copy that is neither an AppImage nor a .deb: shared/platform.ts, `updatesByHand`): the window says where to download the latest version instead of naming a setting. Absent otherwise. */
  updatesByHand?: true
  /** A package of the Microsoft Store: the Store updates it. Absent otherwise. */
  updatesByStore?: true
  /** The processor of a Mac, which the version line names (board B14). Absent on the other systems. */
  mac?: 'apple' | 'intel'
  /** The version of macOS ("26.2"), for a bug report. Absent on the other systems. */
  system?: string
  /** The processor of a Windows machine, named on the same line. Absent on the other systems. */
  windows?: 'x64' | 'arm'
  /** The day this copy was built ("2026-12-28"), on Windows and Linux only, where the person has to look for a newer version by hand. Absent when the build wrote none. */
  built?: string
}

/** What the About window knows of the updates, without asking anything: one waits to be installed or to be downloaded, the last look of this run found none, or nothing (null). */
export type AboutUpdateState = { kind: 'ready'; version: string } | { kind: 'current'; checkedAt?: number; automatic?: boolean } | { kind: 'available'; version: string } | null

export function aboutUpdateLabel(state: AboutUpdateState): string {
  if (state === null) return ''
  if (state.kind === 'current') return t('about.a-jour')
  if (state.kind === 'available') return t('about.lucium-version-disponible', { version: state.version })
  return state.version ? t('about.mise-a-jour-version-prete', { version: state.version }) : t('about.mise-a-jour-prete')
}

/** « Vérifié aujourd'hui à 9 h 12 · automatiquement », or with the date of another day; '' when the time of the look is not known. */
export function aboutCheckedLine(state: AboutUpdateState, now: number): string {
  if (state?.kind !== 'current' || state.checkedAt === undefined) return ''
  const language = getLanguage()
  const at = new Date(state.checkedAt)
  const time = at.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })
  const said = at.toDateString() === new Date(now).toDateString() ? t('about.verifie-aujourd-hui', { time }) : t('about.verifie-le', { date: at.toLocaleDateString(language, { day: 'numeric', month: 'long' }), time })
  return state.automatic ? `${said} · ${t('about.automatiquement')}` : said
}

/** The title of the card of the updates: what is known of them, or that nothing is yet. */
export function aboutStatusTitle(state: AboutUpdateState): string {
  if (state === null) return t('about.mises-a-jour')
  return state.kind === 'current' ? t('about.lucium-est-a-jour') : aboutUpdateLabel(state)
}

/** "Version 0.1.0", with the processor of the Mac or of the Windows machine after it. */
export function aboutVersionLine(version: unknown, engine: AboutEngine | null): string {
  const mac = engine?.mac === 'apple' ? t('about.mac-a-puce-apple') : engine?.mac === 'intel' ? t('about.mac-intel') : ''
  const windows = engine?.windows === 'x64' ? t('about.windows-x64') : engine?.windows === 'arm' ? t('about.windows-arm') : ''
  return [aboutVersionLabel(version), mac || windows].filter(Boolean).join(' · ')
}

const PLATFORM_NAMES: Readonly<Record<string, string>> = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }
const majorOf = (version: unknown): string => (typeof version === 'string' ? (/^\d+/.exec(version)?.[0] ?? '') : '')

/** A real calendar day written "YYYY-MM-DD". */
const isDay = (value: string): boolean => {
  const at = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value
}

/** What the main process knows (`process.versions`, `process.platform`) as the three words of the window; a version that is not one is left out. */
export function aboutEngine(versions: { chrome?: unknown; electron?: unknown }, platform: string, packaging?: LinuxPackaging | null, arch?: string, store?: boolean, system?: string, built?: string): AboutEngine {
  const mac = platform !== 'darwin' ? undefined : arch === 'arm64' ? ('apple' as const) : arch === 'x64' ? ('intel' as const) : undefined
  const windows = platform !== 'win32' ? undefined : arch === 'arm64' ? ('arm' as const) : arch === 'x64' ? ('x64' as const) : undefined
  return { chromium: majorOf(versions.chrome), electron: majorOf(versions.electron), platform: PLATFORM_NAMES[platform] ?? platform, ...(updatesByHand(platform, packaging) ? { updatesByHand: true as const } : {}), ...(store ? { updatesByStore: true as const } : {}), ...(mac ? { mac } : {}), ...(platform === 'darwin' && system && VERSION.test(system) ? { system } : {}), ...(windows ? { windows } : {}), ...(platform !== 'darwin' && built && isDay(built) ? { built } : {}) }
}

/** Windows and Linux have no stable update feed (docs/community/release-process.md): the person looks for a newer version by hand, the Store's packages excepted. */
const looksByHand = (engine: AboutEngine): boolean => engine.platform === PLATFORM_NAMES['win32'] || engine.platform === PLATFORM_NAMES['linux']

/** Whether the About window puts a note under its button: on macOS, which looks by itself, it has none. */
export function aboutShowsCheckNote(engine: AboutEngine | null): boolean {
  return engine !== null && (engine.updatesByStore === true || looksByHand(engine))
}

/**
 * The note under the button « Rechercher les mises à jour » of the About window. On Windows and Linux it asks to check by hand, with the day this copy was
 * built when the build wrote one. Elsewhere (and while the engine is not known) it says the button looks at once whether or not the switch is on.
 */
export function aboutCheckNote(engine: AboutEngine | null): string {
  if (engine?.updatesByStore === true) return t('settings.cette-version-vient-du-microsoft-store')
  if (engine === null || !looksByHand(engine)) return t('about-window.cherche-maintenant-setting', { setting: t('features.rechercher-les-mises-a-jour-automatiquement') })
  if (engine.built === undefined) return t('about-window.verifiez-a-la-main')
  const date = new Date(`${engine.built}T00:00:00Z`).toLocaleDateString(getLanguage(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  return t('about-window.verifiez-a-la-main-date', { date })
}

/** "Chromium 156 · Electron 45 · macOS": the parts there are. */
export function aboutEngineLabel(engine: AboutEngine): string {
  return [engine.chromium && `Chromium ${engine.chromium}`, engine.electron && `Electron ${engine.electron}`, engine.system ? `${engine.platform} ${engine.system}` : engine.platform].filter(Boolean).join(' · ')
}

/** The line a bug report starts with, copied by the window: "Lucium 0.2.0 · Chromium 156 · Electron 45 · macOS". */
export function aboutReport(version: unknown, engine: AboutEngine): string {
  return [`${ABOUT_NAME} ${aboutVersion(version) || t('about.version-inconnue-2')}`, aboutEngineLabel(engine)].filter(Boolean).join(' · ')
}
