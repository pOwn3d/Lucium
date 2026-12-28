// The stylesheet that hides ads and banners on one page: the rules of its site at once, then (a page's markup is not there at the start, and some of it
// arrives late) the generic rules its classes, ids and links call for, at a few moments after the start. Electron-free: the page, the blocker and the
// clock come in as small ports, so it is tested without a window. A tab, a preview (Glance) and any other page of the window use the same code.

import { cookieBannersMayAct } from '@shared/cookie-choice'
import { adsBlockingOn } from '@shared/blocker'
import type { Settings } from '@shared/model'
import { DOM_HINTS_SCRIPT } from '../blocking/dom-hints'
import type { DomHints } from '../blocking/filter-engine'

/** What the stylesheet needs of a page. */
/** The most names of each kind, and the longest name, taken from a page. */
const HINTS_MAX = 20_000
const HINT_CHARS_MAX = 2_048

/** What the scan answered, as far as it is what was asked: the script runs in the page's own world, which answers what it likes. */
export function domHintsOf(raw: unknown): DomHints | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.length <= HINT_CHARS_MAX).slice(0, HINTS_MAX) : [])
  const { classes, ids, hrefs } = raw as Record<string, unknown>
  return { classes: list(classes), ids: list(ids), hrefs: list(hrefs) }
}

export interface BlockerCssPage {
  applyCss(css: string, slot: 'blocker'): void
  evaluate(js: string): Promise<unknown>
}

export interface BlockerCssDeps {
  settings(): Settings
  blocker: { cosmeticCss(pageUrl: string, settings: Settings, dom?: DomHints, pageId?: string): string }
  /** Milliseconds after the start of a page at which its markup is read again. */
  delays: readonly number[]
  /** Runs `run` after `ms`. Only the tests change it. */
  later?: (run: () => void, ms: number) => void
  /** What is said of a scan that could not run (a page that is navigating away refuses the script). */
  skipped?: (key: string, reason: string) => void
}

export class BlockerCss {
  /** The stylesheet each page was last given: a page that was given nothing and still needs nothing is not touched. */
  private readonly applied = new Map<string, string>()
  /** The scan each page is on: a scan of an older document (or an older setting) does not answer for the newer one. */
  private readonly scans = new Map<string, number>()

  constructor(private readonly deps: BlockerCssDeps) {}

  /** The page loaded a new document: what it was given before is gone with the old one. */
  fresh(key: string): void {
    this.applied.delete(key)
  }

  /** The page is gone. */
  forget(key: string): void {
    this.applied.delete(key)
    this.scans.delete(key)
  }

  /**
   * Hides ads and banners on one page. `urlOf` is the address it shows now (undefined: the page is not there any more), `isCurrent` whether this page is
   * still the one that answers to `key`.
   */
  apply(key: string, page: BlockerCssPage, urlOf: () => string | undefined, isCurrent: () => boolean): void {
    const url = urlOf()
    if (url === undefined) return
    const settings = this.deps.settings()
    const give = (css: string): void => {
      if ((this.applied.get(key) ?? '') === css) return
      this.applied.set(key, css)
      page.applyCss(css, 'blocker')
    }
    give(this.deps.blocker.cosmeticCss(url, settings, undefined, key))
    const generation = (this.scans.get(key) ?? 0) + 1
    this.scans.set(key, generation)
    if (!(adsBlockingOn(settings) && settings.blockCosmetic) && !cookieBannersMayAct(settings)) return
    const scan = async (): Promise<void> => {
      // A page that is navigating away refuses the script: the cosmetic pass is skipped for it, and the journal says so.
      const hints = domHintsOf(
        await page.evaluate(DOM_HINTS_SCRIPT).catch((error: unknown) => {
          this.deps.skipped?.(key, error instanceof Error ? error.message : String(error))
          return undefined
        })
      )
      // The page may have moved on while the script ran, or the options changed.
      if (!hints || this.scans.get(key) !== generation || !isCurrent()) return
      const current = urlOf()
      if (current !== undefined) give(this.deps.blocker.cosmeticCss(current, this.deps.settings(), hints, key))
    }
    const later = this.deps.later ?? ((run, ms) => void setTimeout(run, ms).unref())
    for (const delay of this.deps.delays) later(() => void scan().catch((error: unknown) => this.deps.skipped?.(key, error instanceof Error ? error.message : String(error))), delay)
  }
}
