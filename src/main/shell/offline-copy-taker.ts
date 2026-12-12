// Taking the offline copy when a page is saved with « Lire plus tard ». Saving closes the tab, and the article can only be read from a live
// page: the action waits for the reading, then goes its way (browser-actions.ts). One of these per window.

import type { SidebarState, TabItem } from '@shared/model'
import { guardedSpaceIds, offlineCopyOf, type OfflineCopyRefusal } from '@shared/offline-copy'
import { isReadLaterUrl } from '@shared/read-later'
import { t } from '@shared/i18n'
import type { OfflineCopies } from '../offline-copies'

/** A page that does not give its article in this long is saved without a copy: closing a tab does not wait longer. */
export const OFFLINE_READ_LIMIT_MS = 3000

export type ArticleReader = () => Promise<{ url: string; article: unknown } | null>

interface Reading {
  /** Undefined while the page is being read; null when it gave nothing. */
  answer?: { url: string; article: unknown } | null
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
  private readonly readings = new Map<string, Reading>()

  /**
   * Whether the saving of this tab must wait: the page is then read and `resume` called once, with the answer at hand. False when no copy is
   * to be taken (function off, private tab, locked space, page that cannot be saved) or when the answer is in.
   */
  hold(state: SidebarState, tabId: string, read: ArticleReader | undefined, resume: () => void): boolean {
    const reading = this.readings.get(tabId)
    // A second request while the page is read is the same request.
    if (reading) return reading.answer === undefined
    const tab = state.tabs.find((each) => each.id === tabId)
    if (!tab || !wanted(state, tab) || guardedSpaceIds(state.settings).includes(tab.spaceId) || !read) return false
    const started: Reading = {}
    this.readings.set(tabId, started)
    void bounded(read(), OFFLINE_READ_LIMIT_MS)
      .then((answer) => {
        started.answer = answer
        resume()
      })
      .catch((error: unknown) => console.error('[offline-copy] cannot save the page after reading it:', error))
      .finally(() => this.readings.delete(tabId))
    return true
  }

  /**
   * Keeps the copy of the entry `id` that the tab (as it was before the saving) went to, and says what became of it; null when no copy was
   * asked for. `state` is the one after the saving.
   */
  keep(state: SidebarState, tab: TabItem, id: string, copies: OfflineCopies | null): string | null {
    if (!copies || !wanted(state, tab)) return null
    if (guardedSpaceIds(state.settings).includes(tab.spaceId)) return sentence('locked')
    const answer = this.readings.get(tab.id)?.answer
    const copy = answer && answer.url === tab.url ? offlineCopyOf(tab.url, tab.spaceId, answer.article) : null
    // Saved again without an article: the copy it already has stays, and nothing says there is none.
    if (!copy) return copies.ids().includes(id) ? null : sentence('no-article')
    const refusal = copies.keep(id, copy)
    return refusal ? sentence(refusal) : t('read-later.copie-hors-ligne-gardee')
  }
}

const wanted = (state: SidebarState, tab: TabItem): boolean => state.settings.readLaterOfflineCopy && tab.private !== true && isReadLaterUrl(tab.url)

function sentence(refusal: OfflineCopyRefusal): string {
  switch (refusal) {
    case 'no-article':
      return t('read-later.sans-copie-pas-d-article')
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
