// What the button ☰ opens (Windows, and Linux without its bar): the everyday commands at the first level, then « Tous les menus » with every menu of the
// application, unchanged. The commands are the entries of the installed menu itself, found by their label: the same shortcut, the same greying, the same action.

import { t } from '@shared/i18n'
import type { Template } from './drawn-context-menu'

/** An entry of the menu wherever it sits, by its label (the first one met). */
function find(items: readonly Template[], label: string): Template | undefined {
  for (const item of items) {
    if (item.label === label && item.visible !== false) return item
    const inside = Array.isArray(item.submenu) ? find(item.submenu as Template[], label) : undefined
    if (inside) return inside
  }
  return undefined
}

/** `whole` is the menu bar as a template (its menus as submenus). The whole bar itself when none of the commands is found. */
export function shortMenu(whole: Template[]): Template[] {
  const pick = (keys: ReadonlyArray<Parameters<typeof t>[0]>): Template[] => keys.map((key) => find(whole, t(key))).filter((item): item is Template => item !== undefined)
  const zoom = pick(['menu.taille-reelle', 'menu.zoom-avant', 'menu.zoom-arriere'])
  const blocks: Template[][] = [
    pick(['menu.nouvel-onglet', 'menu.nouvelle-fenetre', 'menu.nouvelle-fenetre-privee']),
    pick(['menu.afficher-l-historique', 'menu.afficher-les-telechargements', 'menu.signets']),
    [...(zoom.length > 0 ? [{ label: t('menu.zoom'), submenu: zoom } as unknown as Template] : []), ...pick(['menu.imprimer', 'menu.rechercher-2'])]
  ]
  const tail = pick(['menu.reglages', 'menu.aide', 'menu.quitter-lucium'])
  if (blocks.every((block) => block.length === 0)) return whole
  const all: Template = { label: t('menu.tous-les-menus'), submenu: whole } as unknown as Template
  return [...blocks, [all], tail].filter((block) => block.length > 0).flatMap((block, index) => (index === 0 ? block : [{ type: 'separator' } as Template, ...block]))
}
