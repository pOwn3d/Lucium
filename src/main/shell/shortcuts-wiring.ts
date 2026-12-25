// The Electron side of the actions of Shortcuts (shell/shortcuts.ts): the addon of native/shortcuts/ that writes the answers, and the native box
// that asks before the tabs are read.

import { app, dialog, type BrowserWindow } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { t, tp } from '@shared/i18n'
import type { ShortcutsHost } from './shortcuts'

/** The addon the packaging puts in Contents/Resources/, outside app.asar (native/shortcuts/build.sh). */
export const SHORTCUTS_ADDON = 'shortcuts-reply.node'

interface ShortcutsAddon {
  write(name: string, text: string): boolean
  release(name: string): void
}

export type ShortcutsPorts = Pick<ShortcutsHost, 'confirm' | 'write' | 'release'>

/** Null when this build has no actions to answer (not macOS, not packaged, no addon): the requests then go nowhere. */
export function loadShortcutsAddon(): ShortcutsAddon | null {
  if (process.platform !== 'darwin' || !app.isPackaged) return null
  const path = join(process.resourcesPath, SHORTCUTS_ADDON)
  if (!existsSync(path)) return null
  try {
    const module: { exports: unknown } = { exports: {} }
    process.dlopen(module, path)
    return module.exports as ShortcutsAddon
  } catch (error) {
    console.error('[shortcuts] the addon could not be loaded:', error)
    return null
  }
}

/** `reveal` puts the main window in front and gives it: the person is in Shortcuts when the question arrives. */
export function shortcutsPorts(addon: ShortcutsAddon, reveal: () => BrowserWindow | undefined): ShortcutsPorts {
  return {
    write: (name, text) => {
      if (!addon.write(name, text)) throw new Error('the pasteboard refused the answer')
    },
    release: (name) => addon.release(name),
    confirm: async (count, signal) => {
      const win = reveal()
      app.focus({ steal: true })
      // Cancel is the default and what closing the box means: a key pressed by habit gives nothing away.
      const options = { type: 'question' as const, buttons: [t('confirm-box.annuler'), t('shortcuts.transmettre')], defaultId: 0, cancelId: 0, noLink: true, message: t('shortcuts.lire-les-onglets'), detail: tp('shortcuts.onglets-transmis', count), signal }
      // Without a window macOS cannot close the box: nothing is asked, so nothing is given.
      if (!win) return false
      return (await dialog.showMessageBox(win, options)).response === 1
    }
  }
}
