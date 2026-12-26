// The list of the work views (refonte A12): one line per view with the drawing of its layout, « Ouvrir », the menu of the view, and at the foot
// « Enregistrer la disposition actuelle ». This is its drawing only: WorkViewListPanel.tsx gives it the views and runs what it asks for, each thing
// being one the tiles and the menus already do.

import type { SidebarState, WorkView } from '@shared/model'
import { workViewLine, workViewShape } from '@shared/work-views'
import { t } from '@shared/i18n'
import { Sheet, useSpaceHue } from './templates'
import { Icon } from './ui/Icon'
import './work-views.css'

const SHAPE_ICONS = { side: 'split', columns: 'columns', stacked: 'vsplit', grid: 'grid' } as const

export interface WorkViewListProps {
  views: readonly WorkView[]
  spaces: SidebarState['spaces']
  onOpen: (view: WorkView) => void
  onMenu: (view: WorkView, anchor: Element) => void
  /** Absent while there is no layout on screen to keep. */
  onSaveCurrent?: () => void
  onNew: () => void
  onClose: () => void
}

export function WorkViewList({ views, spaces, onOpen, onMenu, onSaveCurrent, onNew, onClose }: WorkViewListProps) {
  const hue = useSpaceHue()
  return (
    <Sheet
      className="work-view-sheet"
      title={t('work-view.vues-de-travail')}
      context={String(views.length)}
      glyph={<Icon name="work-view" size={20} />}
      hue={hue}
      onCancel={onClose}
      cancelLabel={t('work-view.fermer')}
      primary={{ label: t('work-view.nouvelle-vue') }}
      onSubmit={onNew}
      footStart={
        <button type="button" className="tk-btn" disabled={!onSaveCurrent} onClick={onSaveCurrent}>
          <Icon name="plus" />
          {t('work-view.enregistrer-la-disposition')}
        </button>
      }
    >
      <ul className="wv-list">
        {views.map((view) => (
          <li key={view.id} className="wv-line">
            <span className="wv-shape" aria-hidden="true">
              <Icon name={SHAPE_ICONS[workViewShape(view)]} />
            </span>
            <span className="wv-line-text">
              <b>{view.name}</b>
              <small>{workViewLine(view, spaces)}</small>
            </span>
            <button type="button" className="tk-btn" aria-label={t('work-view.ouvrir-la-vue', { name: view.name })} onClick={() => onOpen(view)}>
              {t('work-view.ouvrir')}
            </button>
            <button type="button" className="tk-btn quiet icon" aria-haspopup="menu" aria-label={t('work-view.actions-de-la-vue', { name: view.name })} title={t('work-view.actions-de-la-vue', { name: view.name })} onClick={(event) => onMenu(view, event.currentTarget)}>
              <Icon name="more" />
            </button>
          </li>
        ))}
      </ul>
      <p className="wv-note">{t('work-view.ce-qu-elle-garde')}</p>
      {/* Why the button at the foot is off, and how to turn it on. */}
      {!onSaveCurrent && <p className="wv-note">{t('work-view.ouvrir-pour-enregistrer')}</p>}
    </Sheet>
  )
}
