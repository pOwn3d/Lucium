// The docked sidebar (« barre collée », shared/window-sidebar.ts): the sidebar of one window folded into a column of icons, at the side of the
// sidebar. At the top, the button of the sidebar and the commands of Today (« Ranger les onglets… », the reloads, « Tout archiver »); then the pinned tabs of the space, or its
// favourites when it has none (shared/docked-sidebar.ts), and the Today tabs; a click shows the site. The site on screen is raised, as its row is in the
// full sidebar (the ring of the accent is left to the keyboard focus); the unread count and the dot are those of the rows. The bubble of a tile says its
// name, its unread count and its shortcut. At the foot, the tools in the order of the full sidebar, « Nouvel onglet » and « Déplier ».

import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react'
import type { UiSnapshot } from '@shared/ipc'
import type { Space } from '@shared/model'
import { dockColumn, type DockTile } from '@shared/docked-sidebar'
import { canTidy } from '@shared/tab-grouping'
import { acceleratorKeys, effectiveAccelerator } from '@shared/keybindings'
import { platformOf } from '@shared/platform'
import { opensMenu } from '@shared/menu-key'
import { useFavoriteMoveKeys } from './favorite-move'
import { TOOLTIP_TEXT_MAX } from '@shared/tooltip'
import { t, tp } from '@shared/i18n'
import { tabStateLabel, type TabStateId } from '@shared/tab-state'
import { hostOf } from '@shared/url'
import { api } from './api'
import { rectOf } from './anchor'
import { TabIcon } from './SidebarRows'
import { PlusGlyph } from './sidebar-icons'
import { ask } from './ResourcePanel'
import { gaugeTip } from '@shared/resources'
import { reloadButtonBusy } from '@shared/reload-all'
import { ReloadButton } from './ReloadButton'
import { MediaPlayerButton } from './MediaPlayer'
import { ProxyPilotChip } from './ProxyPilotMark'
import { SpaceMark } from './SpaceMark'
import { Icon } from './ui/Icon'
import { ReloadAllIcon, ReloadSpaceIcon, SidebarIcon, UnfoldSidebarIcon } from './Toolbar'
import { tipProps } from './tooltip'
import './docked-sidebar.css'

/** The name of a tile, with what its page says: « WhatsApp · 12 non lus », « Slack · du nouveau », or the name alone. */
export function tileLabel(tile: Pick<DockTile, 'title' | 'url' | 'unread' | 'dot'>): string {
  const name = tile.title.trim() || tile.url
  if (tile.unread !== undefined) return tp('docked.non-lus', tile.unread, { name })
  return tile.dot ? t('docked.du-nouveau', { name }) : name
}

/** The bubble takes a short label only (shared/tooltip.ts): a long name is cut, the button keeps it whole. */
const bubbleText = (label: string, max = TOOLTIP_TEXT_MAX): string => (label.length > max ? `${label.slice(0, max - 1)}…` : label)

/** The words of the marks a tile wears, in the order of the states of a row. */
function tileStates(tile: Pick<DockTile, 'asleep' | 'frozen' | 'failed'>): string[] {
  const states: TabStateId[] = []
  if (tile.asleep) states.push('asleep')
  if (tile.frozen) states.push('frozen')
  if (tile.failed) states.push('error')
  return states.map(tabStateLabel)
}

/** The name a tile is said with: a private tab says so, which replaces what its badge says. */
const spokenLabel = (tile: Pick<DockTile, 'title' | 'url' | 'unread' | 'dot' | 'private'>): string =>
  tile.private === true ? t('docked.onglet-prive', { name: tileLabel(tile) }) : tileLabel(tile)

/** What VoiceOver reads of a tile: its name, its states, and for a tab its place among the tabs of the column (mock-up W14). */
export function tileName(tile: Pick<DockTile, 'title' | 'url' | 'unread' | 'dot' | 'private' | 'asleep' | 'frozen' | 'failed'>, place?: { index: number; total: number }): string {
  const name = [spokenLabel(tile), ...tileStates(tile)].join(', ')
  return place ? t('docked.onglet-position', { name, index: place.index, total: place.total }) : name
}

