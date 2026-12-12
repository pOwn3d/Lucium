// The strip under the page of a local site: its full address, port included, and four buttons (developer tools, reload without the
// cache, erase the site's data, copy the address). Pure: the shell takes the strip's room off the page and the interface draws it from the same rule.
//
// The detection is for the strip only. It never lets a certificate through: that stays with the sites the user put in Developer Mode
// by hand (⌃D, `developerHosts`, developer-mode.ts), which show the strip too.

import { isDeveloperUrl } from './developer-mode'
import type { Settings, SplitView, TabItem, TabRuntime } from './model'

/** Height of the strip and the space between the page card and it, in CSS pixels of the interface. */
export const LOCAL_STRIP_HEIGHT = 32
export const LOCAL_STRIP_GAP = 6

/** The address of a page as a URL, when it is a web page (`http` or `https`). */
function webUrl(address: string | null | undefined): URL | null {
  if (!address || !URL.canParse(address)) return null
  const url = new URL(address)
  return url.protocol === 'http:' || url.protocol === 'https:' ? url : null
}

/**
 * Whether a page is on a site that is local by its name: `localhost`, `127.0.0.1`, `::1`, or a name under `.local` or `.test`. The host is
 * the one the URL parser reads, never a piece of the text: `localhost.example.com` and `http://localhost@example.com/` are not local.
 */
export function isLocalSiteUrl(address: string | null | undefined): boolean {
  const url = webUrl(address)
  if (!url) return false
  const host = url.hostname.replace(/\.$/, '')
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.local') || host.endsWith('.test')
}

export interface LocalStripInput {
  /** The setting `localSiteStrip`. */
  enabled: boolean
  /** The address of the page on screen. */
  url: string | null | undefined
  /** The sites added by hand (Developer Mode, ⌃D). */
  developerHosts: readonly string[]
}

/** Whether a page gets the strip. Switched off, nothing else is looked at. */
export function localStripShown({ enabled, url, developerHosts }: LocalStripInput): boolean {
  if (!enabled) return false
  return isLocalSiteUrl(url) || (webUrl(url) !== null && isDeveloperUrl(url, developerHosts))
}

export interface LocalStripScreen {
  settings: Pick<Settings, 'localSiteStrip' | 'developerHosts'>
  splits: readonly Pick<SplitView, 'tabIds'>[]
  /** The tab on screen. */
  tab: Pick<TabItem, 'id' | 'url'>
  runtime: Pick<TabRuntime, 'floating' | 'callOut'> | undefined
}

/**
 * Whether the window has a strip under this tab: the one rule of the layout, of the interface and of the door of its buttons. None in a split
 * view, nor while the page is away in the floating video window or in the call mini window.
 */
export function localStripPresent({ settings, splits, tab, runtime }: LocalStripScreen): boolean {
  if (splits.some((split) => split.tabIds.includes(tab.id))) return false
  if (runtime?.floating === true || runtime?.callOut !== undefined) return false
  return localStripShown({ enabled: settings.localSiteStrip, url: tab.url, developerHosts: settings.developerHosts })
}

/** The address as the strip writes it: whole, port and path included, without a name or a password typed before the host. */
export function localStripAddress(address: string): string {
  const url = webUrl(address)
  if (!url || (!url.username && !url.password)) return address
  url.username = ''
  url.password = ''
  return url.href
}

/** The page card once the strip has taken its room at the foot; `scale` is the zoom of the interface (1 at 100 %). */
export function stageAboveStrip<T extends { height: number }>(stage: T, scale: number): T {
  return { ...stage, height: Math.max(0, stage.height - Math.round((LOCAL_STRIP_HEIGHT + LOCAL_STRIP_GAP) * scale)) }
}

/** What the four buttons ask for. */
export const LOCAL_SITE_ACTIONS = ['dev-tools', 'reload', 'clear-data', 'copy-address'] as const
export type LocalSiteAction = (typeof LOCAL_SITE_ACTIONS)[number]

export const isLocalSiteAction = (value: unknown): value is LocalSiteAction => (LOCAL_SITE_ACTIONS as readonly unknown[]).includes(value)
