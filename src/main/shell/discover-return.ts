// « Essayer » of Découvrir Lucium closes the panel so that the function can be tried, and the person then had no quick way back (a menu entry, or the
// command bar). The interface now says `closeOverlay('discover')`: the panel closes as always, and a message (design handoff § 4.9) stays, with the button
// « Revenir à la liste » that opens the panel again. Anything else the interface sends only closes the panel. The message is in memory, nothing is written.

import { DISCOVER_BACK, DISCOVER_REQUEST, DISCOVER_RETURN_MS } from '@shared/discover'
import { t } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'

/** The part of the browser this needs: what the real one already does for every panel and every message. */
export interface OverlayCloser {
  closeOverlay(): void
  openOverlay(request: OverlayRequest): void
  showToast(message: string, action?: { label: string; run: () => void }, durationMs?: number): void
}

/** Closes the panel; when it was « Essayer » of Découvrir Lucium (`comeBack`), leaves the message that opens it again. */
export function closeOverlayOffering(browser: OverlayCloser, comeBack: unknown): void {
  browser.closeOverlay()
  if (comeBack !== DISCOVER_BACK) return
  browser.showToast(t('discover.retour-message'), { label: t('discover.retour-action'), run: () => browser.openOverlay(DISCOVER_REQUEST) }, DISCOVER_RETURN_MS)
}
