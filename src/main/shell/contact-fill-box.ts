// The question asked before any contact detail is written into a page. It is drawn by the system, outside the page: what the page shows, or
// hides, cannot change what it says. « Annuler » is the default button and the one Escape presses.

import { dialog, type BrowserWindow } from 'electron'
import { t } from '@shared/i18n'

/** True when the person agreed that `host` receives the details named in `fields` (names only, never a value). */
export async function askContactFill(win: BrowserWindow, host: string, fields: string): Promise<boolean> {
  const answer = await dialog.showMessageBox(win, {
    type: 'question' as const,
    message: t('contact.confirmer-titre', { host: host.slice(0, 120) }),
    detail: t('contact.confirmer-texte', { fields }),
    buttons: [t('confirm-box.annuler'), t('contact.confirmer-remplir')],
    defaultId: 0,
    cancelId: 0,
    // Windows would otherwise draw the buttons as command links.
    noLink: true
  })
  return answer.response === 1
}
