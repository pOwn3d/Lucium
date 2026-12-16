// The titles of the twelve menus of the application, in the order main builds them (main/shell/menu.ts; a test holds both together). The interface
// draws them in the window where the system's menu bar is not used (Linux, refonte T16); choosing one opens that menu, drawn by Lucium.

import type { MessageKey } from './i18n'

export const APP_MENU_TITLES = [
  'menu.lucium',
  'menu.fichier',
  'menu.edition',
  'menu.affichage',
  'menu.espaces',
  'menu.onglets',
  'menu.page',
  'menu.historique',
  'menu.outils',
  'menu.extensions',
  'menu.fenetre',
  'menu.aide'
] as const satisfies readonly MessageKey[]
