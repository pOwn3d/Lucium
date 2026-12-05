// Electron side of @shared/extension-window-open: answers `window.open` in a window of an extension that is not a tab. Without an answer Electron makes a
// window of its own for it. The side panel and the options page are pages of the engine, and answered like them (electron-page.ts).
// It also keeps the main frame of the popup and of the relay page on the extension's pages: neither shows where it is.

// Typed against the part of Electron's WebContents it uses, as user-input.ts.

import { schemeOf } from '@shared/external-links'
import { extensionNavigationOf, planExtensionOpen } from '@shared/extension-window-open'

export interface ExtensionOpener {
  /** What the log calls the window that asked. */
  from: string
  extensionId: () => string
  /** Whether a click explains the opening; it is used up. */
  gesture: () => boolean
  openTab: (url: string, active: boolean) => Promise<unknown>
  /** The tab that was allowed could not be opened. */
  failed: () => void
}

export interface OpeningContents {
  readonly mainFrame: { readonly framesInSubtree: ReadonlyArray<{ readonly origin: string }> }
  setWindowOpenHandler(handler: (details: { url: string; disposition: string }) => { action: 'deny' }): void
}

/** What Electron says of a navigation the page starts (`will-navigate`, `will-frame-navigate`) or a server redirects (`will-redirect`). */
interface Navigation {
  readonly url: string
  readonly isMainFrame: boolean
  preventDefault(): void
}

export interface NavigatingContents {
  on(event: 'will-navigate', listener: (navigation: Navigation) => void): unknown
  on(event: 'will-redirect', listener: (navigation: Navigation) => void): unknown
  on(event: 'will-frame-navigate', listener: (navigation: Navigation) => void): unknown
}

/** The origin of every document in the window; none when a frame cannot be read, which refuses what depends on it. */
function originsOf(contents: OpeningContents, from: string): string[] {
  try {
    return contents.mainFrame.framesInSubtree.map((frame) => frame.origin)
  } catch (error) {
    console.warn(`[extensions] cannot read the frames of ${from}:`, error instanceof Error ? error.message : String(error))
    return []
  }
}

/** Set it before the page can run: it is the only answer these web contents have. */
export function guardExtensionWindows(contents: OpeningContents, opener: ExtensionOpener): void {
  contents.setWindowOpenHandler(({ url, disposition }) => {
    const plan = planExtensionOpen({ url, disposition, extensionId: opener.extensionId(), origins: () => originsOf(contents, opener.from) }, opener.gesture)
    // Never the address in the log: it may carry a token.
    if (plan.kind === 'deny') console.warn(`[extensions] refused ${plan.why}, from ${opener.from}`)
    else openAllowed(opener, plan)
    return { action: 'deny' }
  })
}

function openAllowed(opener: ExtensionOpener, tab: { url: string; active: boolean }): void {
  void opener.openTab(tab.url, tab.active).catch((error: unknown) => {
    console.warn(`[extensions] cannot open the tab asked by ${opener.from}:`, error instanceof Error ? error.message : String(error))
    opener.failed()
  })
}

/**
 * Stops the main frame from leaving the extension. The frames inside are left alone: the sign-in, captcha and payment frames of a popup go from web
 * page to web page. `loadURL`, which makes the first load, fires none of these events but a redirect.
 */
function keepOnExtensionPages(contents: NavigatingContents, rules: { from: string; extensionId: () => string; externalLinks: boolean; refused?: (url: string) => void }): void {
  const keep = (navigation: Navigation): void => {
    if (!navigation.isMainFrame) return
    const kind = extensionNavigationOf(navigation.url, rules.extensionId())
    if (kind === 'stay' || (kind === 'external' && rules.externalLinks)) return
    navigation.preventDefault()
    console.warn(`[extensions] kept ${rules.from} from going to ${schemeOf(navigation.url)}`)
    rules.refused?.(navigation.url)
  }
  contents.on('will-navigate', keep)
  contents.on('will-redirect', keep)
  contents.on('will-frame-navigate', keep)
}

/**
 * The popup of an icon stays on its extension. A web address it would have gone to opens in a tab, by the rule of its `window.open` (a click, used
 * up). A mail or application link goes on to Chromium as before.
 */
export function keepPopupOnExtension(contents: NavigatingContents, opener: ExtensionOpener): void {
  keepOnExtensionPages(contents, {
    from: opener.from,
    extensionId: opener.extensionId,
    externalLinks: true,
    refused: (url) => {
      // Only a web address comes out as a tab here: the extension's own pages were let through above, and the rest is refused without using the click.
      const plan = planExtensionOpen({ url, extensionId: opener.extensionId(), origins: () => [] }, opener.gesture)
      if (plan.kind === 'tab') openAllowed(opener, plan)
    }
  })
}

/** The relay page is hidden and nobody clicks in it: it goes nowhere but the extension, hands no link to the system and opens nothing. */
export function guardRelayPage(contents: NavigatingContents & Pick<OpeningContents, 'setWindowOpenHandler'>, extensionId: string): void {
  const from = 'the relay page of an extension'
  contents.setWindowOpenHandler(({ url }) => {
    console.warn(`[extensions] refused a window.open to ${schemeOf(url)}, from ${from}`)
    return { action: 'deny' }
  })
  keepOnExtensionPages(contents, { from, extensionId: () => extensionId, externalLinks: false })
}
