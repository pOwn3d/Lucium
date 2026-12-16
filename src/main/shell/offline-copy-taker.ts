// Reading a page saved with « Lire plus tard », for its reading time and, when one is kept, its offline copy. The entry is made at once, from the tab as it is when asked; the tab
// stays while its article is read and is closed after, unless it went elsewhere meanwhile. One of these per window.

import type { SidebarState, TabItem } from '@shared/model'
import { guardedSpaceIds, offlineCopyOf, type CopyOrigin, type OfflineCopyRefusal } from '@shared/offline-copy'
import { profileOfSpace } from '@shared/profiles'
import { isReadLaterUrl, readLaterOutcome } from '@shared/read-later'
import { t } from '@shared/i18n'
import { cleanArticle, readingMinutes } from '@shared/reader'
import { heldSpaces, type OfflineCopies } from '../offline-copies'

/** A page that does not give its article in this long is saved without a copy: closing a tab does not wait longer. */
export const OFFLINE_READ_LIMIT_MS = 3000

/** Without a copy to take, only the reading time is at stake: closing the tab waits far less. */
export const MEASURE_LIMIT_MS = 800

export interface PageAnswer {
  url: string
  article: unknown
}

export type ArticleReader = () => Promise<PageAnswer | null>

export interface TakerHost {
  state(): SidebarState
  copies(): OfflineCopies | null
  /** The reader of the live page of the tab; undefined when it has none (asleep). */
  read: ArticleReader | undefined
  /** Makes the entry and leaves the tab open. */
  saveKeepingOpen(): void
  closeTab(): void
  /** The article of the page gave the time it takes to read. */
  measured(entryId: string, minutes: number): void
  /** The notice of the saving: the state as it was when asked, the entry, what became of the copy, whether the tab was closed. */
  announce(before: SidebarState, done: { entryId: string; copy: string | null; closed: boolean }): void
}

const bounded = <T>(work: Promise<T>, ms: number): Promise<T | null> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms)
    const end = (value: T | null): void => {
      clearTimeout(timer)
      resolve(value)
    }
    work.then(end, (error: unknown) => {
      console.error('[offline-copy] the page could not be read:', error)
      end(null)
    })
  })

export class OfflineCopyTaker {
  /** The pages being read, by tab and address: asked twice is asked once. */
  private readonly pending = new Set<string>()

  /**
   * Saves the tab once its page has been read (its reading time, and its offline copy when one is kept). False when not (private tab,
   * locked space, page that is not alive or cannot be saved): the saving then goes its ordinary way.
   */
  save(tabId: string, host: TakerHost): boolean {
    const before = host.state()
    const tab = before.tabs.find((each) => each.id === tabId)
    const copies = host.copies()
    // The page is read for its reading time, and for its copy when the person keeps one.
    if (!tab || !host.read || tab.private === true || !isReadLaterUrl(tab.url) || guardedSpaceIds(before.settings).includes(tab.spaceId)) return false
    const toCopy = copies !== null && wanted(before, tab) ? copies : null
    const outcome = readLaterOutcome(before.readLater, tab)
    if (outcome !== 'saved' && outcome !== 'already') return false
    const key = `${tabId} ${tab.url}`
    if (this.pending.has(key)) return true
    this.pending.add(key)
    // Everything the copy depends on is fixed now; the reading starts before anything can move the page.
    const origin: CopyOrigin = { spaceId: tab.spaceId, profileId: profileOfSpace(before, tab.spaceId) }
    const asked = toCopy?.generation
    const reading = bounded(host.read(), toCopy ? OFFLINE_READ_LIMIT_MS : MEASURE_LIMIT_MS)
    host.saveKeepingOpen()
    const entry = host.state().readLater.find((item) => item.url === tab.url)
    void reading
      .then((answer) => {
        if (!entry) return
        const state = host.state()
        const article = answer && answer.url === tab.url ? cleanArticle(answer.article) : null
        if (article) host.measured(entry.id, readingMinutes(article.textLength))
        const copy = !toCopy ? null : toCopy.generation === asked ? keep(state, tab.url, origin, entry.id, answer, toCopy) : unread(entry.id, toCopy)
        const now = state.tabs.find((each) => each.id === tabId)
        // A tab that went to another page is not the one that was to be closed: it stays.
        const close = now !== undefined && !now.pinned && now.url === tab.url
        if (close) host.closeTab()
        host.announce(before, { entryId: entry.id, copy, closed: close })
      })
      .catch((error: unknown) => console.error('[offline-copy] cannot finish saving the page:', error))
      .finally(() => this.pending.delete(key))
    return true
  }

  /** What is said of the copy of a saving that read nothing (locked space, page asleep); null when no copy was asked for. */
  without(state: SidebarState, tab: TabItem, entryId: string, copies: OfflineCopies | null): string | null {
    if (!copies || !wanted(state, tab)) return null
    return guardedSpaceIds(state.settings).includes(tab.spaceId) ? sentence('locked') : unread(entryId, copies)
  }
}

const wanted = (state: SidebarState, tab: TabItem): boolean => state.settings.readLaterOfflineCopy && tab.private !== true && isReadLaterUrl(tab.url)

/** Saved again without reading: the copy the entry already has stays, and nothing says there is none. */
const unread = (entryId: string, copies: OfflineCopies): string | null => (copies.ids().includes(entryId) ? null : sentence('unread'))

/** Writes what the page gave under its entry, if everything still allows it, and says what became of it. */
function keep(state: SidebarState, url: string, origin: CopyOrigin, entryId: string, answer: PageAnswer | null, copies: OfflineCopies): string | null {
  // Switched off, or the entry removed while the page was read: nothing is written that nothing would erase.
  if (!state.settings.readLaterOfflineCopy || !state.readLater.some((item) => item.id === entryId) || !heldSpaces(state).has(origin.spaceId)) return null
  if (guardedSpaceIds(state.settings).includes(origin.spaceId)) return sentence('locked')
  if (!answer || answer.url !== url) return unread(entryId, copies)
  const copy = offlineCopyOf(url, origin, answer.article)
  if (!copy) return copies.ids().includes(entryId) ? null : sentence('no-article')
  const refusal = copies.keep(entryId, copy)
  return refusal ? sentence(refusal) : t('read-later.copie-hors-ligne-gardee')
}

function sentence(refusal: OfflineCopyRefusal): string {
  switch (refusal) {
    case 'no-article':
      return t('read-later.sans-copie-pas-d-article')
    case 'unread':
      return t('read-later.sans-copie-page-non-lue')
    case 'too-big':
      return t('read-later.sans-copie-trop-grande')
    case 'full':
      return t('read-later.sans-copie-plus-de-place')
    case 'failed':
      return t('read-later.sans-copie-ecriture-impossible')
    case 'locked':
      return t('read-later.sans-copie-espace-verrouille')
  }
}