/** The bubble of a tile: its name, its states, then the domain of its page (mock-up W01). A long name is cut, never the domain. */
export function tileBubble(tile: Pick<DockTile, 'title' | 'url' | 'unread' | 'dot' | 'private' | 'asleep' | 'frozen' | 'failed'>): string {
  // A page without a title is already named by its address.
  const host = tile.title.trim() ? hostOf(tile.url) : ''
  const rest = [...tileStates(tile), ...(host ? [host] : [])].map((part) => ` · ${part}`).join('')
  return bubbleText(bubbleText(spokenLabel(tile), Math.max(1, TOOLTIP_TEXT_MAX - rest.length)) + rest)
}

function Tile({ tile, place, keys, side, onOpen, onMenu, onMoveKey }: { tile: DockTile; place?: { index: number; total: number }; keys: string[]; side: 'left' | 'right'; onOpen: () => void; onMenu: (event: MouseEvent<HTMLButtonElement> | KeyboardEvent<HTMLButtonElement>) => void; onMoveKey?: (event: KeyboardEvent<HTMLButtonElement>) => boolean }) {
  return (
    <button
      className={`dock-tile ${tile.active ? 'active' : ''} ${tile.asleep ? 'asleep' : ''}${tile.frozen ? ' frozen' : ''}`}
      data-tile={`${tile.kind}:${tile.id}`}
      aria-label={tileName(tile, place)}
      aria-current={tile.active ? 'page' : undefined}
      {...tipProps(tileBubble(tile), keys.length > 0 ? keys : undefined, undefined, side)}
      onClick={onOpen}
      onContextMenu={onMenu}
      onKeyDown={(event) => {
        if (onMoveKey?.(event)) return
        if (opensMenu(event)) onMenu(event)
      }}
    >
      <TabIcon tab={tile} developer={false} asleep={tile.asleep} frozen={tile.frozen} failed={tile.failed} quiet />
      {tile.unread !== undefined && (
        <span className="dock-badge" aria-hidden="true">
          {tile.unread}
        </span>
      )}
      {tile.unread === undefined && tile.dot && <span className="dock-dot" aria-hidden="true" />}
    </button>
  )
}

