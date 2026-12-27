// The context menu of a folder of the sidebar (context-menus.ts, kind `folder`), a live folder's entries included.

import { dialog, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import type { MenuTarget } from '@shared/ipc'
import { FOLDER_MAX_DEPTH, folderDepth, folderSubtreeIds, sideOfFolder } from '@shared/folders'
import { markdownLinks } from '@shared/selection'
import { sidebarOrder } from '@shared/sidebar'
import { t, tp } from '@shared/i18n'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { block, entry, template, withMore, writeClipboard, type Block, type MenuContext } from './context-menu-kit'

/** A name as a menu shows it inside quotation marks: short enough not to stretch the menu. */
const quotedName = (name: string): string => (name.length > 32 ? `${name.slice(0, 31)}…` : name)

export function folderMenuItems(target: Extract<MenuTarget, { kind: 'folder' }>, browser: Browser, store: StateStore, win: BrowserWindow, context: MenuContext): MenuItemConstructorOptions[] {
  const state = store.get()
  const act = (action: Parameters<Browser['dispatch']>[0]) => () => browser.dispatch(action)
  const folder = state.folders.find((f) => f.id === target.id)
  if (!folder) return []
  const side = sideOfFolder(folder)
  // The folder's own tabs and those of the folders inside it, in the order the sidebar shows them.
  const subtree = new Set(folderSubtreeIds(state.folders, folder.id))
  const inside = sidebarOrder(state, folder.spaceId).filter((t) => t.folderId && subtree.has(t.folderId))
  const copyLinks = (text: string) => writeClipboard(browser, text, () => browser.showToast(tp('ctx.liens-copies', inside.length), undefined, undefined, { done: true }))
  const topList = folder.parentId === undefined
  // Deleting a folder asks what becomes of its tabs (MENUS.md § 1.5); a folder with none has nothing to ask.
  const deleteFolder = (): void => {
    if (inside.length === 0) return void browser.dispatch({ type: 'folder/delete', id: folder.id })
    const answer = dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: [t('ctx.garder-les-onglets'), t('ctx.supprimer-avec-les-onglets'), t('confirm-box.annuler')],
      defaultId: 0,
      cancelId: 2,
      message: t('ctx.supprimer-le-dossier-name', { name: quotedName(folder.name) }),
      detail: tp('ctx.supprimer-le-dossier-detail', inside.length)
    })
    if (answer === 2) return
    // The tabs leave with the folder, to the archive (the usual « Annuler » and ⇧⌘T bring them back): a pinned tab is archived too, not put back to sleep, which
    // would leave it in the list once the folder is gone.
    if (answer === 1) for (const tab of inside) browser.dispatch({ type: tab.pinned ? 'tab/remove-pinned' : 'tab/archive', id: tab.id })
    browser.dispatch({ type: 'folder/delete', id: folder.id })
  }
  // The menu of a folder (MENUS.md § 1.5 and § 1.6), without what is excluded (sharing a folder) or not modelled (moving a folder to another space): « Ouvrir »,
  // « Copier et partager », « Organiser », « Personnaliser », « Archiver et fermer » with « Plus » at its end. A live folder's own entries come first.
  const first: Block[] = [
      // A live folder (setting `liveFolders`): looked at again at once, and its source changed in the sheet.
      block(
        t('ctx.bloc-dossier-en-direct'),
        folder.live && state.settings.liveFolders && !browser.isPrivate()
          ? [
              // In error, « Réessayer » takes the place of « Actualiser » and stays first (MENUS.md § 1.6): the same look, said for what it is now.
              entry('reload', { label: folder.live.failure ? t('ctx.reessayer-le-dossier-en-direct') : t('ctx.actualiser-le-dossier-en-direct'), click: act({ type: 'livefolder/refresh', id: folder.id }) }),
              entry('link', { label: t('ctx.modifier-la-source'), click: () => browser.openOverlay({ panel: 'livefolder', folderId: folder.id }) })
            ]
          : []
      ),
      block(t('ctx.bloc-ouvrir'), [
        entry('folder', { label: t('ctx.nouveau-sous-dossier'), enabled: folderDepth(state.folders, folder.id) < FOLDER_MAX_DEPTH, click: act({ type: 'folder/create', name: t('menu.nouveau-dossier-2'), parentId: folder.id }) })
      ]),
      block(t('ctx.bloc-copier-et-partager'), [
        // The Markdown copy and the plain one are both listed: a native menu has no Option variant here.
        entry('copy', { label: t('ctx.copier-tous-les-liens'), enabled: inside.length > 0, click: () => copyLinks(inside.map((t) => browser.copyable(t.url)).join('\n')) }),
        entry('copy', {
          label: t('ctx.copier-tous-les-liens-en-markdown'),
          enabled: inside.length > 0,
          // A folder copies as a bulleted list, a selection as plain lines.
          click: () => writeClipboard(browser, inside.map((t) => `- ${markdownLinks([t], state.settings.stripCopiedLinks)}`).join('\n'), () => browser.showToast(tp('ctx.liens-markdown-copies', inside.length), undefined, undefined, { done: true }))
        })
      ]),
      block(t('ctx.bloc-organiser'), [
        // A folder inside another is placed with it: only a root folder has a place in the list.
        ...(topList && side !== 'today-start'
          ? [entry('up', { label: t('ctx.mettre-au-debut-d-aujourd-hui'), click: act({ type: 'folder/move', id: folder.id, parentId: null, toIndex: 0, side: 'today-start' }) })]
          : []),
        entry('space', { label: t('ctx.transformer-name-en-espace', { name: quotedName(folder.name) }), enabled: !browser.isPrivate(), click: act({ type: 'folder/to-space', id: folder.id }) })
      ]),
      block(t('ctx.bloc-personnaliser'), [
        // The row renames in place when it is double-clicked: this is that double click.
        entry('rename', {
          label: t('ctx.renommer'),
          click: () => {
            // The id can come from a space file somebody else wrote: the whole selector goes in as one JSON string, never inside quotes written by hand.
            const selector = `.folder-title[data-id=${JSON.stringify(folder.id)}]`
            void win.webContents
              .executeJavaScript(`document.querySelector(${JSON.stringify(selector)})?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))`)
              .catch((error: unknown) => console.error('[menu] cannot start renaming the folder:', error))
          }
        }),
        // The emoji of the row, chosen in the picker of the spaces. A private window keeps no folder, so it opens no sheet for one (see canOpenInPrivate).
        entry('icon', { label: t('ctx.changer-l-icone'), enabled: !browser.isPrivate(), click: () => browser.openOverlay({ panel: 'foldericon', folderId: folder.id }) })
      ]),
      block(
        t('ctx.bloc-archiver-et-fermer'),
        [
          entry('archive', {
            label: t('ctx.archiver-le-dossier'),
            click: () => {
              browser.dispatch({ type: 'folder/archive', id: folder.id })
              browser.showToast(inside.length === 0 ? t('ctx.dossier-supprime') : tp('ctx.dossier-archive', inside.length))
            }
          }),
          entry('trash', { label: t('ctx.supprimer-le-dossier'), click: deleteFolder }, true)
        ],
        true
      )
  ]
  // « Plus » (MENUS.md § 1.5): what is used less often, with the places of the list that « Mettre au début d'Aujourd'hui » does not offer.
  const more: Block[] = [
    block('', [
      entry('dup', { label: t('ctx.dupliquer'), click: act({ type: 'folder/duplicate', id: folder.id }) }),
      ...(topList && side !== 'top' ? [entry('up', { label: t('ctx.mettre-en-haut-de-la-liste'), click: act({ type: 'folder/bottom', id: folder.id, bottom: false }) })] : []),
      ...(topList && side !== 'bottom' ? [entry('down', { label: t('ctx.mettre-en-bas-de-la-liste'), click: act({ type: 'folder/bottom', id: folder.id, bottom: true }) })] : []),
      // Its tabs stay asleep: no reload of every tab and no launch wakes them (Folder.noWake). Ticked while it is so.
      entry('sleep', { label: t('ctx.ne-jamais-reveiller-automatiquement'), type: 'checkbox', checked: folder.noWake === true, click: act({ type: 'folder/no-wake', id: folder.id, on: folder.noWake !== true }) })
    ])
  ]
  return template(withMore(first, more), context)
}
