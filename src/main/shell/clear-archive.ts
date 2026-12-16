// « Vider l'archive »: the question, then the erasure. One flow for the menu bar (app-menu-wiring.ts, which installs it) and for the right click of the
// archive button (context-menu-parts.ts), with the box and the erasure handed in so that the rule is tested without Electron.

import { t, tp } from '@shared/i18n'

export interface ClearArchiveDeps {
  /** How many entries the erasure removes. */
  count: number
  /** The question box; answers the index of the button pressed. */
  ask(options: { type: 'warning'; buttons: string[]; defaultId: number; cancelId: number; message: string; detail: string }): number
  clear(): void
}

/** Asks, and erases only on « Vider »: the default and Escape are « Annuler ». */
export function askAndClearArchive({ count, ask, clear }: ClearArchiveDeps): void {
  const answer = ask({
    type: 'warning',
    buttons: [t('sidebar.vider'), t('confirm-box.annuler')],
    defaultId: 1,
    cancelId: 1,
    message: t('app.vider-l-archive'),
    detail: tp('app.onglets-archives-seront-oublies', count)
  })
  if (answer === 0) clear()
}

/** What starts the flow from outside the menu bar: installed once by the menus, which know the windows. */
let starter: (() => void) | null = null

export function setClearArchiveStarter(start: (() => void) | null): void {
  starter = start
}

export function startClearArchive(): void {
  if (starter === null) return console.warn('[archive] the request to empty the archive was ignored: the menus are not installed')
  starter()
}