/** `right`: the column is at the right of the window (its bubbles open to the left, on the page; its marks face the page). */
export function DockedSidebar({ snapshot, space, right }: { snapshot: UiSnapshot; space: Space; right: boolean }) {
  const { state, runtime } = snapshot
  const act = api()
  const platform = platformOf(snapshot.platform)
  const column = dockColumn(state, space.id, runtime, platform)
  const keysOf = (accelerator: string | undefined): string[] => acceleratorKeys(accelerator, platform)
  // A tile's tooltip opens beside it, on the side of the page.
  const side = right ? 'left' : 'right'
  const moveFavorite = useFavoriteMoveKeys(column.favorites.map((f) => f.id))
  const open = (tile: DockTile) => void act.dispatch(tile.kind === 'favorite' ? { type: 'favorite/open', id: tile.id, spaceId: space.id } : { type: 'tab/select', id: tile.id })
  // A right click on a tile is the menu of that favourite or tab, as on the full sidebar; its sheets (Renommer…) hang from the tile.
  const menuOf = (tile: DockTile) => (event: MouseEvent<HTMLButtonElement> | KeyboardEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    act.showMenu(tile.kind === 'favorite' ? { kind: 'favorite', id: tile.id, anchor: rectOf(event.currentTarget) } : { kind: 'tab', id: tile.id, anchor: rectOf(event.currentTarget) })
  }
  const tabs = [...column.pinned, ...column.today]
  const placeOf = (item: DockTile) => (item.kind === 'tab' ? { index: tabs.indexOf(item) + 1, total: tabs.length } : undefined)
  const tile = (item: DockTile) => <Tile key={`${item.kind}:${item.id}`} tile={item} place={placeOf(item)} keys={keysOf(item.shortcut)} side={side} onOpen={() => open(item)} onMenu={menuOf(item)} onMoveKey={item.kind === 'favorite' ? (event) => moveFavorite(event, item.id) : undefined} />
  // The name and the bubble of the ring of the memory are one sentence: what it measures, then what a press does.
  const gaugeName = t('resources.jauge-gestionnaire', { value: bubbleText(gaugeTip(snapshot.memoryGauge)) })
  return (
    <nav
      className={`sidebar docked-sidebar ${right ? 'at-right' : 'at-left'}`}
      aria-label={t('docked.colonne', { name: space.name })}
      // A right click on the column itself is the one on the full sidebar: « Barre de cette fenêtre » (« Déplier la barre »), then the menu of the space.
      // No key: the column takes no focus of its own; the menu of the space is the one of the space button, which has it.
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest('button')) return
        e.preventDefault()
        act.showMenu({ kind: 'space', id: space.id, sidebar: true })
      }}
    >
      {/* The head: the button that hides the sidebar, then the commands of the header of Today, in its order. */}
      <div className="dock-head">
        <button type="button" className="dock-tool" aria-label={t('sidebar.masquer-la-barre-laterale')} {...tipProps(t('sidebar.masquer-la-barre-laterale'), keysOf(effectiveAccelerator('toggleSidebar', state.settings.keyBindings, platform)), undefined, side)} onClick={() => void act.dispatch({ type: 'settings/update', patch: { sidebarVisible: false } })}>
          <SidebarIcon />
        </button>
        {!snapshot.private && canTidy(state, space.id) && (
          <button type="button" className="dock-tool dock-tidy" aria-label={t('sidebar.ranger-les-onglets')} {...tipProps(t('sidebar.ranger-les-onglets'), undefined, undefined, side)} onClick={() => act.openOverlay({ panel: 'tidy', spaceId: space.id })}>
            <Icon name="tidy" />
          </button>
        )}
        {state.settings.showReloadAllButton && (
          <>
            <ReloadButton className="dock-tool sidebar-reload-all" label={t('sidebar.actualiser-tous-les-onglets-de-tous-les-espaces')} run={reloadButtonBusy(snapshot.reloadRun) ? snapshot.reloadRun : undefined} onClick={() => act.reloadAllTabs(true)}>
              <ReloadAllIcon />
            </ReloadButton>
            <ReloadButton className="dock-tool sidebar-reload-all sidebar-reload-space" label={t('sidebar.actualiser-les-onglets-de-cet-espace')} run={reloadButtonBusy(snapshot.reloadRun, space.id) ? snapshot.reloadRun : undefined} onClick={() => act.reloadSpaceTabs()}>
              <ReloadSpaceIcon />
            </ReloadButton>
          </>
        )}
        <button type="button" className="dock-tool dock-clear" aria-label={t('sidebar.tout-archiver')} {...tipProps(t('sidebar.tout-archiver'), keysOf(effectiveAccelerator('clearToday', state.settings.keyBindings, platform)), undefined, side)} disabled={column.today.length === 0} onClick={() => void act.dispatch({ type: 'today/clear' })}>
          <Icon name="clean" />
        </button>
      </div>
      <div className="dock-tiles">
        {column.favorites.map(tile)}
        {column.pinned.map(tile)}
        {column.favorites.length + column.pinned.length > 0 && <div className="dock-divider" role="separator" />}
        {column.today.map(tile)}
        <button type="button" className="dock-new" aria-label={t('sidebar.nouvel-onglet')} {...tipProps(t('sidebar.nouvel-onglet'), keysOf(effectiveAccelerator('newTab', state.settings.keyBindings, platform)), undefined, side)} onClick={() => act.openOverlay({ panel: 'commandbar', mode: 'new', initial: '' })}>
          <PlusGlyph size={16} />
        </button>
      </div>
      {/* The foot, as a column (SPEC § 5.7): the media player's button first (a bar has no room here: its controls open in a popover), the tile of the space, then the
          tools stacked. Their bubbles open towards the page, with the title. */}
      <div className="dock-tools">
        <MediaPlayerButton state={state} runtime={runtime} className="dock-tool dock-player" bubble={(label) => tipProps(label, undefined, undefined, side)} />
        {!snapshot.private && (
          <button
            type="button"
            className="dock-tool dock-space"
            aria-haspopup="menu"
            aria-label={t('sidebar.bottom.space-list', { name: space.name })}
            {...tipProps(t('sidebar.bottom.space-list', { name: space.name }), undefined, undefined, side)}
            onClick={(event) => act.openOverlay({ panel: 'spacelist', anchor: rectOf(event.currentTarget) })}
            onContextMenu={(event) => {
              event.preventDefault()
              event.stopPropagation()
              act.showMenu({ kind: 'space', id: space.id })
            }}
            onKeyDown={(event) => {
              if (!opensMenu(event)) return
              event.preventDefault()
              act.showMenu({ kind: 'space', id: space.id })
            }}
          >
            <span className="space-tile">
              <span className="space-mark">
                <SpaceMark space={space} className="in-footer" />
              </span>
            </span>
          </button>
        )}
        <button className="dock-tool" aria-label={t('sidebar.bottom.archive')} {...tipProps(t('sidebar.bottom.archive'), keysOf(effectiveAccelerator('archive', state.settings.keyBindings, platform)), undefined, side)} onClick={() => act.openOverlay({ panel: 'archive' })}>
          <Icon name="archive" />
        </button>
        {!snapshot.private && (
          <button className="dock-tool" aria-label={t('sidebar.bottom.history')} {...tipProps(t('sidebar.bottom.history'), keysOf(effectiveAccelerator('history', state.settings.keyBindings, platform)), undefined, side)} onClick={() => act.openOverlay({ panel: 'history' })}>
            <Icon name="history" />
          </button>
        )}
        {!snapshot.private && (
          <button className="dock-tool" aria-label={t('menu.lire-plus-tard')} {...tipProps(t('menu.lire-plus-tard'), keysOf(effectiveAccelerator('readLaterList', state.settings.keyBindings, platform)), undefined, side)} onClick={() => act.openOverlay({ panel: 'readlater' })}>
            <Icon name="book" />
          </button>
        )}
        {!snapshot.private && (
          <button className="dock-tool" aria-label={t('sidebar.bottom.library')} {...tipProps(t('sidebar.bottom.library'), undefined, undefined, side)} onClick={() => act.openOverlay({ panel: 'filelibrary' })}>
            <Icon name="library" />
          </button>
        )}
        {/* The proxy of an extension: the column has no room for its banner, a click unfolds the sidebar, where « Arrêter » is. */}
        {!snapshot.private && (
          <ProxyPilotChip
            settings={state.settings}
            profileId={space.profileId}
            extensions={snapshot.extensions}
            className="dock-tool dock-proxy"
            bubble={(label) => tipProps(label, undefined, undefined, side)}
            onOpen={() => {
              void act.dispatch({ type: 'extension/fold-proxy-mark', profileId: space.profileId, folded: false })
              act.windowSidebar({ op: 'dock', docked: false })
            }}
          />
        )}
        <button className="dock-tool" aria-label={t('sidebar.bottom.downloads')} {...tipProps(t('sidebar.bottom.downloads'), keysOf(effectiveAccelerator('downloads', state.settings.keyBindings, platform)), undefined, side)} onClick={() => act.openOverlay({ panel: 'downloads' })}>
          <Icon name="download" />
        </button>
        {/* The ring of the memory: the column has no room for the panel of the heaviest tabs, a click opens the task manager. */}
        {!snapshot.private && state.settings.resourceGauge && (
          <button type="button" className={`dock-tool rg-gauge ${snapshot.memoryGauge?.warn ? 'warn' : ''}`} aria-label={gaugeName} {...tipProps(gaugeName, undefined, undefined, side)} style={{ '--p': snapshot.memoryGauge?.percent ?? 0 } as CSSProperties} onClick={() => void ask({ kind: 'task-manager' })}>
            <span className="rg-ring" aria-hidden="true" />
          </button>
        )}
        {!snapshot.private && (
          <button className="dock-tool" aria-label={t('sidebar.bottom.new-space')} {...tipProps(t('sidebar.bottom.new-space'), undefined, undefined, side)} onClick={(event) => act.openOverlay({ panel: 'plus', anchor: rectOf(event.currentTarget) })}>
            <Icon name="space-new" />
          </button>
        )}
        <button className="dock-tool" aria-label={t('sidebar.nouvel-onglet')} {...tipProps(t('sidebar.nouvel-onglet'), keysOf(effectiveAccelerator('newTab', state.settings.keyBindings, platform)), undefined, side)} onClick={() => act.openOverlay({ panel: 'commandbar', mode: 'new', initial: '' })}>
          <PlusGlyph size={16} />
        </button>
        <button className="dock-tool dock-unfold" aria-label={t('docked.deplier-la-barre')} {...tipProps(t('docked.deplier-la-barre'), keysOf(effectiveAccelerator('dockSidebar', state.settings.keyBindings, platform)), undefined, side)} onClick={() => act.windowSidebar({ op: 'dock', docked: false })}>
          <UnfoldSidebarIcon />
        </button>
      </div>
      {/* The edge that faces the page: a double-click gives the full sidebar back, as one on the full sidebar's edge docks it. */}
      <div className="dock-edge" aria-hidden="true" onDoubleClick={() => act.windowSidebar({ op: 'dock', docked: false })} />
    </nav>
  )
}
