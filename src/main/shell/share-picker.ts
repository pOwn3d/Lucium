// The picker of what to share (« Partager avec … »): the sheet that replaces the native menu when a page calls getDisplayMedia. The engine lists the sources
// and hands them here (engine/display-media.ts); this module keeps the questions that wait for the sheet, and is the only door the sheet's answers go
// through. The interface is not trusted: an answer counts once, for a question this window waits for, and only for a source that was offered.
// Nothing here is written down: the pictures and the titles of the windows live as long as the question and are never logged.

import type { WebContents } from 'electron'
import { canShareAudio, type SharePickerRequest } from '@shared/display-media'
import { Channel } from '@shared/ipc'
import { PERMISSION_ARM_MS } from '@shared/permissions'
import type { ShareAnswer } from '../engine/port-page-events'
import type { ScopedIpc } from './ipc-scope'

/** What a question holds while the sheet is open. */
interface Pending {
  pageId: string
  /** When the question was asked (the sheet opens right after): an answer that comes sooner than PERMISSION_ARM_MS is a stray key or click. */
  askedAt: number
  offered: ReadonlySet<string>
  /** Whether the sound of the computer may be answered for a source: the page asked, the system gives it, and it is a display. */
  audioFor(id: string): boolean
  thumbnails(ids: string[]): Promise<Record<string, string>>
  /** The pictures are given once: asking again does not capture again. */
  thumbnailsGiven: boolean
  resolve(answer: ShareAnswer | null): void
}

/** The sheet asks for the pictures of at most this many sources: the ones it lists first. */
export const SHARE_THUMBNAIL_IDS_MAX = 64

/** The questions of the picker that wait for an answer, by id. */
export class ShareQuestions {
  private readonly pending = new Map<string, Pending>()
  private counter = 0

  /**
   * Registers a question for the page `pageId`. `platform` and `audioRequested` decide, again here, whether a "with sound" answer is kept: the sheet only
   * shows the box when `request.audioOffered`, but its answer is not taken on its word.
   */
  add(
    pageId: string,
    ask: Omit<SharePickerRequest, 'id'>,
    options: { platform: string; audioRequested: boolean; thumbnails(ids: string[]): Promise<Record<string, string>>; resolve(answer: ShareAnswer | null): void }
  ): SharePickerRequest {
    const request: SharePickerRequest = { ...ask, id: `share-${++this.counter}` }
    const kinds = new Map(request.choices.map((c) => [c.id, c.kind] as const))
    this.pending.set(request.id, {
      pageId,
      askedAt: Date.now(),
      offered: new Set(kinds.keys()),
      audioFor: (id) => {
        const kind = kinds.get(id)
        return kind !== undefined && canShareAudio(kind, options.audioRequested, options.platform)
      },
      thumbnails: options.thumbnails,
      thumbnailsGiven: false,
      resolve: options.resolve
    })
    return request
  }

  has(id: string): boolean {
    return this.pending.has(id)
  }

  /**
   * The answer of the sheet. A question this window does not wait for (already answered, or never asked) is ignored; so is a source that was not offered,
   * which leaves the question open (the sheet stays, the user picks again); so is an answer that comes less than `PERMISSION_ARM_MS` after the question. The sound counts only when the box was offered for that source and the answer
   * says `true` (anything else is "without"). Returns whether the question was answered.
   */
  answer(id: unknown, picked: unknown, audio: unknown): boolean {
    if (typeof id !== 'string') return false
    const pending = this.pending.get(id)
    if (!pending) return false
    // Too early: not an answer, the question stays open (as « Autoriser » of a permission bubble does).
    if (Date.now() - pending.askedAt < PERMISSION_ARM_MS) return false
    if (typeof picked !== 'string' || !pending.offered.has(picked)) {
      console.warn('[share-picker] ignored an answer for a source that was not offered')
      return false
    }
    this.pending.delete(id)
    pending.resolve({ id: picked, audio: audio === true && pending.audioFor(picked) })
    return true
  }

  /** The sheet was closed, or its page is gone, or the user gave up: the page is refused. */
  cancel(id: string): void {
    const pending = this.pending.get(id)
    if (!pending) return
    this.pending.delete(id)
    pending.resolve(null)
  }

  /** Every question of a page that is gone (closed, put to sleep): its ids, cancelled. */
  cancelOf(pageId: string): string[] {
    const ids = [...this.pending].filter(([, pending]) => pending.pageId === pageId).map(([id]) => id)
    for (const id of ids) this.cancel(id)
    return ids
  }

  cancelAll(): void {
    for (const id of [...this.pending.keys()]) this.cancel(id)
  }

  /**
   * The pictures of the sources the sheet lists first, drawn when it asks (after its list is shown). Only for a question that waits, only once, only for
   * sources that were offered, and at most `SHARE_THUMBNAIL_IDS_MAX` of them. A failure is written (without a title) and answered as "no picture".
   */
  async thumbnails(id: unknown, ids: unknown): Promise<Record<string, string>> {
    if (typeof id !== 'string') return {}
    const pending = this.pending.get(id)
    if (!pending || pending.thumbnailsGiven || !Array.isArray(ids)) return {}
    pending.thumbnailsGiven = true
    const wanted = [...new Set(ids.filter((x): x is string => typeof x === 'string' && pending.offered.has(x)))].slice(0, SHARE_THUMBNAIL_IDS_MAX)
    if (wanted.length === 0) return {}
    try {
      const pictures = await pending.thumbnails(wanted)
      // A question answered while the pictures were drawn needs none of them.
      return this.pending.has(id) ? pictures : {}
    } catch (error) {
      console.warn('[share-picker] the previews could not be drawn:', error instanceof Error ? error.message : String(error))
      return {}
    }
  }
}

/** What the channels need of the window's shell. */
export interface SharePickerHost {
  answerShare(id: unknown, picked: unknown, audio: unknown): void
  shareThumbnails(id: unknown, ids: unknown): Promise<Record<string, string>>
}

/** The two channels of the sheet: its answer, and the request for the pictures. Both go through the guard of the window (a sender that is not its interface is ignored). */
export function registerSharePickerIpc(ipcMain: ScopedIpc, guard: (sender: WebContents, channel: string) => boolean, host: SharePickerHost): void {
  ipcMain.on(Channel.answerShare, (e, id: unknown, picked: unknown, audio: unknown) => {
    if (guard(e.sender, Channel.answerShare)) host.answerShare(id, picked, audio)
  })
  ipcMain.handle(Channel.shareThumbnails, (e, id: unknown, ids: unknown) => (guard(e.sender, Channel.shareThumbnails) ? host.shareThumbnails(id, ids) : {}))
}
