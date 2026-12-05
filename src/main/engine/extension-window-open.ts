// Electron side of @shared/extension-window-open: answers `window.open` in a window of an extension that is not a tab. Without an answer Electron makes a
// window of its own for it. The side panel and the options page are pages of the engine, and answered like them (electron-page.ts).

// Typed against the part of Electron's WebContents it uses, as user-input.ts.

import { planExtensionOpen } from '@shared/extension-window-open'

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
    else {
      void opener.openTab(plan.url, plan.active).catch((error: unknown) => {
        console.warn(`[extensions] cannot open the tab asked by ${opener.from}:`, error instanceof Error ? error.message : String(error))
        opener.failed()
      })
    }
    return { action: 'deny' }
  })
}
