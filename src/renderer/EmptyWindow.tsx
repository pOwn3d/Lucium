// What a window shows when its space has no tab open (design handoff § 4.13, § 11): the name of the space, one sentence, and three ways in: a new tab
// (with its shortcut as it is set now), the import from another browser, and « Découvrir Lucium ». Under them, the link to the questions that set up the
// rest, which replaced the box of the last step of the first launch.

import { t } from '@shared/i18n'
import { DISCOVER_REQUEST } from '@shared/discover'
import { GUIDED_SETUP_REQUEST } from '@shared/settings-guide'
import type { OverlayRequest } from '@shared/ipc'
import { Button } from './ui/controls'
import { EmptyState } from './ui/surfaces'
import './empty-window.css'

/** What each action of the empty window opens: the same requests as the menus (File › New tab, Lucium › Import, Help). */
export const EMPTY_WINDOW_REQUESTS = {
  newTab: { panel: 'commandbar', mode: 'new', initial: '' },
  import: { panel: 'import' },
  discover: DISCOVER_REQUEST,
  guide: GUIDED_SETUP_REQUEST
} as const satisfies Record<string, OverlayRequest>

export function EmptyWindow({ spaceName, newTabKeys, open, privateWindow = false }: { spaceName: string; newTabKeys: string | null; open: (request: OverlayRequest) => void; privateWindow?: boolean }) {
  // A private window has an empty state of its own (SPEC § 20.6): what private browsing is, and a new private tab. No import, no tour, no questions: none of them is for here.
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
          <>
            <div className="empty-window-actions">
              <Button icon="plus" dataAction="new-tab" onClick={() => open(EMPTY_WINDOW_REQUESTS.newTab)}>
                {t('empty-window.nouvel-onglet')}
                {newTabKeys && <span className="empty-window-keys">{newTabKeys}</span>}
              </Button>
              <Button icon="download" dataAction="import" onClick={() => open(EMPTY_WINDOW_REQUESTS.import)}>
                {t('empty-window.importer')}
              </Button>
              <Button icon="sparkle" dataAction="discover" onClick={() => open(EMPTY_WINDOW_REQUESTS.discover)}>
                {t('empty-window.decouvrir')}
              </Button>
            </div>
            <Button variant="text" dataAction="guide" onClick={() => open(EMPTY_WINDOW_REQUESTS.guide)}>
              {t('empty-window.regler-le-reste')}
            </Button>
          </>
        }
      >
        {t('empty-window.rien-d-ouvert')}
      </EmptyState>
    </div>
  )
}
