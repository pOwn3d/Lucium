// The copies of the icons of sites the interface draws (shared/site-icon.ts). The interface asks for no site: it asks here, by the address the
// page declared, and gets the copy made of it. A copy is downloaded when a page of this run shows the icon, through the session of its profile: the
// request passes the blocker of that profile and has its cookies, as the picture would if the page loaded it: the site learns nothing the visit of
// the tab does not tell it. For a tab not loaded yet (asleep, restored), a favourite or a bookmark, no site is asked anything: the icon is the copy
// kept on the disk by an earlier run (site-icon-store.ts), or what the cache of the profile holds, else the interface draws a letter. Nothing is downloaded for an address nobody is known to show: an icon is one a page of this run declared
// (`declare`), or one the state names (`owner`), never one the interface merely asks for.
//
// A copy lives in memory and in a file of the profile: erasing the profile's data, or the site's, erases it. What comes
// back is bounded in size and must be a picture (`acceptIcon`); it is served under the type its bytes are, never the one the site gave.
//
// No Electron here: the session is a function handed in, so the rules are tested against a fake one. The engine gives the real one.

import { setBounded } from '@shared/bounded'
import { FAVICON_FILE_MAX, acceptIcon, iconAllowedFor } from '@shared/favicon'
import type { SiteIconStore } from './site-icon-store'
import { ICON_REDIRECTS_MAX, iconAddressOf, iconCredentials, mayStandFor, servedIconType, type SiteIconOwner } from '@shared/site-icon'

export interface SiteIconLimits {
  /** Copies kept; the least lately asked go first. */
  copies: number
  /** The bytes of all the copies together. */
  bytes: number
  /** Icons remembered as declared by a page of this run. */
  declared: number
  /** Addresses remembered as having given nothing. */
  failures: number
  /** An address that gave nothing is asked again after this long. */
  retryAfterMs: number
  /** One download. */
  timeoutMs: number
  /** Downloads at the same time: a window restored with hundreds of tabs asks for all their icons at once. */
  concurrency: number
  /** A copy older than this is asked again when a page shows its icon (never before): a site that changes its icon at the same address is followed. */
  refreshAfterMs: number
  /** Downloads waiting for their turn; past it an icon is simply not drawn this time. */
  waiting: number
}

export const SITE_ICON_LIMITS: SiteIconLimits = { copies: 512, bytes: 32 * 1024 * 1024, declared: 2000, failures: 2000, retryAfterMs: 10 * 60_000, timeoutMs: 8000, concurrency: 6, refreshAfterMs: 7 * 86_400_000, waiting: 600 }

export interface SiteIconDeps {
  /** A GET through the session of the profile, with the cookies only when `credentials` is 'include'. With `cacheOnly` the network is not used: it rejects when the cache of the profile has no answer. It never follows a redirection (the copies judge each hop). It rejects when the signal aborts. */
  fetch(profileId: string, url: string, signal: AbortSignal, credentials: 'include' | 'omit', cacheOnly: boolean): Promise<Response>
  /** The copies kept from one run to the next; without it they live in memory only. */
  disk?: Pick<SiteIconStore, 'read' | 'write' | 'erase' | 'keepOnly'>
  /** Whether the blocker of the profile's pages would stop this picture on that page. */
  blocked(iconUrl: string, pageUrl: string): boolean
  /** Who the state says shows the icon (a tab restored and not loaded yet, a favourite, a bookmark), or null; with a profile, who of that profile does. */
  owner(iconUrl: string, profileId?: string): SiteIconOwner | null
  /** A line for the log. It never holds an address: the log would otherwise list the sites of the tabs. */
  warn(line: string): void
  /** An icon refused without cookies is now shown by its page: an interface that drew a letter for it may ask again. */
  askAgain?(): void
  now?(): number
  limits?: Partial<SiteIconLimits>
}

interface Copy {
  /** A buffer of its own: the caller's may be a view of something larger, or change afterwards. */
  bytes: Uint8Array<ArrayBuffer>
  type: string
  savedAt: number
  /** On the disk too. A lookup hands its bytes over before the state names the icon: the file is written once a row asks for it. */
  saved: boolean
}

const errorName = (error: unknown): string => (error instanceof Error ? error.name : 'Error')

