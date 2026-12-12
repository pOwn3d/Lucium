// The offline copy of a page kept with « Lire plus tard »: the text of its article (the one the reader mode shows), kept on this computer and
// read without any network. Pure rules: what is kept, how much, and the document that shows it. The files are main/offline-copies.ts.

import { cleanArticle, readerDocument, type ReaderArticle } from './reader'
import { sanitizeArticleHtml } from './reader-sanitize'
import { isWebAddress } from './state-clean'
import { READ_LATER_URL_MAX } from './model'

/** One copy, as the file holds it, in bytes. */
export const OFFLINE_COPY_MAX_BYTES = 512 * 1024
/** How many copies are kept, and how much they may take together: past either, a new copy is refused and no older one is dropped. */
export const OFFLINE_COPIES_MAX = 200
export const OFFLINE_COPIES_TOTAL_MAX_BYTES = 40 * 1024 * 1024

/** Where a page was read: its copy goes when this space is locked or deleted, and when the data of this profile is erased. */
export interface CopyOrigin {
  spaceId: string
  profileId: string
}

export interface OfflineCopy extends CopyOrigin {
  url: string
  article: ReaderArticle
}

/** Why a copy was not kept. */
export type OfflineCopyRefusal = 'no-article' | 'unread' | 'too-big' | 'full' | 'failed' | 'locked'

/** An id that can name a file: nothing that walks out of the folder. */
export const isCopyId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value)

/** What is kept of what the page gave: the checked article, its markup cleaned and stripped of pictures and of the addresses of links. Null when there is no article. */
export function offlineCopyOf(url: string, origin: CopyOrigin, raw: unknown): OfflineCopy | null {
  const article = cleanArticle(raw)
  if (!article || !isWebAddress(url, READ_LATER_URL_MAX)) return null
  return { url, spaceId: origin.spaceId, profileId: origin.profileId, article: { ...article, content: sanitizeArticleHtml(article.content, true) } }
}

/** A copy read back from its file: the file is checked like a page, not trusted. */
export function parseOfflineCopy(text: string): OfflineCopy | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    console.error('[offline-copy] a copy is not readable JSON:', error)
    return null
  }
  const copy = (typeof raw === 'object' && raw !== null ? raw : {}) as { url?: unknown; spaceId?: unknown; profileId?: unknown; article?: unknown }
  if (typeof copy.url !== 'string' || typeof copy.spaceId !== 'string' || typeof copy.profileId !== 'string') return null
  return offlineCopyOf(copy.url, { spaceId: copy.spaceId, profileId: copy.profileId }, copy.article)
}

/** Whether a copy of `bytes` may be added to copies of these sizes (the copy it replaces is not among them). */
export function offlineCopyRefusal(others: readonly number[], bytes: number): 'too-big' | 'full' | null {
  if (bytes > OFFLINE_COPY_MAX_BYTES) return 'too-big'
  const total = others.reduce((sum, size) => sum + size, bytes)
  return others.length >= OFFLINE_COPIES_MAX || total > OFFLINE_COPIES_TOTAL_MAX_BYTES ? 'full' : null
}

/** The spaces the lock is set to keep: nothing is copied from them, unlocked at this moment or not, for a copy would outlive the lock. */
export const guardedSpaceIds = (settings: { lockEnabled: boolean; lockedSpaces: readonly string[] }): readonly string[] => (settings.lockEnabled ? settings.lockedSpaces : [])

/** The page that shows a copy: no script, no link, nothing loaded. */
export const offlineCopyDocument = (copy: OfflineCopy): string => readerDocument(copy.article, copy.url, undefined, undefined, true)
