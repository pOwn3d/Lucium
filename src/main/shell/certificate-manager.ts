// « Ouvrir le gestionnaire de certificats du système… »: Keychain Access on macOS, certmgr on Windows. Linux has none for its NSS store, so
// the settings show no button there. The paths are fixed: nothing from a window or a page is opened.

import { win32 } from 'node:path'

/** The places of the manager, the first that opens wins: macOS 15 moved Keychain Access out of Utilities. */
export function certificateManagerPaths(platform: NodeJS.Platform, systemRoot = process.env['SystemRoot'] ?? 'C:\\Windows'): string[] {
  if (platform === 'darwin') return ['/System/Library/CoreServices/Applications/Keychain Access.app', '/System/Applications/Utilities/Keychain Access.app']
  if (platform === 'win32') return [win32.join(systemRoot, 'System32', 'certmgr.msc')]
  return []
}

/** False when nothing opened. `open` is Electron's `shell.openPath`: it resolves with '' or with what went wrong. */
export async function openCertificateManager(platform: NodeJS.Platform, open: (path: string) => Promise<string>): Promise<boolean> {
  for (const path of certificateManagerPaths(platform)) {
    try {
      const failure = await open(path)
      if (failure === '') return true
      console.warn('[certificates] the certificate manager did not open:', failure)
    } catch (error) {
      console.warn('[certificates] the certificate manager did not open:', error instanceof Error ? error.message : String(error))
    }
  }
  return false
}