/** Reads a body up to `max` bytes; null when it is longer (by the length the server declares, then chunk by chunk: the rest is never downloaded). */
async function readBounded(response: Response, max: number): Promise<Uint8Array | null> {
  const declared = Number(response.headers.get('content-length') ?? '')
  if (declared > max || !response.body) {
    await response.body?.cancel()
    return declared > max ? null : new Uint8Array(0)
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.length
    if (size > max) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } as const

export class SiteIconCopies {
  private readonly limits: SiteIconLimits
  private readonly now: () => number
  private readonly copies = new Map<string, Copy>()
  private held = 0
  /** Counts the erasures: what was read before one is not kept after it. */
  private erasures = 0
  private readonly declared = new Map<string, SiteIconOwner>()
  private readonly failed = new Map<string, number>()
  /** Addresses that gave nothing while asked without cookies: the interface draws a letter for them until a page shows them. */
  private readonly refused = new Map<string, true>()
  private readonly running = new Map<string, Promise<Copy | null>>()
  private active = 0
  private readonly queue: Array<() => void> = []

  constructor(private readonly deps: SiteIconDeps) {
    this.limits = { ...SITE_ICON_LIMITS, ...deps.limits }
    this.now = deps.now ?? Date.now
  }

  /** A page of this run declared this icon (already judged by the blocker of the page, declared-icon.ts): it may be downloaded for that page. */
  declare(iconUrl: string, owner: SiteIconOwner): void {
    if (!isIconAddress(iconUrl)) return
    setBounded(this.declared, iconUrl, owner, this.limits.declared)
    const held = this.copies.get(iconUrl)
    if (held && this.isOld(held)) {
      // Drawn from an old file while the tab slept: asked again now that its page is loaded, for the next time a row is drawn.
      this.drop(iconUrl)
      void this.copyOf(iconUrl)
    }
    // Nothing was found while only the state named it, and no site was asked: the page shows it now, so it is asked.
    if (!this.refused.delete(iconUrl)) return
    this.failed.delete(iconUrl)
    this.deps.askAgain?.()
  }

  /**
   * Bytes already downloaded for this icon by a lookup of the application (the search for the icon of a site that never loaded): they are
   * the copy, and no second request is made. Refused, with nothing kept, when they are not a picture an icon may be.
   */
  keep(iconUrl: string, bytes: Uint8Array, contentType: string | null): boolean {
    if (!isIconAddress(iconUrl)) return false
    return this.store(iconUrl, bytes, contentType) !== null
  }

  /** The answer to a request of the interface: the copy, or 404 when there is none to give. */
  async serve(request: string): Promise<Response> {
    const address = iconAddressOf(request)
    if (address === null) return new Response(null, { status: 400, headers: HEADERS })
    const copy = await this.copyOf(address)
    if (copy === null) return new Response(null, { status: 404, headers: HEADERS })
    return new Response(copy.bytes, { status: 200, headers: { ...HEADERS, 'content-type': copy.type, 'content-length': String(copy.bytes.length) } })
  }

  /**
   * Forgets what was copied: data were erased, and what was copied from the sites goes with them. What the pages of this run declared stays: they
   * are still on screen, and their icon is asked again as they would ask it. Except for a deleted profile: nothing is asked through its session again.
   * The memory is emptied at once and whole; of the files of the profile, all go, or those on the hosts that `goes` when it is given. Rejects when a file stays.
   */
  async clear(profileId?: string, erased: { deleted?: boolean; goes?: (host: string) => boolean } = {}): Promise<void> {
    this.forgetMemory()
    if (erased.deleted) for (const [iconUrl, owner] of this.declared) if (owner.profileId === profileId) this.declared.delete(iconUrl)
    if (profileId !== undefined) await this.deps.disk?.erase(profileId, erased.goes)
  }

  /**
   * History was forgotten, and the files of a profile say which sites were visited: they go, but for those something of the profile still shows
   * (a tab, a favourite, a bookmark), which the state names anyway. Such a copy is kept under the host of what shows it, so that the forgotten page
   * it was copied from is no longer named. With `before` (the automatic purge), those saved since then stay as they are.
   */
  async forgetHistory(profileId: string, before?: number): Promise<void> {
    this.forgetMemory()
    await this.deps.disk?.keepOnly(profileId, (saved) => {
      if (before !== undefined && saved.savedAt >= before) return saved.pageHost
      const page = this.ownerInState(saved.address, profileId)?.pageUrl
      return page !== undefined && URL.canParse(page) ? new URL(page).host : null
    })
  }

  private forgetMemory(): void {
    this.copies.clear()
    this.held = 0
    this.erasures += 1
    this.failed.clear()
  }

  stats(): { copies: number; bytes: number; declared: number; failed: number; running: number; waiting: number } {
    return { copies: this.copies.size, bytes: this.held, declared: this.declared.size, failed: this.failed.size, running: this.running.size, waiting: this.queue.length }
  }

  private copyOf(address: string): Promise<Copy | null> {
    const known = this.copies.get(address)
    if (known) {
      // Asked again: it is the newest, and the last to go.
      this.copies.delete(address)
      this.copies.set(address, known)
      if (!known.saved) this.save(address, known)
      return Promise.resolve(known)
    }
    const running = this.running.get(address)
    if (running) return running
    const failedAt = this.failed.get(address)
    if (failedAt !== undefined) {
      if (this.now() - failedAt < this.limits.retryAfterMs) return Promise.resolve(null)
      this.failed.delete(address)
    }
    const owner = this.declared.get(address) ?? this.ownerInState(address)
    // Nobody shows it: nothing is asked, and nothing is remembered either (the state may name it a moment later).
    if (owner === null) return Promise.resolve(null)
    const job = this.obtain(address, owner).finally(() => this.running.delete(address))
    this.running.set(address, job)
    return job
  }

  /** The copy on the disk; else, or when it is old and a page shows the icon, a new one. An old copy is better than none. */
  private async obtain(address: string, owner: SiteIconOwner): Promise<Copy | null> {
    const disk = this.deps.disk
    if (!disk) return this.download(address, owner)
    const erasures = this.erasures
    const file = await disk.read(owner.profileId, address)
    const kept = file !== null && erasures === this.erasures ? this.pictureOf(file.bytes, null, file.savedAt, true) : null
    if (kept && (!this.isOld(kept) || !this.declared.has(address))) return this.hold(address, kept)
    return (await this.download(address, owner)) ?? (kept && this.hold(address, kept))
  }

  /** Whether a copy is due for a new look. A date to come (the clock was changed) is an old one. */
  private isOld(copy: Copy): boolean {
    const age = this.now() - copy.savedAt
    return age < 0 || age > this.limits.refreshAfterMs
  }

  /** Writes the copy in the profile that shows the icon; nothing while nobody is known to. */
  private save(address: string, copy: Copy): void {
    const owner = this.declared.get(address) ?? this.ownerInState(address)
    if (!this.deps.disk || owner === null || !URL.canParse(owner.pageUrl)) return
    copy.saved = true
    // The store says itself what it could not write.
    void this.deps.disk.write(owner.profileId, { address, pageHost: new URL(owner.pageUrl).host, savedAt: copy.savedAt, bytes: copy.bytes })
  }

  private ownerInState(address: string, profileId?: string): SiteIconOwner | null {
    try {
      return this.deps.owner(address, profileId)
    } catch (error) {
      this.deps.warn(`[icons] the state could not be asked who shows an icon, so it is not downloaded (${errorName(error)})`)
      return null
    }
  }

  private async download(address: string, owner: SiteIconOwner): Promise<Copy | null> {
    // A tab no page of this launch has shown (asleep, restored): the state names its icon, and only the cache of the profile may answer.
    const shown = this.declared.has(address)
    const copy = await this.attempt(address, owner, shown)
    if (copy !== null && copy !== 'later') return copy
    if (!shown) {
      // The page showed it while the cache was looked into: the interface is still waiting, so its site is asked now.
      const declared = this.declared.get(address)
      if (declared) return this.download(address, declared)
      setBounded(this.refused, address, true, this.limits.failures)
    }
    if (copy === null) setBounded(this.failed, address, this.now(), this.limits.failures)
    return null
  }

  /** The copy, null when the address gives none (it is then left alone for a while), or 'later' when it was not asked at all for want of a place. */
  private async attempt(address: string, owner: SiteIconOwner, shown: boolean): Promise<Copy | null | 'later'> {
    if (!(await this.turn())) return 'later'
    const erasures = this.erasures
    try {
      const signal = AbortSignal.timeout(this.limits.timeoutMs)
      let url = address
      for (let hop = 0; ; hop++) {
        if (!this.hopAllowed(url, owner.pageUrl)) return null
        const response = await this.deps.fetch(owner.profileId, url, signal, shown ? iconCredentials(url, owner.pageUrl) : 'omit', !shown)
        if (response.status >= 300 && response.status < 400) {
          await response.body?.cancel()
          const next = response.headers.get('location')
          if (hop >= ICON_REDIRECTS_MAX || next === null || !URL.canParse(next, url)) {
            this.deps.warn(`[icons] an icon redirects too far or without a target, so it is not downloaded`)
            return null
          }
          url = new URL(next, url).href
          continue
        }
        if (!response.ok) {
          await response.body?.cancel()
          return null
        }
        const bytes = await readBounded(response, FAVICON_FILE_MAX)
        // The cache was being read while its data were erased: what it said is erased too.
        if (!shown && erasures !== this.erasures) return null
        if (bytes === null) return null
        const type = response.headers.get('content-type')
        // Asked before an erasure and answered after it: drawn for the row that waits, and kept nowhere.
        return erasures === this.erasures ? this.store(address, bytes, type) : this.pictureOf(bytes, type, this.now(), false)
      }
    } catch (error) {
      // No answer in the cache is the ordinary case of a tab not loaded yet, and nothing failed.
      if (!shown) return null
      // A site that is slow, gone or refused only leaves the letter of the row. The line names the kind of failure, never the address.
      this.deps.warn(`[icons] an icon could not be downloaded (${errorName(error)})`)
      return null
    } finally {
      this.release()
    }
  }

  /**
   * Whether one address of the chain (the icon, then each redirection) may be asked: what a page may have as its icon, whoever named it (never
   * an http picture for an https page), on the public Internet or on the host of the page (never another host of the local network), and
   * not stopped by the blocker of the page. The refusal is logged without the address.
   */
  private hopAllowed(url: string, pageUrl: string): boolean {
    if (!mayStandFor(url, pageUrl)) {
      this.deps.warn('[icons] an icon address is not allowed for its page (a private host or not a web picture), so it is not downloaded')
      return false
    }
    try {
      return !this.deps.blocked(url, pageUrl)
    } catch (error) {
      // No icon costs a letter in a row; an unjudged one would cost a request the blocker may have refused.
      this.deps.warn(`[icons] the blocker failed on an icon, so it is not downloaded (${errorName(error)})`)
      return false
    }
  }

  /** Keeps the bytes as the copy of the address when they are a picture an icon may be, in memory and on the disk. */
  private store(address: string, bytes: Uint8Array, contentType: string | null): Copy | null {
    const copy = this.pictureOf(bytes, contentType, this.now(), false)
    if (copy === null) return null
    this.hold(address, copy)
    this.save(address, copy)
    return copy
  }

  private pictureOf(bytes: Uint8Array, contentType: string | null, savedAt: number, saved: boolean): Copy | null {
    const type = acceptIcon(contentType, bytes) ? servedIconType(bytes) : null
    if (type === null) return null
    const own = new Uint8Array(bytes.length)
    own.set(bytes)
    return { bytes: own, type, savedAt, saved }
  }

  private drop(address: string): void {
    this.held -= this.copies.get(address)?.bytes.length ?? 0
    this.copies.delete(address)
  }

  private hold(address: string, copy: Copy): Copy {
    this.drop(address)
    this.copies.set(address, copy)
    this.held += copy.bytes.length
    while (this.copies.size > this.limits.copies || this.held > this.limits.bytes) {
      const oldest = this.copies.entries().next()
      if (oldest.done || oldest.value[0] === address) break
      this.copies.delete(oldest.value[0])
      this.held -= oldest.value[1].bytes.length
    }
    this.failed.delete(address)
    return copy
  }

  /** Waits for one of the places of the downloads. False when too many already wait. */
  private turn(): Promise<boolean> {
    if (this.active < this.limits.concurrency) {
      this.active++
      return Promise.resolve(true)
    }
    if (this.queue.length >= this.limits.waiting) return Promise.resolve(false)
    return new Promise((resolve) => this.queue.push(() => resolve(true)))
  }

  private release(): void {
    const next = this.queue.shift()
    // The place goes to the next one as it is.
    if (next) next()
    else this.active--
  }
}

/** Whether an icon may have this address at all: a web one, without a login, short enough (what `iconAllowedFor` asks of any page; an http page allows both schemes). */
function isIconAddress(iconUrl: string): boolean {
  return iconAllowedFor(iconUrl, 'http://page.invalid/')
}
