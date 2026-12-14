// What stays in the window of a tab whose call is in the mini window (shared/call-window.ts), in the place of its page.

import { t } from '@shared/i18n'
import { api } from './api'

export function CallAway({ tabId, onTop }: { tabId: string; onTop: boolean }) {
  return (
    <div className="empty floating-away" role="status">
      <p>{t('call-window.dans-la-mini-fenetre')}</p>
      <p className="call-away-sub">{t('call-window.sous-titre')}</p>
      <div className="floating-away-actions">
        <button type="button" onClick={() => api().floatingVideoTab(tabId, 'back')}>
          {t('call-window.ramener-ici')}
        </button>
        <button type="button" onClick={() => api().floatingVideoTab(tabId, 'show')}>
          {t('call-window.montrer')}
        </button>
      </div>
      <p className="call-away-fine">{t('call-window.partage')}</p>
      {!onTop && <p className="call-away-fine">{t('call-window.derriere')}</p>}
    </div>
  )
}
