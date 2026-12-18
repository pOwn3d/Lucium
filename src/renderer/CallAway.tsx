// What stays in the window of a tab whose call is in the mini window (shared/call-window.ts), in the place of its page: the empty state of the design
// handoff (§ 4.13, § 14), with « Ramener l'appel ici » as the main action and « Montrer la mini-fenêtre » beside it.

import { t } from '@shared/i18n'
import { api } from './api'
import { Button } from './ui/controls'
import { EmptyState } from './ui/surfaces'
import './call-away.css'

export function CallAway({ tabId, onTop, page = false }: { tabId: string; onTop: boolean; page?: boolean }) {
  return (
    // `empty floating-away` stays: the shell lays the place of a page out by it, and the engine check reads the notes under it.
    <div className="empty floating-away" role="status">
      <EmptyState
        icon="mini-window"
        title={t(page ? 'call-window.page-dans-la-mini-fenetre' : 'call-window.dans-la-mini-fenetre')}
        action={
          <div className="floating-away-actions">
            <Button variant="primary" onClick={() => api().floatingVideoTab(tabId, 'back')}>
              {t(page ? 'call-window.ramener-page-ici' : 'call-window.ramener-ici')}
            </Button>
            <Button onClick={() => api().floatingVideoTab(tabId, 'show')}>{t('call-window.montrer')}</Button>
          </div>
        }
      >
        {t(page ? 'call-window.page-sous-titre' : 'call-window.sous-titre')}
      </EmptyState>
      <p className="call-away-fine">{t('call-window.partage')}</p>
      {!onTop && <p className="call-away-fine">{t('call-window.derriere')}</p>}
    </div>
  )
}
