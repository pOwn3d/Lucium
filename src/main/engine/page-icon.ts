// The icon a loaded page shows, from what Electron announces of it (`page-favicon-updated`). One address is that icon. Several come sorted by
// address, so the links of the page are read and one is chosen (`pickPageIcon`, shared/favicon.ts).

import { PAGE_ICON_LINKS_SCRIPT, pickPageIcon } from '@shared/favicon'

/** A page that does not answer within this long (hung, gone) gets the first address announced. */
export const PAGE_ICON_TIMEOUT_MS = 2000

/**
 * Tells `show` the icon of each announcement, the last one only: an answer that comes after a newer announcement is dropped. `read` runs a
 * script in the top document of the page, at once (`webContents.executeJavaScript` would wait for the end of the load).
 */
export function pageIconChooser(deps: { read(script: string): Promise<unknown>; show(faviconUrl: string): void; warn(what: string, error: unknown): void }): (announced: readonly string[]) => void {
  let latest = 0
  const choose = async (announced: readonly string[]): Promise<string | undefined> => {
    let timer: NodeJS.Timeout | undefined
    const silence = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('no answer')), PAGE_ICON_TIMEOUT_MS)
    })
    try {
      return pickPageIcon(announced, await Promise.race([deps.read(PAGE_ICON_LINKS_SCRIPT), silence]))
    } catch (error) {
      deps.warn('cannot read the icon links of the page, so the first address announced is taken', error)
      return announced[0]
    } finally {
      clearTimeout(timer)
    }
  }
  return (announced) => {
    const mine = ++latest
    // One address leaves nothing to choose: it is told at once, without a script in the page.
    if (announced.length < 2) {
      if (announced[0]) deps.show(announced[0])
      return
    }
    void choose(announced).then((faviconUrl) => {
      if (mine === latest && faviconUrl) deps.show(faviconUrl)
    })
  }
}
