// The list of the work views as a panel, opened by « Vues de travail… » of the « + » (planche A12): the views of the space on screen, and what each
// button of the list runs.

import { shownWorkViews, workViewSaveRefusal } from '@shared/work-views'
import { splitFor } from '@shared/sidebar-selectors'
import { api, useSnapshot } from './api'
import { WorkViewList } from './WorkViewList'
import { rectOf } from './anchor'

export function WorkViewListPanel() {
  const state = useSnapshot()?.state
  const act = api()
  if (!state) return null

  const shown = state.activeSpaceId
  const tabId = state.activeTabBySpace[shown]
  const split = tabId ? splitFor(state, tabId) : undefined
  const keepable = split !== undefined && workViewSaveRefusal(state, split) === null ? split : undefined

  return (
    <WorkViewList
      views={shownWorkViews(state, shown)}
      spaces={state.spaces}
      onOpen={(view) => {
        void act.dispatch({ type: 'view/open', id: view.id, spaceId: shown })
        act.closeOverlay()
      }}
      onMenu={(view, element) => act.showMenu({ kind: 'workview', id: view.id, anchor: rectOf(element) })}
      onSaveCurrent={keepable ? () => void act.openOverlay({ panel: 'workview', splitId: keepable.id }) : undefined}
      onNew={() => void act.openOverlay({ panel: 'workview', full: true })}
      onClose={() => act.closeOverlay()}
    />
  )
}
