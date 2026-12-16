import { SIDE_PANEL_HEADER_HEIGHT, WEB_PANEL_HEADER_HEIGHT } from '@shared/ipc'
import { lightsRoom } from '@shared/frame-layout'
import { t } from '@shared/i18n'
import { SIDE_PANEL_WIDTH_MAX, SIDE_PANEL_WIDTH_MIN } from '@shared/model'
import { startDrag } from './drag'
import { IconButton } from './ui/controls'
import { SizedIcon } from './ui/SizedIcon'

/** The first letter of a panel's name, upper case, for the tile that stands for an icon (a name with no letter shows a point). */
export function sidePanelInitial(name: string): string {
  const first = [...name.trim()][0]
  return first ? first.toUpperCase() : '·'
}

/** How far an arrow moves the edge of the panel, in pixels; four times as far with Shift. */
const STEP = 16

/**
 * The width of the docked panel after a key pressed on its edge, or null for a key the edge does not use. The arrow that points away from the
 * panel widens it (← when the panel is at the right of the page, → when it is at the left); Home and End go to the narrowest and the widest.
 */
export function sidePanelKeyWidth(width: number, key: string, panelAtLeft: boolean, large = false): number | null {
  const clamp = (value: number): number => Math.min(SIDE_PANEL_WIDTH_MAX, Math.max(SIDE_PANEL_WIDTH_MIN, Math.round(value)))
  const step = large ? STEP * 4 : STEP
  switch (key) {
    case 'ArrowLeft':
      return clamp(width + (panelAtLeft ? -step : step))
    case 'ArrowRight':
      return clamp(width + (panelAtLeft ? step : -step))
    case 'Home':
      return SIDE_PANEL_WIDTH_MIN
    case 'End':
      return SIDE_PANEL_WIDTH_MAX
    default:
      return null
  }
}

/** The sites a space keeps for its web panel: one tile each, the open one ringed, and « + » to keep the page on screen. */
export interface PanelSites {
  items: ReadonlyArray<{ id: string; title: string }>
  openId: string
  onOpen: (id: string) => void
  /** Absent when the page on screen cannot be kept (already there, not a web page, the list full). */
  onAdd?: (() => void) | undefined
}

function SiteRow({ sites }: { sites: PanelSites }) {
  return (
    <div className="side-panel-sites" role="group" aria-label={t('app.sites-du-panneau')}>
      {sites.items.map((site) => (
        <button key={site.id} type="button" className="side-panel-site" title={site.title} aria-label={site.title} aria-pressed={site.id === sites.openId} onClick={() => site.id !== sites.openId && sites.onOpen(site.id)}>
          {sidePanelInitial(site.title)}
        </button>
      ))}
      <button type="button" className="side-panel-site add" title={t('app.ajouter-la-page-au-panneau')} aria-label={t('app.ajouter-la-page-au-panneau')} disabled={!sites.onAdd} onClick={sites.onAdd}>
        <SizedIcon name="plus" size={12} />
      </button>
    </div>
  )
}

/** The second line of a web panel: where it is, the space it belongs to, and the few ways to move in it. */
export interface PanelNav {
  address: string
  space: string
  canGoBack: boolean
  onBack: () => void
  onReload: () => void
  onOpenInTab: () => void
}

/**
 * What the shell draws round the panel docked beside the page (an extension's side panel, a web panel): its header, with its name and the
 * button that closes it, and the edge that sets its width. The edge is a window splitter: dragged, or moved from the keyboard (← →, Home, End),
 * and a screen reader reads the width.
 */
export function SidePanelFrame({ name, width, margin, panelAtLeft, lights = true, onClose, onWidth, sites, nav }: { name: string; width: number; margin: number; panelAtLeft: boolean; lights?: boolean; onClose: () => void; onWidth: (width: number) => void; sites?: PanelSites | undefined; nav?: PanelNav | undefined }) {
  return (
    <>
      {/* Mirrored, the header starts under the traffic lights (where the system has some): the title keeps clear of them. */}
      <div className={`lu side-panel-header${nav ? ' two-lines' : ''}`} style={{ width, height: nav ? WEB_PANEL_HEADER_HEIGHT : SIDE_PANEL_HEADER_HEIGHT, ...(panelAtLeft ? { paddingLeft: 14 + lightsRoom({ sidebarRight: true, x: 8, lights }) } : {}) }}>
        {sites ? (
          <>
            <SiteRow sites={sites} />
            {/* The tiles show a letter only: the name is said to a screen reader, the address of the second line says where the panel is. */}
            <span className="side-panel-title sr-only">{name}</span>
          </>
        ) : (
          <>
            {/* The extension has no icon here yet: its first letter in a tile of 22 px, as the handoff draws an extension without one (§ 14). */}
            <span className="side-panel-mark" aria-hidden="true">
              {sidePanelInitial(name)}
            </span>
            <span className="side-panel-title">{name}</span>
          </>
        )}
        {nav && <IconButton icon="external" label={t('app.ouvrir-le-panneau-dans-un-onglet')} onClick={nav.onOpenInTab} />}
        <IconButton icon="close" label={t('app.fermer-le-panneau')} onClick={onClose} />
        {nav && (
          <div className="side-panel-nav">
            <IconButton icon="back" label={t('app.reculer-dans-le-panneau')} disabled={!nav.canGoBack} onClick={nav.onBack} />
            <IconButton icon="reload" label={t('app.actualiser-le-panneau')} onClick={nav.onReload} />
            <span className="side-panel-address">{nav.address}</span>
            <span className="side-panel-space">{t('app.panneau-de-l-espace-name', { name: nav.space })}</span>
          </div>
        )}
      </div>
      <div
        className="side-panel-resize"
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={t('app.redimensionner-le-panneau')}
        aria-valuenow={Math.round(width)}
        aria-valuemin={SIDE_PANEL_WIDTH_MIN}
        aria-valuemax={SIDE_PANEL_WIDTH_MAX}
        aria-valuetext={t('app.largeur-du-panneau', { width: Math.round(width) })}
        style={panelAtLeft ? { left: margin + width } : { right: margin + width }}
        onPointerDown={(e) => {
          e.preventDefault()
          e.currentTarget.focus({ preventScroll: true })
          startDrag((event) => onWidth(panelAtLeft ? event.clientX - margin : window.innerWidth - margin - event.clientX))
        }}
        onKeyDown={(e) => {
          if (e.metaKey || e.ctrlKey || e.altKey) return
          const next = sidePanelKeyWidth(width, e.key, panelAtLeft, e.shiftKey)
          if (next === null) return
          e.preventDefault()
          onWidth(next)
        }}
      />
    </>
  )
}
