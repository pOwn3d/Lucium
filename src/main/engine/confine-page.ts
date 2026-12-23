// Holds a page to the addresses it is made for: a link or a redirect of the main frame that leaves them is stopped there and handed back.

import type { PageConfine } from './port-engine'

interface Navigation {
  url: string
  isMainFrame: boolean
  preventDefault(): void
}

/** What of a web contents is used here. */
interface Navigates {
  on(event: 'will-navigate' | 'will-redirect', listener: (event: Navigation) => void): unknown
}

export function confinePage(contents: Navigates, confine: PageConfine): void {
  const hold = (event: Navigation): void => {
    if (!event.isMainFrame || confine.allows(event.url)) return
    event.preventDefault()
    confine.left(event.url)
  }
  contents.on('will-navigate', hold)
  contents.on('will-redirect', hold)
}
