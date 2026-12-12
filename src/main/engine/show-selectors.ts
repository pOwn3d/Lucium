// The watch of one tab for the `css` conditions of `declarativeContent`: the script of shared/declarative-content-watch.ts in an isolated world, asked
// again each time it answers, and started over in each new document. No Electron here: the contents are given by the engine.

import { watchSelectorsInPage } from '@shared/declarative-content-watch'

/** The isolated world the watch runs in, away from the other worlds of the application. */
export const SHOW_SELECTORS_WORLD = 4_200_113

export interface WatchedContents {
  getURL(): string
  isDestroyed(): boolean
  executeJavaScriptInIsolatedWorld(world: number, scripts: Array<{ code: string }>): Promise<unknown>
  on(event: 'did-navigate' | 'dom-ready', listener: () => void): unknown
  removeListener(event: 'did-navigate' | 'dom-ready', listener: () => void): unknown
}

/**
 * Tells `listener` which of the `selectors` find a displayed element in the page of web of `contents`, each time that changes; nothing is told while
 * none does. Returns what ends the watch.
 */
export function watchSelectors(contents: WatchedContents, selectors: readonly string[], listener: (found: string[]) => void): () => void {
  let turn = 0
  let told = '[]'
  const tell = (found: string[]): void => {
    const text = JSON.stringify(found)
    if (text === told) return
    told = text
    listener(found)
  }
  const run = async (): Promise<void> => {
    const mine = ++turn
    let previous: string[] | null = null
    while (mine === turn && !contents.isDestroyed() && /^https?:/i.test(contents.getURL())) {
      const answer: unknown = await contents.executeJavaScriptInIsolatedWorld(SHOW_SELECTORS_WORLD, [{ code: `(${watchSelectorsInPage})(${JSON.stringify(selectors)}, ${JSON.stringify(previous)})` }])
      if (mine !== turn || !Array.isArray(answer)) return
      previous = selectors.filter((selector) => answer.includes(selector))
      tell(previous)
    }
  }
  const start = (): void => {
    run().catch((error: unknown) => {
      console.warn('[extensions] a page could not be watched for declarativeContent:', error instanceof Error ? error.message : String(error))
      tell([])
    })
  }
  // A new document: what the last one showed says nothing about it.
  const left = (): void => {
    tell([])
    start()
  }
  contents.on('did-navigate', left)
  contents.on('dom-ready', start)
  start()
  return () => {
    turn++
    contents.removeListener('did-navigate', left)
    contents.removeListener('dom-ready', start)
  }
}
