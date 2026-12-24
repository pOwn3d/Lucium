// What the application menu does to the page or the window and that Browser does not already offer: share, view source, jump to the
// selection, Developer Mode, case and style of the selected text, Cast, spell checking. Each acts on the browser it is given (the
// window that has the focus).

import { app, BrowserWindow, Menu, webContents as allWebContents, type MenuItemConstructorOptions, type Session } from 'electron'
import { currentPlatform } from '../platform'
import { showDrawnTemplate } from './drawn-context-menu'
import { hasShareMenu, popupShareMenu } from './share-menu'
import { developerModeLabel, isDeveloperUrl } from '@shared/developer-mode'
import type { ReadableMode } from '@shared/readable-mode'
import { JUMP_TO_SELECTION_SCRIPT, SELECTION_TEXT_SCRIPT, formatScript, transformScript, type CaseTransform, type FormatCommand } from '@shared/text-format'
import { activeTab } from '@shared/sidebar'
import { spellCheckChoiceOf, spellCheckEnabled, type SpellCheckChoice } from '@shared/spell-check'
import { hostnameOf } from '@shared/url'
import { tabName, type SidebarState, type TabItem } from '@shared/model'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { t } from '@shared/i18n'

const isWebPage = (url: string | undefined): url is string => url !== undefined && /^https?:\/\//i.test(url)

/** The address of the page that is on screen when it is a web page (what sharing and viewing the source make sense for). */
export function sharablePage(store: StateStore): string | null {
  const url = activeTab(store.get())?.url
  return isWebPage(url) ? url : null
}

/** A title written by a page is cut: the menu keeps its width. */
const SHARE_TITLE_MAX = 60

export interface ShareEntry extends MenuItemConstructorOptions {
  glyph?: string
  heading?: boolean
  foot?: boolean
}

/**
 * The menu « Partager la page »: what Lucium does first (copy, copy as Markdown, the QR code when that tool is on), then the services of macOS,
 * which only the system can list.
 */
export function shareEntries(browser: Pick<Browser, 'copyUrl' | 'openOverlay'>, state: SidebarState, url: string): ShareEntry[] {
  const tab = activeTab(state)
  const name = tab ? tabName(tab) : ''
  const short = [...name].length > SHARE_TITLE_MAX ? `${[...name].slice(0, SHARE_TITLE_MAX - 1).join('')}…` : name
  const host = hostnameOf(url) ?? ''
  const key = (id: 'copyUrl' | 'copyUrlMarkdown'): string | undefined => currentPlatform().accelerator(id, state.settings.keyBindings)
  const copy = (format: 'plain' | 'markdown') => (): void =>
    void browser.copyUrl(format).catch((error: unknown) => console.error('[share] cannot copy the address:', error instanceof Error ? error.message : String(error)))
  return [
    { label: t('share-menu.title'), heading: true, enabled: false },
    { label: [short, host].filter(Boolean).join(' · '), heading: true, enabled: false },
    { label: t('menu.copier-l-adresse'), glyph: 'copy', accelerator: key('copyUrl'), click: copy('plain') },
    { label: t('menu.copier-l-adresse-en-markdown'), glyph: 'document', accelerator: key('copyUrlMarkdown'), click: copy('markdown') },
    ...(state.settings.qrCode ? [{ label: t('share-menu.qr'), glyph: 'qr', click: (): void => browser.openOverlay({ panel: 'qr', text: url }) }] : []),
    { type: 'separator' },
    { label: t('share-menu.more'), glyph: 'share', role: 'shareMenu', sharingItem: { urls: [url] } },
    { label: t('share-menu.foot'), foot: true, enabled: false }
  ]
}

