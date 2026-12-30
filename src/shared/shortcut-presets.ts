// « Comme les autres navigateurs » (Réglages › Clavier et souris › Raccourcis): the keys of saving and of the favourites as Chrome, Safari, Edge and Firefox
// have them. They are the person's own bindings, written in one click: nothing new is stored, and each stays free to be changed on its own row.

import { effectiveAccelerator, type KeyBindings } from './keybindings'
import type { PlatformId } from './platform'

/** « Enregistrer la page » and « Barre latérale » trade their keys; the tab is pinned from its menus, and ⌘D keeps the page. */
export const BROWSER_KEYS: Readonly<Record<string, string>> = { savePage: 'CmdOrCtrl+S', toggleSidebar: 'CmdOrCtrl+Shift+S', favorite: 'CmdOrCtrl+D', pin: '' }

export const withBrowserKeys = (bindings: Readonly<Record<string, string>>): Record<string, string> => ({ ...bindings, ...BROWSER_KEYS })

/** Back to the keys of Lucium for these commands alone: what the person chose for the others stays. */
export const withoutBrowserKeys = (bindings: Readonly<Record<string, string>>): Record<string, string> => Object.fromEntries(Object.entries(bindings).filter(([id]) => !(id in BROWSER_KEYS)))

export const hasBrowserKeys = (bindings: KeyBindings | undefined, platform: PlatformId): boolean =>
  Object.entries(BROWSER_KEYS).every(([id, accelerator]) => (effectiveAccelerator(id, bindings, platform) ?? '') === accelerator)
