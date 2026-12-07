// Where the other browsers keep their data, per system. macOS is what the importers always did (`~/Library/Application Support/<support>`,
// with `support` from shared/import-sources.ts). The Windows and Linux folders come from what their publishers document or build; they were
// NOT looked at on a real machine (docs/plateformes.md): a wrong folder only means a browser that is not offered.
//
// Paths are built with `path.win32` or `path.posix` of the system asked for, not of the machine running the code, so a test can play any of them.

import { posix, win32 } from 'node:path'
import { PLATFORM_FACTS, type PlatformId } from '@shared/platform'

/** What the folders are made from. Windows names them in environment variables (`LOCALAPPDATA`, `APPDATA`), Linux may move `~/.config` (`XDG_CONFIG_HOME`). */
export interface PathEnv {
  home: string
  localAppData?: string
  appData?: string
  xdgConfigHome?: string
}

/** What is needed of an import source to find its folder: its identifier, and the macOS folder name under Application Support. */
export interface SourceFolder {
  id: string
  support?: string
}

/** The folder name under the base of the system, per source of the chromium family. Arc and Safari are macOS only. */
const CHROMIUM_FAMILY: Readonly<Record<string, { win32: string; linux: string }>> = {
  chrome: { win32: 'Google\\Chrome\\User Data', linux: 'google-chrome' },
  'chrome-beta': { win32: 'Google\\Chrome Beta\\User Data', linux: 'google-chrome-beta' },
  // Windows names the Canary folder "SxS" (side by side).
  'chrome-canary': { win32: 'Google\\Chrome SxS\\User Data', linux: 'google-chrome-canary' },
  brave: { win32: 'BraveSoftware\\Brave-Browser\\User Data', linux: 'BraveSoftware/Brave-Browser' },
  'brave-beta': { win32: 'BraveSoftware\\Brave-Browser-Beta\\User Data', linux: 'BraveSoftware/Brave-Browser-Beta' },
  'brave-nightly': { win32: 'BraveSoftware\\Brave-Browser-Nightly\\User Data', linux: 'BraveSoftware/Brave-Browser-Nightly' },
  edge: { win32: 'Microsoft\\Edge\\User Data', linux: 'microsoft-edge' },
  'edge-beta': { win32: 'Microsoft\\Edge Beta\\User Data', linux: 'microsoft-edge-beta' },
  'edge-dev': { win32: 'Microsoft\\Edge Dev\\User Data', linux: 'microsoft-edge-dev' },
  'edge-canary': { win32: 'Microsoft\\Edge SxS\\User Data', linux: 'microsoft-edge-canary' },
  vivaldi: { win32: 'Vivaldi\\User Data', linux: 'vivaldi' },
  chromium: { win32: 'Chromium\\User Data', linux: 'chromium' }
}

/**
 * Firefox and its forks. Windows: under APPDATA. Linux: `home` is relative to the home folder, `config` to XDG_CONFIG_HOME; the home one comes
 * first because those browsers keep using it when it is already there.
 */
const GECKO_FAMILY: Readonly<Record<string, { win32: string; home: string; config?: string }>> = {
  firefox: { win32: 'Mozilla\\Firefox\\Profiles', home: '.mozilla/firefox' },
  zen: { win32: 'zen\\Profiles', home: '.zen', config: 'zen' },
  librewolf: { win32: 'librewolf\\Profiles', home: '.librewolf', config: 'librewolf/librewolf' },
  waterfox: { win32: 'Waterfox\\Profiles', home: '.waterfox' },
  floorp: { win32: 'Floorp\\Profiles', home: '.floorp', config: 'floorp' }
}

/**
 * Linux, installed as a snap or a flatpak, relative to the home folder. Snap: `~/snap/<name>/common` holds what the browser writes; flatpak: `~/.var/app/<id>`.
 * The flatpak identifiers are the ones Flathub publishes (LibreWolf's folder: its own FAQ); they were not checked on a real machine (docs/plateformes.md).
 */
const LINUX_SANDBOXED: Readonly<Record<string, readonly string[]>> = {
  firefox: ['snap/firefox/common/.mozilla/firefox', '.var/app/org.mozilla.firefox/.mozilla/firefox'],
  chromium: ['snap/chromium/common/chromium', '.var/app/org.chromium.Chromium/config/chromium'],
  brave: ['.var/app/com.brave.Browser/config/BraveSoftware/Brave-Browser'],
  librewolf: ['.var/app/io.gitlab.librewolf-community/.librewolf']
}

/** Whether this system offers to import from this source at all. */
export function importAvailable(sourceId: string, platform: PlatformId = 'darwin'): boolean {
  const facts = PLATFORM_FACTS[platform]
  if (sourceId === 'safari') return facts.importSafari
  if (sourceId === 'arc') return facts.importArc
  return true
}

/**
 * The folders that may hold the profiles of a browser (`Local State`, `Default/`, `Profile 1/`; for Firefox the `<random>.<name>` profile folders), in the
 * order of preference, or none when this system does not have that browser's data in a place the application knows. On Linux, a browser installed
 * as a snap or a flatpak keeps its data under `~/snap` or `~/.var/app`: those folders come after the ordinary one. Safari's folder is `~/Library/Safari`
 * and does not come here.
 */
export function browserDataDirs(source: SourceFolder, platform: PlatformId, env: PathEnv): string[] {
  if (!importAvailable(source.id, platform)) return []
  if (platform === 'darwin') return [posix.join(env.home, 'Library/Application Support', source.support ?? '')]
  const gecko = GECKO_FAMILY[source.id]
  if (platform === 'win32') {
    if (gecko) return [win32.join(env.appData ?? win32.join(env.home, 'AppData', 'Roaming'), gecko.win32)]
    const name = CHROMIUM_FAMILY[source.id]?.win32
    return name ? [win32.join(env.localAppData ?? win32.join(env.home, 'AppData', 'Local'), name)] : []
  }
  const config = env.xdgConfigHome || posix.join(env.home, '.config')
  const chromium = CHROMIUM_FAMILY[source.id]?.linux
  const native = gecko
    ? [posix.join(env.home, gecko.home), ...(gecko.config ? [posix.join(config, gecko.config)] : [])]
    : chromium ? [posix.join(config, chromium)] : []
  if (native.length === 0) return []
  return [...native, ...(LINUX_SANDBOXED[source.id] ?? []).map((relative) => posix.join(env.home, relative))]
}

/** The first folder of `browserDataDirs` that `exists` says is there, else the first one, else null: what the import looks in. */
export function browserDataDir(source: SourceFolder, platform: PlatformId, env: PathEnv, exists: (dir: string) => boolean = () => false): string | null {
  const dirs = browserDataDirs(source, platform, env)
  return dirs.find(exists) ?? dirs[0] ?? null
}