/** Page › Share…, the toolbar's button and « Plus d’actions » › Partager: that menu for the page on screen, under the top right of the window. */
export function sharePage(browser: Pick<Browser, 'copyUrl' | 'openOverlay'>, store: StateStore, win: BrowserWindow): void {
  const url = sharablePage(store)
  if (!url || !hasShareMenu()) return
  const { width } = win.getContentBounds()
  const at = { x: Math.max(0, width - 8), y: 44, align: 'end' as const }
  const entries = shareEntries(browser, store.get(), url)
  if (!showDrawnTemplate(win, entries, false, at)) Menu.buildFromTemplate(entries).popup({ window: win, x: Math.max(0, width - 260), y: 44 })
}

/** Lucium → Share Lucium: no website to point at, so the sharing menu gets a sentence. */
export function shareApp(win: BrowserWindow): void {
  if (!hasShareMenu()) return
  const { width } = win.getContentBounds()
  popupShareMenu({ texts: [t('page-commands.lucium-un-navigateur-libre-a-barre-laterale')] }, { window: win, x: Math.max(0, width - 220), y: 44 })
}

/** View › Developer › View Source: the page's source in a new tab (Chromium's own view). */
export function viewSource(browser: Browser, store: StateStore): void {
  const url = sharablePage(store)
  if (url) browser.dispatch({ type: 'tab/open', url: `view-source:${url}` })
}

/** View › Developer › Turn on / off Developer Mode for this site (⌃D). */
export function toggleDeveloperMode(browser: Browser, store: StateStore): void {
  const url = activeTab(store.get())?.url
  const host = hostnameOf(url ?? '')
  if (!host || !isWebPage(url)) return
  const on = !isDeveloperUrl(url, store.get().settings.developerHosts)
  browser.dispatch({ type: 'developer/site', site: host, enabled: on })
}

export { developerModeLabel }

/** The notice that says what View › Appearance › Page Contrast for This Site did (the menu has no other mark of it than the checked entry). */
const READABLE_NOTICES = {
  original: (host: string) => t('page-commands.contraste-de-la-page-original-pour-host', { host }),
  dark: (host: string) => t('page-commands.contraste-de-la-page-sombre-pour-host', { host }),
  light: (host: string) => t('page-commands.contraste-de-la-page-clair-pour-host', { host })
} as const

/**
 * View › Appearance › Page Contrast for This Site, and the menu of the toolbar's button « Contraste de la page »: the mode of the site on screen (`null`: it follows
 * the default again). `tab`: the tab the choice is made for, the one on screen unless the menu was opened on another. Never for a private tab: its site is
 * not written to the settings.
 */
export function setReadableSite(browser: Browser, store: StateStore, mode: ReadableMode | null, tab: TabItem | undefined = activeTab(store.get())): void {
  const host = hostnameOf(tab?.url ?? '')
  if (!tab || tab.private === true || !host || !isWebPage(tab.url)) return
  browser.dispatch({ type: 'readable/site', site: host, mode, tabId: tab.id })
  browser.showToast(mode === null ? t('page-commands.contraste-de-la-page-comme-les-autres-sites-pour-host', { host }) : READABLE_NOTICES[mode](host))
}

/** Edit › Find › Use Selection to Find: the selected text becomes the search. */
export async function useSelectionToFind(browser: Browser): Promise<void> {
  const text = String((await browser.evaluateInPage(SELECTION_TEXT_SCRIPT)) ?? '').trim()
  if (!text) return
  browser.findInPage(text, {})
  browser.openOverlay({ panel: 'find' })
}

/** Edit › Find › Jump to Selection. */
export async function jumpToSelection(browser: Browser): Promise<boolean> {
  return (await browser.evaluateInPage(JUMP_TO_SELECTION_SCRIPT)) === true
}

/** Edit › Transformations. Resolves to whether a selection in an editable place was changed. */
export async function transformSelection(browser: Browser, kind: CaseTransform): Promise<boolean> {
  return (await browser.evaluateInPage(transformScript(kind))) === true
}

/** Edit › Format › Font. */
export async function formatSelection(browser: Browser, command: FormatCommand): Promise<boolean> {
  return (await browser.evaluateInPage(formatScript(command))) === true
}

