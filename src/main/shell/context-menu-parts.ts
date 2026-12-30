// The right-click menus of three parts of the sidebar that had none (MENUS.md § 1.9 to 1.11): the header « Aujourd'hui », the row « Nouvel onglet », and the
// buttons of the foot (library, downloads, new space). The entries come from the main process's own state; the request names the part only.
// A line of the Settings is opened with its own anchor (`autoarchive`), and the Settings land on it and light it for a moment (renderer/settings-anchor.ts).

import type { MenuItemConstructorOptions } from 'electron'
import type { MenuTarget } from '@shared/ipc'
import { t } from '@shared/i18n'
import { currentPlatform } from '../platform'
import { getLockService } from '../lock-service'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { startClearArchive } from './clear-archive'
import { startClearEverything } from './clear-everything'
import { entry } from './context-menu-kit'
import { shownState } from './lock-state'
import { openCapturesFolder } from './file-library-ipc'

type Item = MenuItemConstructorOptions

const SEPARATOR: Item = { type: 'separator' }

/** « Ouvrir le dossier des captures »: what the button at the foot of the library does, with the same notice when the folder cannot be opened. */
export function showCapturesFolder(browser: Browser): void {
  void openCapturesFolder()
    .then((failure) => {
      if (!failure) return
      console.error(`[menu] cannot open the captures folder: ${failure}`)
      browser.showToast(t('file-library.dossier-impossible-a-ouvrir'))
    })
    .catch((error: unknown) => {
      console.error('[menu] cannot open the captures folder:', error)
      browser.showToast(t('file-library.dossier-impossible-a-ouvrir'))
    })
}

/** A reload of the header that fails says so, in the log and on screen. */
const reportReload = (browser: Browser) => (error: unknown): void => {
  console.error('[menu] cannot reload the tabs:', error instanceof Error ? error.message : String(error))
  browser.showToast(t('ipc.les-onglets-n-ont-pas-pu-etre-actualises'))
}

export function partMenuItems(target: Extract<MenuTarget, { kind: 'part' }>, browser: Browser, store: StateStore): Item[] {
  const state = store.get()
  const privateWindow = browser.isPrivate()
  const newTab: Item = { label: t('sidebar.nouvel-onglet'), click: () => browser.openOverlay({ panel: 'commandbar', mode: 'new', initial: '' }) }
  /** An entry with the shortcut of its command, shown only: the menu bar answers the key. */
  const shortcut = (id: string): Pick<Item, 'accelerator' | 'registerAccelerator'> => {
    const accelerator = currentPlatform().accelerator(id, state.settings.keyBindings)
    return accelerator ? { accelerator, registerAccelerator: false } : {}
  }
  const places = (): Item[] => [
    { label: t('sidebar.bottom.archive'), ...shortcut('archive'), click: () => browser.openOverlay({ panel: 'archive' }) },
    { label: t('sidebar.bottom.history'), ...shortcut('history'), click: () => browser.openOverlay({ panel: 'history' }) },
    { label: t('sidebar.bottom.reading-list'), ...shortcut('readLaterList'), click: () => browser.openOverlay({ panel: 'readlater' }) },
    { label: t('menu.bibliotheque-de-fichiers'), click: () => browser.openOverlay({ panel: 'filelibrary' }) },
    SEPARATOR,
    { label: t('file-library.ouvrir-le-dossier-des-captures'), click: () => showCapturesFolder(browser) }
  ]
  switch (target.id) {
    case 'today': {
      return [
        newTab,
        { label: t('menu.nouveau-dossier-2'), enabled: !privateWindow, click: () => browser.dispatch({ type: 'folder/create', name: t('menu.nouveau-dossier-2') }) },
        SEPARATOR,
        // The same two runs as the buttons of the header, under the names of the menu Affichage, whether the setting draws the buttons or not: every tab of the scope, the sleeping ones too.
        { label: t('menu.actualiser-les-onglets-de-cet-espace'), click: () => void browser.reloadAllTabs(undefined, true, true).catch(reportReload(browser)) },
        { label: t('menu.actualiser-tous-les-onglets-de-tous-les-espaces'), click: () => void browser.reloadAllTabs(undefined, true).catch(reportReload(browser)) },
        SEPARATOR,
        { label: t('sidebar.ranger-les-onglets'), click: () => browser.openOverlay({ panel: 'tidy', spaceId: state.activeSpaceId }) },
        { label: t('ctx.archiver-les-onglets-du-jour'), click: () => browser.dispatch({ type: 'today/clear' }) },
        SEPARATOR,
        // The line of the delay, in the Settings of the profiles: the window scrolls to it and lights it.
        { label: t('ctx.changer-le-delai-d-archivage'), click: () => browser.openOverlay({ panel: 'settings', pane: 'profiles', anchor: 'autoarchive' }) }
      ]
    }
    case 'newtab':
      return [
        newTab,
        ...(!privateWindow && state.settings.privateTabs ? [{ label: t('menu.nouvel-onglet-prive'), click: () => browser.openPrivateTab() }] : []),
        { label: t('menu.nouvelle-mini-fenetre'), click: () => browser.openOverlay({ panel: 'commandbar', mode: 'little', initial: '' }) },
        SEPARATOR,
        { label: t('menu.rouvrir-le-dernier-onglet-ferme'), enabled: state.archive.length > 0, click: () => browser.dispatch({ type: 'archive/restore-last' }) }
      ]
    // The button « Bibliothèque »: a press gives the places where Lucium keeps what was seen, a right click the same ones and what empties them.
    case 'places':
      return places()
    case 'library':
      return [
        ...places(),
        SEPARATOR,
        // The panel opens with the menu of the spans already open: the choice and its ten seconds to undo are the panel's own.
        { label: t('history-days.effacer-une-periode'), click: () => browser.openOverlay({ panel: 'history', clearRange: true }) },
        // Greyed out in a private window, which keeps no archive. Read through the lock, as the menu bar is: what a locked space archived is neither counted nor erased.
        entry('trash', { label: t('menu.vider-l-archive'), enabled: !privateWindow && shownState(state, getLockService()?.view()).archive.length > 0, click: () => startClearArchive() }, true),
        entry('trash', { label: t('menu.tout-effacer'), enabled: !privateWindow, click: () => void startClearEverything('everything') }, true)
      ]
    case 'downloads':
      return [
        { label: t('menu.afficher-les-telechargements'), click: () => browser.openOverlay({ panel: 'downloads' }) },
        { label: t('menu.bibliotheque-de-fichiers'), enabled: !privateWindow, click: () => browser.openOverlay({ panel: 'filelibrary' }) },
        SEPARATOR,
        { label: t('ctx.reglages-des-telechargements'), click: () => browser.openOverlay({ panel: 'settings', pane: 'files', anchor: 'downloads' }) }
      ]
    case 'newspace':
      return [
        { label: t('menu.nouvel-espace'), click: () => browser.openOverlay({ panel: 'spacecreate' }) },
        { label: t('menu.gerer-les-espaces'), click: () => browser.openOverlay({ panel: 'spaces' }) }
      ]
  }
}
