// What a window shows when its space has no tab open (design handoff § 4.13; mockup N02 of the sidebar redesign): the name of the space, one sentence and
// one way in, a new tab (with its shortcut as it is set now). The import and « Découvrir Lucium » are in the welcome and the menus, the questions that set
// up the rest in the menu and the Settings.

import { t } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'
import { Button } from './ui/controls'
import { EmptyState } from './ui/surfaces'
import './empty-window.css'

/** What the action of the empty window opens: the same request as File › New tab. */
export const EMPTY_WINDOW_REQUESTS = {
  newTab: { panel: 'commandbar', mode: 'new', initial: '' }
} as const satisfies Record<string, OverlayRequest>

export function EmptyWindow({ spaceName, newTabKeys, open, privateWindow = false }: { spaceName: string; newTabKeys: string | null; open: (request: OverlayRequest) => void; privateWindow?: boolean }) {
  // A private window has an empty state of its own (SPEC § 20.6): what private browsing is, and a new private tab.
  if (privateWindow) {
    return (
      <div className="empty empty-window empty-window-private">
        <EmptyState
          icon="mask"
          title={t('private-window.navigation-privee')}
          action={
            <div className="empty-window-actions">
              <Button icon="plus" dataAction="new-tab" onClick={() => open(EMPTY_WINDOW_REQUESTS.newTab)}>
                {t('empty-window.nouvel-onglet-prive')}
                {newTabKeys && <span className="empty-window-keys">{newTabKeys}</span>}
              </Button>
            </div>
          }
        >
          {t('empty-window.prive-phrase')}
        </EmptyState>
      </div>
    )
  }
  return (
    <div className="empty empty-window">
      <EmptyState
        icon="window"
        title={spaceName}
        action={
          <div className="empty-window-actions">
            <Button icon="plus" dataAction="new-tab" onClick={() => open(EMPTY_WINDOW_REQUESTS.newTab)}>
              {t('empty-window.nouvel-onglet')}
              {newTabKeys && <span className="empty-window-keys">{newTabKeys}</span>}
            </Button>
          </div>
        }
      >
        {t('empty-window.rien-d-ouvert')}
      </EmptyState>
    </div>
  )
}
