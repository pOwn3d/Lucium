// The File menu of the bar (Fichier): new tabs and windows, sessions, closing (MENUS.md § 3, 18 entries). Everything about the page on screen is in the menu
// Page (menu-bar-page.ts), what the person has been through in Historique. Built from what menu-bar-kit.ts reads once for the whole bar.

import type { MenuItemConstructorOptions } from 'electron'
import { activeTab } from '@shared/sidebar'
import { t } from '@shared/i18n'
import { spaceTransferRefusal } from '@shared/space-transfer'
import { withEveryWindowsTabs } from './space-aside'
import { exportSpace, importSpace } from './space-transfer'
import type { MenuBarKit } from './menu-bar-kit'

/**
 * Fichier › Importer et exporter: everything that brings data into Lucium or takes it out, in one place (it was spread over five menus): what comes from
 * another browser or another computer, what goes out, then the copy of the whole and the synchronization.
 */
function transferMenu({ browser, store, actions, options, state, platform, acc, kept }: MenuBarKit): MenuItemConstructorOptions {
  const refusal = spaceTransferRefusal(withEveryWindowsTabs(store), state().activeSpaceId, options.lockedSpaces ?? [])
  // The file passed by hand goes from one Mac to another, and its sentences say « ce Mac »: macOS only.
  const mac = platform.id === 'darwin'
  return {
    label: t('menu.importer-et-exporter'),
    submenu: [
      // Greyed out in a private window, which keeps nothing to hand over or to merge into.
      { label: t('menu.importer-depuis-un-autre-navigateur'), accelerator: acc('importData'), ...kept, click: actions.importDialog },
      { label: t('space-transfer.importer-un-espace'), ...kept, click: () => void importSpace(browser, store, actions.window()) },
      ...(mac ? [{ label: t('menu.fusionner-depuis-un-fichier'), ...kept, click: actions.mergeFromMacFile }] : []),
      { type: 'separator' },
      { label: t('menu.exporter-les-signets-html'), ...kept, click: actions.exportBookmarks },
      // One space with its tabs to another Mac, as a file (no cookies, no passwords): see space-transfer.ts.
      // Greyed out, with the reason under the pointer, while the space on screen is locked (it would leave in the clear) or too large.
      { label: t('space-transfer.exporter-cet-espace'), enabled: options.private !== true && refusal === null, ...(refusal === null ? {} : { toolTip: refusal }), click: () => void exportSpace(browser, store, actions.window(), state().activeSpaceId) },
      // The person names the file in the save dialog (history-export.ts).
      { label: t('menu.exporter-l-historique'), ...kept, click: actions.exportHistory },
      ...(mac ? [{ label: t('menu.exporter-pour-un-autre-mac'), ...kept, click: actions.exportForAnotherMac }] : []),
      { type: 'separator' },
      { label: t('menu.restaurer-les-donnees'), ...kept, click: actions.restoreData },
      // The synchronisation page (the iPhone, and the folder shared by the computers of one person), the same on every system.
      { label: t('menu.synchronisation-entre-appareils'), ...kept, click: () => browser.openOverlay({ panel: 'settings', pane: 'files', anchor: 'sync' }) }
    ]
  }
}