// ---- Edit › Spelling and Grammar › Check Spelling While Typing ----

// On macOS the checker is the system's. Elsewhere it is Chromium's own, and Chromium fetches the dictionary of every language a session checks from its CDN
// (redirector.gvt1.com) as soon as it makes the session, while that file is missing, whatever the checker is switched to: with the checker "off" (below) a
// first launch still downloaded fr-FR-3-0.bdic one second after the start, before any text field. So, away from macOS, a session comes into the world with
// no language at all (nothing to fetch) and gets its own back when the checker is switched on: nothing is downloaded before the user asks.
// The user's choice is kept in the settings (`spellCheck`, see shared/spell-check.ts): `followSpellChecking` applies it at launch, `setSpellChecking` records it.
let spellChecking: boolean | null = null
let rememberChoice: (choice: SpellCheckChoice) => void = () => {}
/** The languages Electron gave a session (those of the system), while the session has none because the checker is off. */
const keptLanguages = new WeakMap<Session, string[]>()

/**
 * What one session is told: the checker on or off and, away from macOS (the system's checker fetches nothing and these calls are no-ops there), the
 * languages it may fetch dictionaries for: none while the checker is off, the session's own again once it is on. The languages come first: Electron
 * switches the checker on with a language list that is not empty and off with an empty one, and the choice has the last word.
 */
function applyToSession(ses: Session, enabled: boolean): void {
  if (!currentPlatform().facts.systemSpellChecker) {
    if (enabled) {
      const languages = keptLanguages.get(ses)
      if (languages) {
        ses.setSpellCheckerLanguages(languages)
        keptLanguages.delete(ses)
      }
    } else {
      if (!keptLanguages.has(ses)) keptLanguages.set(ses, ses.getSpellCheckerLanguages())
      ses.setSpellCheckerLanguages([])
    }
  }
  ses.setSpellCheckerEnabled(enabled)
}

/** Applies the choice to every session the application has (those of its web contents), and to those created later. */
function applySpellChecking(enabled: boolean): void {
  for (const contents of allWebContents.getAllWebContents()) applyToSession(contents.session, enabled)
}

export const isSpellChecking = (): boolean => (spellChecking ??= currentPlatform().facts.systemSpellChecker)

/** A click on the menu entry: applied to every session now, and kept in the settings, so that the next launch starts the same way. */
export function setSpellChecking(enabled: boolean): void {
  spellChecking = enabled
  applySpellChecking(enabled)
  rememberChoice(spellCheckChoiceOf(enabled))
}

/**
 * Call before the application is ready: every session made from then on (the default one, a partition of a profile or of a container, a private window's) is
 * told the checker's state the moment it exists, before a page can make Chromium fetch a dictionary for it. Until the choice of the settings is known
 * (`followSpellChecking`) that state is the system's default: off. Nothing happens on macOS.
 */
export function holdSpellDictionaries(): void {
  // macOS keeps what it did: its checker is the system's and it fetches nothing.
  if (currentPlatform().facts.systemSpellChecker) return
  app.on('session-created', (ses) => applyToSession(ses, isSpellChecking()))
}

/**
 * Starts from the choice the settings hold (the system's own default while there is none) and keeps a window opened later in line with it.
 * `remember` writes a new choice to the settings. Call once at startup, before the menu is built.
 */
export function followSpellChecking(choice: SpellCheckChoice, remember: (choice: SpellCheckChoice) => void): void {
  spellChecking = spellCheckEnabled(choice, currentPlatform().facts.systemSpellChecker)
  rememberChoice = remember
  // The sessions made before the choice was known were told the system's default: the saved choice reaches them now, and those of the windows opened later.
  applySpellChecking(isSpellChecking())
  app.on('web-contents-created', (_event, contents) => applyToSession(contents.session, isSpellChecking()))
}
