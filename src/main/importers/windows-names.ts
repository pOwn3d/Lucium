// The names of the browsers installed on this Windows system, as their own executables give them (`ProductName`, else `FileDescription`, of the
// version resource): the counterpart of app-names.ts (macOS) and desktop-names.ts (Linux). Lucium writes no other browser's name itself; a
// browser whose executable cannot be found or read keeps the generic label of shared/import-sources.ts. Where the executables are comes from
// the registry (shared/windows-clients.ts). NOT looked at on a person's machine (docs/plateformes.md).

import { closeSync, openSync, readSync, statSync } from 'node:fs'
import type { HostRegistryKey } from '@shared/native-messaging'
import { importSource } from '@shared/import-sources'
import { versionStrings } from '@shared/pe-version'
import { printable } from '@shared/state-clean'
import { startMenuExecutables } from '@shared/windows-clients'
import { exportRegistryKey } from '../shell/native-messaging-registry'
import { APP_NAME_MAX, type AppName } from './app-names'

/** The person's own installations first, then the machine's, 64 then 32 bit. */
const START_MENU_KEYS: readonly HostRegistryKey[] = [
  { hive: 'HKCU', view: 64, key: 'Software\\Clients\\StartMenuInternet' },
  { hive: 'HKLM', view: 64, key: 'Software\\Clients\\StartMenuInternet' },
  { hive: 'HKLM', view: 32, key: 'Software\\Clients\\StartMenuInternet' }
]

export interface WindowsNamesPorts {
  /** The text of the `reg export` of a key, null when the key is not there. */
  exportKey?: (key: HostRegistryKey) => Promise<string | null>
  /** The file of this machine that stands for a path the registry names (the tests). */
  local?: (path: string) => string
}

/** The name one executable gives, or null with a line in the journal. */
function nameIn(path: string): string | null {
  let file: number | undefined
  try {
    // A pipe or a device is not opened: reading it may never end.
    if (!statSync(path).isFile()) {
      console.warn(`[import] ${path} not read: not a regular file`)
      return null
    }
    const handle = (file = openSync(path, 'r'))
    // Only the headers and the resource section are read, whatever the size of the executable.
    const strings = versionStrings((offset, length) => {
      const bytes = new Uint8Array(length)
      return bytes.subarray(0, readSync(handle, bytes, 0, length, offset))
    })
    // Written by another program: one line, bounded.
    const name = ['ProductName', 'FileDescription'].map((key) => printable(strings?.get(key), APP_NAME_MAX)?.trim()).find(Boolean)
    if (!name) console.warn(`[import] ${path} gives no product name in its version resource`)
    return name || null
  } catch (error) {
    console.warn(`[import] cannot read ${path}:`, error)
    return null
  } finally {
    if (file !== undefined) closeSync(file)
  }
}

/** The executables registered as browsers. A part of the registry that cannot be asked is logged and leaves the others. */
async function registeredExecutables(exportKey: NonNullable<WindowsNamesPorts['exportKey']>): Promise<string[]> {
  const found: string[] = []
  for (const key of START_MENU_KEYS) {
    try {
      const text = await exportKey(key)
      if (text !== null) found.push(...startMenuExecutables(text))
    } catch (error) {
      console.warn(`[import] cannot read ${key.hive}\\${key.key} (${key.view}-bit view):`, error)
    }
  }
  return found
}

/** Source id → name and registered executable, for those of `ids` whose executable gives a name. */
export async function windowsApps(ids: readonly string[], { exportKey = exportRegistryKey, local = (path) => path }: WindowsNamesPorts = {}): Promise<Map<string, AppName & { path: string }>> {
  const executables = await registeredExecutables(exportKey)
  const names = new Map<string, AppName & { path: string }>()
  for (const id of ids) {
    for (const tail of importSource(id)?.windowsExecutables ?? []) {
      const suffix = `\\${tail}`.toLowerCase()
      let found: { name: string; path: string } | null = null
      for (const path of executables.filter((path) => path.toLowerCase().endsWith(suffix))) {
        const name = nameIn(local(path))
        if (name === null) continue
        found = { name, path }
        break
      }
      if (found === null) continue
      names.set(id, { display: found.name, short: found.name, path: found.path })
      break
    }
  }
  return names
}

/** Source id → name, for those of `ids` whose registered executable gives one. */
export async function windowsAppNames(ids: readonly string[], ports: WindowsNamesPorts = {}): Promise<Map<string, AppName>> {
  return new Map([...(await windowsApps(ids, ports))].map(([id, { display, short }]) => [id, { display, short }]))
}
