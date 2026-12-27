// « Notifications récentes »: the notices of this window, the latest first, for one that went by too fast. In memory only; nothing is fetched.
// Opened by Affichage › Notifications récentes or the command bar.

import type { NoticeEntry } from '@shared/notice-log'
import { visitTime } from '@shared/history-days'
import { api } from './api'
import { t } from '@shared/i18n'
import { Button } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './notices.css'

// The hour as the language of the interface writes it, without the seconds.
const time = (at: number): string => visitTime(at, false)

/** The panel as it is drawn from the list it is given. */
export function NoticesView({ items, onClose }: { items: readonly NoticeEntry[]; onClose: () => void }) {
  return (
    <Sheet
      width={640}
      name="notices"
      icon="bell"
      title={t('notices.notifications-recentes')}
      actions={
        <Button variant="secondary" autoFocus onClick={onClose}>
          {t('translate.close')}
        </Button>
      }
      onCancel={onClose}
    >
      <p className="notices-lead">{t('notices.les-dernieres-depuis-l-ouverture-de-cette-fenetre')}</p>
      {items.length === 0 ? (
        <p className="notices-empty">{t('notices.aucune-notification-pour-l-instant')}</p>
      ) : (
        <ul className="notices-list">
          {items.map((item, index) => (
            // The same words can come at the same second: the position keeps the lines apart.
            <li key={`${index}-${item.at}`}>
              <time dateTime={new Date(item.at).toISOString()}>{time(item.at)}</time>
              <span className="notices-words">
                <span>{item.message}</span>
                {item.detail && <span className="notices-detail">{item.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

export function NoticesPanel({ items }: { items: readonly NoticeEntry[] }) {
  return <NoticesView items={items} onClose={() => api().closeOverlay()} />
}
