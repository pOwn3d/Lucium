// The names of the browsers installed on this Linux system, as their `.desktop` files give them: the counterpart of app-names.ts (macOS).
// Lucium writes no other browser's name itself; a browser with no readable entry keeps the generic label of shared/import-sources.ts.

import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { desktopEntryName } from '@shared/desktop-entry'
import { APP_NAME_MAX, type AppName } from './app-names'

/** Biggest `.desktop` file read: the real ones weigh a few tens of kilobytes, translations included. */
export const MAX_DESKTOP_FILE_BYTES = 256 * 1024

/** The file names each browser (import source id) is installed under: distribution or vendor package, then snap and flatpak. */
export const DESKTOP_FILES: Readonly<Record<string, readonly string[]>> = {
  chrome: ['google-chrome.desktop'],
  edge: ['microsoft-edge.desktop'],
  firefox: ['firefox.desktop', 'firefox_firefox.desktop', 'org.mozilla.firefox.desktop'],
  brave: ['brave-browser.desktop', 'com.brave.Browser.desktop'],
  vivaldi: ['vivaldi-stable.desktop'],
  chromium: ['chromium.desktop', 'chromium-browser.desktop', 'chromium_chromium.desktop', 'org.chromium.Chromium.desktop'],
  // The pre-release channels and the forks: the names of their packages, not all seen on a real machine.
  'chrome-beta': ['google-chrome-beta.desktop'],
  'chrome-canary': ['google-chrome-canary.desktop'],
  'brave-beta': ['brave-browser-beta.desktop'],
  'brave-nightly': ['brave-browser-nightly.desktop'],
  'edge-beta': ['microsoft-edge-beta.desktop'],
  'edge-dev': ['microsoft-edge-dev.desktop'],
  'edge-canary': ['microsoft-edge-canary.desktop'],
  zen: ['zen.desktop', 'zen-browser.desktop', 'app.zen_browser.zen.desktop'],
  librewolf: ['librewolf.desktop', 'io.gitlab.librewolf-community.desktop'],
  waterfox: ['waterfox.desktop', 'net.waterfox.waterfox.desktop'],
  floorp: ['floorp.desktop', 'one.ablaze.floorp.desktop']
}

/** Where the system keeps the entries, the person's own first (XDG precedence), then the system's, flatpak and snap. */
export const desktopFolders = (home: string): string[] => [
  join(home, '.local/share/applications'),
  join(home, '.local/share/flatpak/exports/share/applications'),
  '/usr/local/share/applications',
  '/usr/share/applications',
  '/var/lib/flatpak/exports/share/applications',
  '/var/lib/snapd/desktop/applications'
]

/** The name one entry gives, or null. A file that is not there is the ordinary case; any other refusal is logged. */
function nameIn(path: string): string | null {
  try {
    const info = statSync(path)
    // A pipe or a device reports a size of zero, and reading it never ends.
    if (!info.isFile() || info.size > MAX_DESKTOP_FILE_BYTES) {
      console.warn(`[import] ${path} not read: not a regular file of at most ${MAX_DESKTOP_FILE_BYTES} bytes`)
      return null
    }
    return desktopEntryName(readFileSync(path, 'utf8'), APP_NAME_MAX)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`[import] cannot read ${path}:`, error)
    return null
  }
}

/** Source id → name of the application and the entry that gives it, for those of `ids` that have a usable entry in one of these folders. */
export function desktopApps(folders: readonly string[], ids: readonly string[]): Map<string, AppName & { path: string }> {
  const apps = new Map<string, AppName & { path: string }>()
  for (const id of ids) {
    for (const path of folders.flatMap((folder) => (DESKTOP_FILES[id] ?? []).map((file) => join(folder, file)))) {
      const name = nameIn(path)
      if (name === null) continue
      apps.set(id, { display: name, short: name, path })
      break
    }
  }
  return apps
}

/** Source id → name, for those of `ids` that have a usable entry in one of these folders. */
export function desktopAppNames(folders: readonly string[], ids: readonly string[]): Map<string, AppName> {
  return new Map([...desktopApps(folders, ids)].map(([id, { display, short }]) => [id, { display, short }]))
}