export function fileMenu(kit: MenuBarKit): MenuItemConstructorOptions {
  const { browser, options, state, acc, alone, kept, actions, dispatch, archiveTab, onTab, withSecondKey } = kit
  // A private window is never kept (shared/closed-windows.ts), and it is not told the titles of the owner's windows.
  const closed = options.private === true ? [] : actions.closedWindows()
  return {
    label: t('menu.fichier'),
    // MENUS.md § 3: new tabs and windows, the bar of commands, what comes back, sessions and profile, what comes in and goes out, then closing. What is about the page on screen
    // is in « Page », what the person has been through in « Historique ».
    submenu: [
      { label: t('menu.nouvel-onglet'), accelerator: acc('newTab'), click: () => browser.openOverlay({ panel: 'commandbar', mode: 'new', initial: '' }) },
      { label: t('menu.nouvelle-fenetre'), accelerator: acc('newWindow'), click: actions.newWindow },
      { label: t('menu.nouvelle-fenetre-privee'), accelerator: acc('privateWindow'), click: actions.privateWindow },
      // Optional. A private window needs none (all its tabs are private), and the setting can take the entry away.
      { label: t('menu.nouvel-onglet-prive'), accelerator: acc('newPrivateTab'), visible: options.private !== true && state().settings.privateTabs, click: () => browser.openPrivateTab() },
      // Optional: one entry per container, only while tab containers are on and there is one. No shortcut: a container is picked from the list.
      {
        label: t('menu.nouvel-onglet-dans-un-conteneur'),
        visible: options.private !== true && state().settings.tabContainers && state().settings.containers.length > 0,
        submenu: state().settings.containers.map((container) => ({ label: container.name, click: () => browser.openContainerTab(container.id) }))
      },
      // A window of its own (the bar alone, Browser.openOverlay): a main window put away stays so.
      { label: t('menu.nouvelle-mini-fenetre'), accelerator: acc('newLittleArc'), ...kept, click: alone(() => browser.openOverlay({ panel: 'commandbar', mode: 'little', initial: '' })) },
      {
        label: t('menu.plus-de-fenetres'),
        submenu: [
          { label: t('menu.fenetre-vierge'), accelerator: acc('blankWindow'), click: actions.blankWindow },
          // Optional too: hidden until the setting is on, and in a private or guest window (the entry is for the owner's windows). Its shortcut does nothing while the setting is off (WindowManager.openGuest).
          { label: t('menu.nouvelle-fenetre-invite'), accelerator: acc('guestWindow'), visible: options.private !== true && state().settings.guestProfile, click: actions.guestWindow }
        ]
      },
      { type: 'separator' },
      ...withSecondKey('openLocation', {
        label: t('menu.ouvrir-la-barre-de-commandes'),
        accelerator: acc('openLocation'),
        click: () => browser.openOverlay({ panel: 'commandbar', mode: 'current', initial: activeTab(state())?.url ?? '' })
      }),
      { label: t('menu.ouvrir-un-fichier'), accelerator: acc('openFile'), click: actions.openFile },
      { type: 'separator' },
      { label: t('menu.rouvrir-le-dernier-onglet-ferme'), accelerator: acc('restoreClosed'), enabled: state().archive.length > 0, click: dispatch({ type: 'archive/restore-last' }) },
      {
        label: t('menu.rouvrir-une-fenetre-fermee'),
        enabled: closed.length > 0,
        // The first entry is the latest window: it carries the shortcut of the command `reopenWindow`.
        submenu: closed.map((entry, index) => ({ label: entry.label, ...(index === 0 ? { accelerator: acc('reopenWindow'), click: actions.reopenWindow } : { click: entry.reopen }) }))
      },
      // Sessions of tabs: data a private window does not keep.
      { label: t('menu.sessions'), accelerator: acc('sessions'), ...kept, click: () => browser.openOverlay({ panel: 'sessions' }) },
      { label: t('menu.enregistrer-la-session'), accelerator: acc('saveSession'), ...kept, click: () => browser.openOverlay({ panel: 'sessions', focus: 'save' }) },
      { type: 'separator' },
      { label: t('menu.nouveau-profil'), accelerator: acc('newProfile'), ...kept, click: () => browser.openOverlay({ panel: 'space', spaceId: state().activeSpaceId, focus: 'profile' }) },
      transferMenu(kit),
      { type: 'separator' },
      { label: t('menu.archiver-l-onglet'), accelerator: acc('closeTab'), ...onTab, click: archiveTab },
      { label: t('menu.fermer-la-fenetre'), accelerator: acc('closeWindow'), click: actions.closeWindow }
    ]
  }
}
