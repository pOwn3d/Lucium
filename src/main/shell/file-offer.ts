// The sheet shown in place of the system's chooser when a page asks for a file (setting `offerRecentFiles`): the last downloads and captures the
// field accepts, drawn by Lucium's interface and hung from the window, which a page cannot draw. The interface gets names and keys, never a path,
// and the page gets only the files the person attaches. Electron-free: the window hands in what it needs, so the rules are tested with a stand-in.

import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import { acceptsFile, middleCut, parseFileOfferAnswer, OFFER_ARM_MS, OFFERED_FILES, type FileOfferReply, type FileOfferRow } from '@shared/file-offer'
import { t } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'
import type { DownloadInfo, TabItem } from '@shared/model'
import { recentFiles, unchanged, type RecentFile } from './recent-files'

/** What the offer needs of a page: its held field, filled, handed to the system's chooser, or told that nothing was chosen. */
export interface FileFieldPage {
  openFileField(): Promise<boolean>
  cancelFileField(): void
  giveFiles(paths: string[]): Promise<boolean>
}

export interface FileOfferHost {
  enabled(): boolean
  isPrivate(): boolean
  focused(): boolean
  tab(tabId: string): Pick<TabItem, 'private' | 'url'> | undefined
  /** The tab is the one shown, or a pane of the split view shown. */
  onScreen(tabId: string): boolean
  page(tabId: string): FileFieldPage | undefined
  downloads(): readonly DownloadInfo[]
  overlay(): OverlayRequest | null
  openOverlay(request: OverlayRequest): void
  closeOverlay(): void
  toast(message: string): void
}

interface Offer {
  id: string
  tabId: string
  origin: string
  multiple: boolean
  files: RecentFile[]
  openedAt: number
  page: FileFieldPage
}

const PICTURE = /\.(png|jpe?g|gif|webp|heic|avif)$/i

export class FileOffers {
  private held: Offer | null = null

  constructor(
    private readonly host: FileOfferHost,
    private readonly now: () => number = Date.now
  ) {}

  /**
   * A file field of the page of `tabId` asks, after a real input of the person when `fresh`. True when Lucium takes it: the sheet is open (or
   * already was). False leaves the system's chooser to open as it always did.
   */
  open(tabId: string, accept: string, multiple: boolean, fresh: boolean): boolean {
    // One sheet at a time, as the system has one chooser: a page that asks again while it is up gets nothing more.
    if (this.held) {
      // Another tab of the window (a split view): its held field is let go, or it would answer no later click.
      if (this.held.tabId !== tabId) this.host.page(tabId)?.cancelFileField()
      return true
    }
    const { host } = this
    const tab = host.tab(tabId)
    const page = host.page(tabId)
    if (!fresh || !host.enabled() || host.isPrivate() || !tab || tab.private === true || !page) return false
    if (!host.focused() || !host.onScreen(tabId) || host.overlay() !== null || !URL.canParse(tab.url)) return false
    const { origin, hostname } = new URL(tab.url)
    if (hostname === '') return false
    const files = recentFiles(host.downloads())
      .filter((file) => acceptsFile(accept, basename(file.path)))
      .slice(0, OFFERED_FILES)
    // Nothing that can be chosen: no sheet, the chooser of the system at once.
    if (files.every((file) => file.gone)) return false

    const id = randomUUID()
    const rows: FileOfferRow[] = files.map((file, key) => ({ key, name: middleCut(basename(file.path)), at: file.at, source: file.source, image: !file.gone && PICTURE.test(file.path), ...(file.gone ? { gone: true } : {}) }))
    host.openOverlay({ panel: 'fileoffer', id, host: hostname, multiple, rows })
    const shown = host.overlay()
    if (shown?.panel !== 'fileoffer' || shown.id !== id) return false
    this.held = { id, tabId, origin, multiple, files, openedAt: this.now(), page }
    return true
  }

  /** What the person did in the sheet. */
  answer(raw: unknown): FileOfferReply {
    const answer = parseFileOfferAnswer(raw)
    const offer = this.held
    const shown = this.host.overlay()
    if (!answer || !offer || answer.id !== offer.id || shown?.panel !== 'fileoffer' || shown.id !== offer.id) return { ok: false, reason: 'refused' }
    if (answer.action === 'cancel') {
      this.close()
      offer.page.cancelFileField()
      return { ok: true }
    }
    if (this.now() - offer.openedAt < OFFER_ARM_MS) return { ok: false, reason: 'early' }
    // The tab is still the one on screen, on the site that asked.
    if (!this.stillThere(offer) || !this.host.focused()) {
      this.close()
      offer.page.cancelFileField()
      this.host.toast(t('file-offer.failed'))
      return { ok: false, reason: 'refused' }
    }
    if (answer.action === 'browse') {
      this.close()
      this.deliver(offer.page, offer.page.openFileField())
      return { ok: true }
    }
    if ((!offer.multiple && answer.keys.length > 1) || answer.keys.some((key) => key >= offer.files.length)) return { ok: false, reason: 'refused' }
    const chosen = answer.keys.map((key) => offer.files[key]!)
    const gone = answer.keys.filter((key) => !unchanged(offer.files[key]!))
    if (gone.length > 0) return { ok: false, reason: 'gone', keys: gone }
    this.close()
    this.deliver(offer.page, offer.page.giveFiles(chosen.map((file) => file.path)))
    return { ok: true }
  }

  /** The picture of a row of the sheet on screen, for its thumbnail; null for anything else. */
  picturePath(id: unknown, key: unknown): string | null {
    const offer = this.held
    if (!offer || id !== offer.id || typeof key !== 'number') return null
    const file = offer.files[key]
    return file && PICTURE.test(file.path) && unchanged(file) ? file.path : null
  }

  /** The state of the window changed: a sheet whose tab left the screen, closed or went to another site is closed. */
  follow(): void {
    const offer = this.held
    if (!offer || this.stillThere(offer)) return
    this.close()
    offer.page.cancelFileField()
  }

  private stillThere(offer: Offer): boolean {
    const tab = this.host.tab(offer.tabId)
    return !!tab && URL.canParse(tab.url) && new URL(tab.url).origin === offer.origin && this.host.onScreen(offer.tabId)
  }

  /** The panel of the window goes or is replaced by another one: a sheet still waiting is given up, and its field is told. */
  dismissed(): void {
    const offer = this.held
    this.held = null
    offer?.page.cancelFileField()
  }

  /** Forgotten first, so that the closing of the panel is not read as a cancel. */
  private close(): void {
    this.held = null
    this.host.closeOverlay()
  }

  private deliver(page: FileFieldPage, done: Promise<boolean>): void {
    const failed = (error?: unknown): void => {
      if (error !== undefined) console.error('[file-offer] the field did not get its file:', error instanceof Error ? error.message : String(error))
      this.host.toast(t('file-offer.failed'))
      // The field may still be held: let go, or it would answer no later click.
      page.cancelFileField()
    }
    done.then((ok) => (ok ? undefined : failed()), failed)
  }
}
