// `chrome.pageCapture.saveAsMHTML` and `chrome.contentSettings.javascript`: the two APIs through which an extension takes a copy of a page or
// changes a setting of a site. Neither is done on the strength of the manifest alone: each time, the person is asked in a box of the system,
// and only after they just clicked or pressed a key. Everything that touches the system is handed in, so the order of the checks is tested.

import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { t } from '@shared/i18n'
import { PAGE_CAPTURE_MAX, javascriptChange } from '@shared/extension-site-apis'
import { isJavascriptOff } from '@shared/site-javascript'
import { isRecord } from '@shared/record'

/** A tab the person can see, in the profile of the extension that names it. */
export interface SiteTab {
  pageId: string
  url: string
  windowId: number | undefined
}

export interface SiteQuestion {
  message: string
  detail: string
  confirm: string
}

export interface ExtensionSiteDeps {
  /** The person just clicked or pressed a key: a question never appears out of nowhere. */
  hadGesture(): boolean
  appLocked(): boolean
  nameOf(extensionId: string, profileId: string): string
  /** The box of the system, over the window given or the one in front. False when closed any other way than by the confirming button. */
  ask(windowId: number | undefined, question: SiteQuestion): Promise<boolean>
  tab(profileId: string, tabNumber: number): SiteTab | undefined
  /** A host permission over the address, `<all_urls>`, or the tab handed over with a click (activeTab). */
  mayAccess(extensionId: string, tabNumber: number): boolean
  /** Writes the page as MHTML at `path` (which ends in `.mhtml`). */
  save(pageId: string, path: string): Promise<void>
  tempDir(): string
  javascriptOff(): readonly string[]
  setJavascriptOff(host: string, off: boolean): void
  warn(message: string, detail?: unknown): void
}

const NO_GESTURE = 'This function must be called during a user gesture'
const BUSY = 'A question from an extension is already on screen.'
const LOCKED = 'Lucium is locked.'
const CHANGED = 'The page changed before it could be captured.'

export class ExtensionSiteApis {
  /** One box at a time, whoever asks: boxes stacked over each other get answered without being read. */
  private asking = false

  constructor(private readonly deps: ExtensionSiteDeps) {}

  private async consent(windowId: number | undefined, question: SiteQuestion): Promise<boolean> {
    if (this.deps.appLocked()) throw new Error(LOCKED)
    if (!this.deps.hadGesture()) throw new Error(NO_GESTURE)
    if (this.asking) throw new Error(BUSY)
    this.asking = true
    try {
      return await this.deps.ask(windowId, question)
    } finally {
      this.asking = false
    }
  }

  /** The name is the extension's own text: on one line and short, so it cannot rewrite the question around it. */
  private name(extensionId: string, profileId: string): string {
    return this.deps.nameOf(extensionId, profileId).replace(/\s+/g, ' ').trim().slice(0, 60) || extensionId
  }

  /** `chrome.pageCapture.saveAsMHTML({ tabId })`: the bytes of the copy. */
  async saveAsMHTML(extensionId: string, profileId: string, details: unknown): Promise<Uint8Array> {
    const tabNumber = isRecord(details) ? details['tabId'] : undefined
    const tab = typeof tabNumber === 'number' ? this.deps.tab(profileId, tabNumber) : undefined
    if (typeof tabNumber !== 'number' || !tab) throw new Error(`No tab with id: ${String(tabNumber)}.`)
    if (!/^https?:\/\//i.test(tab.url) || !URL.canParse(tab.url)) throw new Error('Only a web page can be captured.')
    // The refusal does not name the address: an extension without access must not learn it from the error.
    if (!this.deps.mayAccess(extensionId, tabNumber)) throw new Error('The extension has no access to this tab: it needs a host permission for it, or a click on its icon (activeTab).')
    const site = new URL(tab.url).host
    const agreed = await this.consent(tab.windowId, {
      message: t('extsite.copie-message', { name: this.name(extensionId, profileId), site }),
      detail: t('extsite.copie-detail'),
      confirm: t('extsite.copie-autoriser')
    })
    if (!agreed) throw new Error('The user did not allow the capture of this page.')
    // The box stayed open for a while: what was allowed is that page, not whatever the tab shows now.
    const stillThere = (): boolean => this.deps.tab(profileId, tabNumber)?.url === tab.url
    if (!stillThere() || !this.deps.mayAccess(extensionId, tabNumber)) throw new Error(CHANGED)
    const folder = await mkdtemp(join(this.deps.tempDir(), 'lucium-mhtml-'))
    try {
      const file = join(folder, 'page.mhtml')
      await this.deps.save(tab.pageId, file)
      if (!stillThere()) throw new Error(CHANGED)
      if ((await stat(file)).size > PAGE_CAPTURE_MAX) throw new Error('This page is too big to be captured.')
      return new Uint8Array(await readFile(file))
    } finally {
      await rm(folder, { recursive: true, force: true }).catch((error: unknown) => this.deps.warn('[extensions] the temporary copy of a captured page could not be removed:', error))
    }
  }

  /** `chrome.contentSettings.javascript.get({ primaryUrl })`: the person's switch for that site. */
  javascriptGet(details: unknown): { setting: 'allow' | 'block' } {
    const url = isRecord(details) ? details['primaryUrl'] : undefined
    if (typeof url !== 'string' || url.length > 8192 || !URL.canParse(url)) throw new Error('Invalid primaryUrl.')
    if (isRecord(details) && details['incognito'] === true) throw new Error('Lucium: Extensions do not run in private windows in Lucium.')
    return { setting: isJavascriptOff(this.deps.javascriptOff(), url) ? 'block' : 'allow' }
  }

  /** `chrome.contentSettings.javascript.set`: the same switch as the site panel, changed only if the person says so. */
  async javascriptSet(extensionId: string, profileId: string, details: unknown): Promise<void> {
    const change = javascriptChange(details)
    if (!change.ok) throw new Error(change.error)
    const { host, off } = change
    if (this.deps.javascriptOff().includes(host) === off) return
    const agreed = await this.consent(undefined, {
      message: t(off ? 'extsite.javascript-couper' : 'extsite.javascript-reactiver', { name: this.name(extensionId, profileId), site: host }),
      detail: t('extsite.javascript-detail'),
      confirm: t('extsite.javascript-autoriser')
    })
    if (!agreed) throw new Error('The user did not allow this change.')
    this.deps.setJavascriptOff(host, off)
    // The list is bounded: a change the browser did not take must not look done.
    if (this.deps.javascriptOff().includes(host) !== off) throw new Error('Lucium could not change this setting.')
  }
}
