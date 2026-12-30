// Asking again for a download that ended before its time and that Chromium cannot carry on. The address asked again is the first one, the link
// itself: the addresses a server redirects to often carry a token that is good once, and a new request gets a new one. Two downloads cannot be asked
// again this way, and only their page can: the answer to a form (its content is gone, and a plain request would save another page under the name of the
// file), and a file made by a worker of the site (nothing at that address on the server). Everything here stays in memory.

import { isRequestedDownload } from '@shared/chrome-compat'

/** How many addresses of documents, and how many ended downloads, are remembered. */
const KEPT_MAX = 64
/** A download asked again that has not begun by then will not: the server does not answer. */
export const RETRY_WAIT_MS = 15_000

/** The method of the last document request made to each address, by session: what a `DownloadItem` does not say of itself. */
export class DocumentMethods {
  private readonly bySession = new WeakMap<object, Map<string, string>>()

  note(session: object, url: string, method: string): void {
    const seen = this.bySession.get(session) ?? new Map<string, string>()
    this.bySession.set(session, seen)
    // Last in, last out: the address goes to the end of the list.
    seen.delete(url)
    seen.set(url, method.toUpperCase())
    if (seen.size > KEPT_MAX) seen.delete(seen.keys().next().value!)
  }

  of(session: object, url: string): string | undefined {
    return this.bySession.get(session)?.get(withoutFragment(url))
  }

  forget(session: object): void {
    this.bySession.delete(session)
  }
}

export const documentMethods = new DocumentMethods()

const withoutFragment = (url: string): string => url.replace(/#.*$/s, '')

/**
 * The address to ask again, or null when only the page can. `method`: the request seen on the network for it (undefined: none was, which is a file of
 * a worker, or a link that says `download`). `scopes`: the scopes of the workers that run as the download starts, the one that makes a file included.
 */
export function addressToAskAgain(chain: readonly string[], method: (url: string) => string | undefined, scopes: readonly string[]): string | null {
  const first = chain[0]
  if (first === undefined || !/^https?:\/\//i.test(first)) return null
  const seen = method(first)
  if (seen !== undefined) return seen === 'GET' ? first : null
  return scopes.some((scope) => first.startsWith(scope)) ? null : first
}

interface Ended<S> {
  session: S
  url: string
}
interface Asked<S> extends Ended<S> {
  id: string
  settle(began: boolean): void
}

/** The downloads that ended before their time, by id, and the ones asked again that have not begun yet. */
export class DownloadRetries<S extends { downloadURL(url: string): void }> {
  private readonly ended = new Map<string, Ended<S>>()
  private readonly asked: Array<Asked<S>> = []

  keep(id: string, session: S, url: string): void {
    this.ended.set(id, { session, url })
    if (this.ended.size > KEPT_MAX) this.ended.delete(this.ended.keys().next().value!)
  }

  /** The row was removed: one asked again that begins after that is a download like any other, with a row of its own. */
  forget(id: string): void {
    this.ended.delete(id)
    this.asked.find((waiting) => waiting.id === id)?.settle(false)
  }

  /** The private window closed: nothing of what it downloaded is kept. */
  forgetSession(session: S): void {
    for (const [id, one] of this.ended) if (one.session === session) this.ended.delete(id)
    for (const one of this.asked.filter((waiting) => waiting.session === session)) one.settle(false)
  }

  /** Asks again for a download. True once it has begun; false when it cannot be asked, or when the server gives nothing in time. */
  ask(id: string): Promise<boolean> {
    const one = this.ended.get(id)
    if (!one) return Promise.resolve(false)
    // A second click while the first is on its way asks for nothing more.
    if (this.asked.some((waiting) => waiting.id === id)) return Promise.resolve(true)
    return new Promise((resolve) => {
      const waiting: Asked<S> = {
        ...one,
        id,
        settle: (began) => {
          clearTimeout(timer)
          const at = this.asked.indexOf(waiting)
          if (at >= 0) this.asked.splice(at, 1)
          resolve(began)
        }
      }
      const timer = setTimeout(() => waiting.settle(false), RETRY_WAIT_MS)
      this.asked.push(waiting)
      one.session.downloadURL(one.url)
    })
  }

  /** The id of the download that begins, when it is one that was asked again: it keeps its row. A page behind it (`source`) means a click of its own. */
  take(session: S, source: object | null | undefined, urls: readonly string[]): string | null {
    if (source != null) return null
    const waiting = this.asked.find((one) => one.session === session && isRequestedDownload(one.url, urls))
    if (!waiting) return null
    this.ended.delete(waiting.id)
    waiting.settle(true)
    return waiting.id
  }
}
