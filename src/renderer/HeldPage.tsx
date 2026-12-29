// The place of a page that waits for the user at this launch (main/shell/browser-reload.ts, `holdShownTabs`): after an abnormal exit, the page on screen may be
// what brought Lucium down, so nothing loads it before the user says so.

import { t } from '@shared/i18n'
import { api } from './api'
import { Button } from './ui/controls'
import { EmptyState } from './ui/surfaces'
import './call-away.css'

export function HeldPage({ tabId }: { tabId: string }) {
  return (
    <div className="empty floating-away held-page" role="status">
      <EmptyState
        icon="warning"
        title={t('held-page.titre')}
        action={
          <Button variant="primary" onClick={() => void api().dispatch({ type: 'tab/select', id: tabId })}>
            {t('held-page.charger')}
          </Button>
        }
      >
        {t('held-page.corps')}
      </EmptyState>
    </div>
  )
}
