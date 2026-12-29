import { useAppMenuKey } from './AppMenuButton'
import { RoundedBands } from './RoundedBands'
import { HeldPage } from './HeldPage'
import { CallAway } from './CallAway'
import { useSidebarWidth, useWindowWidth } from './window-width'
import { activeTab } from '@shared/sidebar'
import { webPanelAddress, webPanelRefusal } from '@shared/web-panels'
import { EmptyWindow } from './EmptyWindow'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { PRIVATE_BACKGROUND } from '@shared/private-window'
import type { RuntimeState, SplitGrid, SplitView, TabItem } from '@shared/model'
import { getLanguage } from '@shared/i18n'
import { SPLIT_GAP, balancePair, dividerKeyRatios, dividerValues, gridDividerValues, gridDividers, gridKeyShare, gridRoom, isGridCount, paneContent, resizeRatios, resizeShare, splitBarRect, splitDividers, splitLayout, splitPaneStage, type GridAxis } from '@shared/split'
import { PANE_BAR_HEIGHT, type UiSnapshot } from '@shared/ipc'
import { DOCK_WIDTH, cardLeftUnderLights, cardRightGap, lightsRoom, shownPanelWidth, toolbarLeading } from '@shared/frame-layout'
import { sidebarPlacement } from '@shared/window-sidebar'
import { drawnLook, isTranslucent, pageMargin, windowLookVars, type SystemLook } from '@shared/window-look'
import { zoomMark } from '@shared/site-zoom'
import { resolveAppearance, themeVars } from '@shared/theme'
import { readyThemeRoleVars, spaceColorVars, spaceInkVars } from '@shared/theme-roles'
import { effectiveAccelerator, formatAccelerator, toolbarKeys, toolbarSuffixes, type ToolbarKeys, type ToolbarSuffixes } from '@shared/keybindings'
import { PLATFORM_FACTS, platformOf } from '@shared/platform'
import { api, useSnapshot } from './api'
import { Toolbar } from './Toolbar'
import { PaneBar } from './PaneBar'
import { expandPaneAction } from '@shared/split-expand'
import { startDrag } from './drag'
import { SidePanelFrame } from './SidePanelFrame'
import { LocalSiteStrip } from './LocalSiteStrip'
import { PdfOcrRoom } from './PdfOcrRoom'
import { localStripPresent } from '@shared/local-site'
import { PhoneBar } from './PhoneBar'
import { PhoneNote } from './PhoneNote'
import { PHONE_DEVICES, phoneNoteZoom, phoneSize } from '@shared/phone-preview'
import { LockScreen } from './LockScreen'
import { SplitBar, SyncGlyph } from './SplitBar'
import { dragShareLabel, hasRatioPicker, opensRatioPicker, ratioPickerAnchor } from '@shared/split-bar'
import { FLOATING, Sidebar } from './Sidebar'
import { versionWaiting } from './update-mark'
import './window.css'
import './sidebar-right.css'
import { useSystemDark } from './system-dark'
import { useSystemLook } from './system-look'
import { useControlsOverlay } from './window-controls'
import { WindowMenuBar } from './WindowMenuBar'
import { menuBarShown, menuButtonNeeded, sidebarHoldsMenu, stripHoldsMenu, stripUnderControls } from '@shared/window-controls'
import './window-controls.css'

/**
 * The two dividers of a grid (shared/split.ts `gridDividers`): the column one sets the width of the left column, the row one the height of the top
 * row, for every pane at once. Dragged, or from the keyboard (← → for the columns, ↑ ↓ for the rows, Home, End, Enter); a double-click shares equally.
 */
function GridDividers({ split, grid, room, linked }: { split: SplitView; grid: SplitGrid; room: { width: number; height: number }; linked: boolean }) {
  const send = (axis: GridAxis, share: number) => void api().dispatch({ type: 'split/grid', id: split.id, column: axis === 'column' ? share : grid.column, row: axis === 'row' ? share : grid.row })
  return (
    <>
      {gridDividers(room, grid, split.tabIds.length, SPLIT_GAP, PANE_BAR_HEIGHT).map((d) => {
        const column = d.axis === 'column'
        const share = column ? grid.column : grid.row
        const values = gridDividerValues(share)
        return (
          <div
            key={d.axis}
            // The same splitter as between two panes: a column divider is a vertical line that moves sideways.
            className={`divider ${column ? 'horizontal' : 'vertical'}`}
            role="separator"
            tabIndex={0}
            aria-orientation={column ? 'vertical' : 'horizontal'}
            aria-label={t(column ? 'split-bar.redimensionner-les-colonnes' : 'split-bar.redimensionner-les-rangees')}
            aria-valuenow={values.now}
            aria-valuemin={values.min}
            aria-valuemax={values.max}
            aria-valuetext={t(column ? 'split-bar.valeur-des-colonnes' : 'split-bar.valeur-des-rangees', { a: values.first, b: values.second })}
            // Its grip sits in the middle of its first stretch: in 2 × 2 the two dividers cross in the middle.
            style={{ left: d.rect.x, top: d.rect.y, width: d.rect.width, height: d.rect.height, [column ? '--grip-y' : '--grip-x']: `${d.grip}px` } as CSSProperties}
            onPointerDown={(e) => {
              e.preventDefault()
              e.currentTarget.focus({ preventScroll: true })
              const origin = column ? e.clientX : e.clientY
              const available = gridRoom(room, d.axis, SPLIT_GAP, PANE_BAR_HEIGHT)
              startDrag((event) => {
                if (available <= 0) return
                send(d.axis, resizeShare(share, ((column ? event.clientX : event.clientY) - origin) / available))
              })
            }}
            onDoubleClick={() => send(d.axis, 0.5)}
            onKeyDown={(e) => {
              const next = gridKeyShare(share, e.key, d.axis, e.metaKey || e.ctrlKey || e.altKey)
              if (next === null) return
              e.preventDefault()
              send(d.axis, next)
            }}
          >
            {linked && (
              <span className="divider-sync" aria-hidden="true">
                <SyncGlyph size={12} />
              </span>
            )}
          </div>
        )
      })}
    </>
  )
}

/**
 * Drag handles in the gaps between the panes of a split view, and under the panes the layout bar of a split view of two. The panes
 * themselves are native views above this layer; the strip of the bar is the part of the stage they leave free.
 */
export function SplitDividers({ split, tabs, activeId, runtime, draggable, stageLeft, lights = true, controls = false, menu = controls, scrollSync, synced, keys, suffixes, badges = false, uiScale = 100, spaceLocked = false }: { split: SplitView; tabs: TabItem[]; activeId: string | undefined; runtime: RuntimeState; draggable: boolean; stageLeft: number | null; lights?: boolean; controls?: boolean; /** The button ☰ is in the bar (not at the head of the sidebar): `sidebarHoldsMenu`. */ menu?: boolean; scrollSync: boolean; synced: boolean; keys?: ToolbarKeys | undefined; suffixes?: ToolbarSuffixes | undefined; /** Setting `tabStateBadges`: the line of a page that loads, at the foot of its bar. */ badges?: boolean; uiScale?: number; spaceLocked?: boolean }) {
  const act = api()
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const horizontal = split.orientation === 'horizontal'
  // The shell lays the panes out in the same room: the stage less the strip of the bar (shared/split.ts).
  const room = splitPaneStage(size, split)
  const panes = splitLayout(room, split, undefined, PANE_BAR_HEIGHT)
  // A grid has its own two dividers, which each move a whole column or row.
  const grid = split.grid && isGridCount(split.tabIds.length) ? split.grid : null
  const dividers = grid ? [] : splitDividers(panes, split.orientation)
  const available = (horizontal ? room.width : room.height) - (horizontal ? SPLIT_GAP : SPLIT_GAP + PANE_BAR_HEIGHT) * (split.ratios.length - 1)
  const strip = splitBarRect(size, split)
  // Linked scrolling shows as a badge on the divider, but only while the setting that offers it is on.
  const linked = scrollSync && synced
  // While the divider of a split view of two is dragged, a bubble says the shares (« 62 / 38 »). It sits in the strip under the panes, the only
  // part of the stage no page is drawn over, under the divider.
  const [dragging, setDragging] = useState(false)
  const bubble = dragging && strip ? dragShareLabel(split) : null
  const bubbleX = dividers[0] && horizontal ? dividers[0].x + dividers[0].width / 2 : (strip?.width ?? 0) / 2
  // The popover of proportions (SPEC § 18.5), hung from the handle of the divider it was asked from.
  const openRatios = (divider: HTMLElement) => {
    const { x, y, width, height } = divider.getBoundingClientRect()
    act.openOverlay({ panel: 'splitratios', splitId: split.id, anchor: ratioPickerAnchor({ x, y, width, height }, split.orientation) })
  }

  return (
    <div ref={ref} className="split-layer">
      {panes.map((pane, i) => {
        const tab = tabs.find((t) => t.id === split.tabIds[i])
        return (
          <PaneBar
            key={`${split.tabIds[i]}:${getLanguage()}`}
            tab={tab}
            runtime={runtime}
            focused={tab?.id === activeId}
            draggable={draggable}
            badges={badges}
            // With the sidebar at the right the traffic lights are over the page card: the bar that starts under them keeps clear (a bar of a
            // lower row, in a stack or a grid, is not under them).
            leading={stageLeft === null || pane.y > 0 ? 0 : lightsRoom({ sidebarRight: true, x: stageLeft + pane.x, lights })}
            // Windows: the bar at the window's top left holds the button ☰, the one at the top right leaves the buttons of the system room (a bar of a lower row is under neither).
            menu={menu && stripHoldsMenu(pane)}
            underControls={controls && stripUnderControls(pane, room)}
            keys={keys}
            suffixes={suffixes}
            // Each bar sits right above its own page; one of the top row, at the foot of the row the window keeps above the stage.
            style={{ left: pane.x, width: pane.width, top: pane.y - PANE_BAR_HEIGHT }}
            onSelect={() => tab && void act.dispatch({ type: 'tab/select', id: tab.id })}
            onClose={() => {
              if (!tab) return
              // Closing the pane of a PDF being read stops the reading.
              if (runtime.tabs[tab.id]?.pdfOcr?.step === 'reading') act.pdfOcrAction(tab.id, 'stop')
              void act.dispatch({ type: 'split/remove', tabId: tab.id })
            }}
            onExpand={() => {
              const action = tab ? expandPaneAction(split, tab.id) : null
              if (action) void act.dispatch(action)
            }}
          />
        )
      })}
      {/* Each card has its own edge (1 px); the focused one's ring is drawn over it, 1.5 px: the bar and the page, 2 px in (the shell insets that page by the same 2 px). */}
      {panes.map((pane, i) => (
        <div key={`edge-${split.tabIds[i]}`} className="pane-edge" style={{ left: pane.x, top: pane.y - PANE_BAR_HEIGHT, width: pane.width, height: pane.height + PANE_BAR_HEIGHT }} />
      ))}
      {panes.map((pane, i) => (
        <div key={`ring-${split.tabIds[i]}`} className="pane-ring" style={{ left: pane.x, top: pane.y - PANE_BAR_HEIGHT, width: pane.width, height: pane.height + PANE_BAR_HEIGHT, visibility: split.tabIds[i] === activeId ? 'visible' : 'hidden' }} />
      ))}
      {/* « Aperçu mobile »: each pane in preview says so beside its phone. The box is the one the shell centres that phone in. */}
      {panes.map((pane, i) => {
        const id = split.tabIds[i]!
        const phoneZoom = phoneNoteZoom(runtime.tabs[id], spaceLocked)
        if (phoneZoom === undefined) return null
        const page = paneContent(pane, id === activeId)
        return (
          <div key={`phone-${id}`} className="phone-slot" style={{ left: page.x, top: page.y, width: page.width, height: page.height }}>
            <PhoneNote zoom={phoneZoom} size={phoneSize(runtime.tabs[id]!.phonePreview)} uiScale={uiScale} onLeave={() => act.togglePhonePreview(id)} />
          </div>
        )
      })}
      {/* A scanned PDF stays inside its pane: the box is the one the shell takes the room from. */}
      {panes.map((pane, i) => {
        const id = split.tabIds[i]!
        const pdfOcr = runtime.tabs[id]?.pdfOcr
        if (!pdfOcr || spaceLocked) return null
        const page = paneContent(pane, id === activeId)
        return (
          <div key={`pdf-ocr:${id} ${tabs.find((t) => t.id === id)?.url}`} className="pdf-ocr-slot" style={{ left: page.x, top: page.y, width: page.width, height: page.height }}>
            <PdfOcrRoom tabId={id} state={pdfOcr} width={page.width} split />
          </div>
        )
      })}
      {dividers.map((d, i) => {
        const values = dividerValues(split.ratios, i)
        return (
          <div
            key={i}
            // A divider is a window splitter: it takes the keyboard (← → side by side, ↑ ↓ stacked, by 5 %), and a screen reader reads both shares. Between two
            // panes a double click or Enter opens the popover of proportions; between more, they share the two neighbours equally.
            className={`divider ${split.orientation}`}
            role="separator"
            tabIndex={0}
            aria-orientation={horizontal ? 'vertical' : 'horizontal'}
            aria-label={t('split-bar.redimensionner-les-volets')}
            aria-keyshortcuts={hasRatioPicker(split) ? 'Enter' : undefined}
            {...(values ? { 'aria-valuenow': values.now, 'aria-valuemin': values.min, 'aria-valuemax': values.max, 'aria-valuetext': t('split-bar.valeur-des-volets', { first: i + 1, second: i + 2, a: values.first, b: values.second }) } : {})}
            style={{ left: d.x, top: d.y, width: d.width, height: d.height }}
            onPointerDown={(e) => {
              e.preventDefault()
              e.currentTarget.focus({ preventScroll: true })
              const origin = horizontal ? e.clientX : e.clientY
              const startRatios = split.ratios
              setDragging(true)
              startDrag(
                (event) => {
                  if (available <= 0) return
                  const delta = ((horizontal ? event.clientX : event.clientY) - origin) / available
                  void api().dispatch({ type: 'split/ratios', id: split.id, ratios: resizeRatios(startRatios, i, delta) })
                },
                () => setDragging(false)
              )
            }}
            onDoubleClick={(e) => (hasRatioPicker(split) ? openRatios(e.currentTarget) : void api().dispatch({ type: 'split/ratios', id: split.id, ratios: balancePair(split.ratios, i) }))}
            onKeyDown={(e) => {
              if (opensRatioPicker(split, e.key, e.metaKey || e.ctrlKey || e.altKey)) {
                e.preventDefault()
                openRatios(e.currentTarget)
                return
              }
              const next = dividerKeyRatios(split.ratios, i, e.key, split.orientation, e.metaKey || e.ctrlKey || e.altKey)
              if (!next) return
              e.preventDefault()
              void api().dispatch({ type: 'split/ratios', id: split.id, ratios: next })
            }}
          >
            {linked && (
              <span className="divider-sync" aria-hidden="true">
                <SyncGlyph size={12} />
              </span>
            )}
          </div>
        )
      })}
      {grid && <GridDividers split={split} grid={grid} room={room} linked={linked} />}
      {strip && <SplitBar split={split} scrollSync={scrollSync} synced={synced} style={{ left: strip.x, top: strip.y, width: strip.width, height: strip.height }} />}
      {bubble && strip && (
        <div className="split-share-bubble num" style={{ left: strip.x + bubbleX, top: strip.y + strip.height / 2 }} aria-hidden="true">
          {bubble}
        </div>
      )}
    </div>
  )
}

const EXTENSION_ID = /^[a-p]{32}$/

/**
 * A click on an extension icon of the toolbar opens that extension's side panel when it asked for it
 * (`chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`). The click is caught before it reaches the
 * icon, so the extension does not also get an `action.onClicked` it never meant to handle.
 */
function useActionClickPanels(panelOnClick: Record<string, boolean> | undefined): void {
  const behavior = useRef(panelOnClick)
  behavior.current = panelOnClick
  useEffect(() => {
    const onClick = (event: globalThis.MouseEvent) => {
      const path = event.composedPath() as HTMLElement[]
      if (!path.some((el) => el.tagName === 'BROWSER-ACTION-LIST')) return
      const id = path.find((el) => typeof el.id === 'string' && EXTENSION_ID.test(el.id))?.id
      if (!id || behavior.current?.[id] !== true) return
      event.stopPropagation()
      event.preventDefault()
      api().openSidePanel(id)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
}

/**
 * A private window keeps its own ground, darker than the tint any space gives (§ 18.3 would make it look like one more dark space): the colour its native
 * window is opened on. A guest window is private underneath and keeps the colour of its theme.
 */
const privateGround = (snapshot: { private?: boolean; guest?: boolean }): Record<string, string> => (snapshot.private && !snapshot.guest ? { '--espace': PRIVATE_BACKGROUND } : {})

export function App() {
  const snapshot = useSnapshot()
  const systemDark = useSystemDark()
  const systemLook = useSystemLook()
  useActionClickPanels(snapshot?.state.sidePanelBehavior)
  useAppMenuKey()
  if (!snapshot || snapshot.state.spaces.length === 0) return null
  // Locked, the window is the lock screen and nothing else (the state it was given is a skeleton). The floating sidebar's own surface stays empty.
  if (snapshot.lock?.appLocked) return FLOATING ? null : <LockScreen snapshot={snapshot} kind="app" systemDark={systemDark} />
  return <Shell snapshot={snapshot} systemDark={systemDark} systemLook={systemLook} />
}

function Shell({ snapshot, systemDark, systemLook }: { snapshot: UiSnapshot; systemDark: boolean; systemLook: SystemLook }) {
  const { state, runtime, sidePanel } = snapshot
  const act = api()
  // Windows: the buttons of the system lie over the window's top right and the window has no menu bar (window-controls.ts); false on every other system, and on the
  // floating copy of the sidebar, which is a surface of its own.
  const controls = useControlsOverlay(true)
  const windowWidth = useWindowWidth()
  const sidebarWidth = useSidebarWidth(state.settings.sidebarWidth, FLOATING, pageMargin(state.settings))
  const lights = PLATFORM_FACTS[platformOf(snapshot.platform)].trafficLights
  // Windows, Linux: the window draws its menu bar above the page, which starts one row lower (shared/frame-layout.ts `stageTop`).
  const menuBar = menuBarShown(PLATFORM_FACTS[platformOf(snapshot.platform)], state.settings)
  const space = state.spaces.find((s) => s.id === state.activeSpaceId) ?? state.spaces[0]!
  const activeId = state.activeTabBySpace[space.id]
  const current = state.tabs.find((t) => t.spaceId === space.id && t.id === activeId)
  const activeSplit = current ? state.splits.find((sp) => sp.tabIds.includes(current.id)) : undefined
  const sidebarVisible = state.settings.sidebarVisible
  // A locked space shows its lock instead of its page, with no toolbar over it.
  const spaceLocked = snapshot.lock?.lockedSpaces.includes(space.id) === true
  const showToolbar = state.settings.showToolbar && !spaceLocked
  // The side and the shape of this window's sidebar: its own choice (« Barre de cette fenêtre »), else the setting, which is the side of new windows.
  const { right, docked } = sidebarPlacement(state.settings, snapshot.windowSidebar)
  const appearance = resolveAppearance(space.theme, systemDark)
  // The twenty ready themes also give the roles of the new interface (repaired to their contrasts); any other theme leaves them to the stylesheet.
  // Whatever the theme, the colour of the space gives its four tokens (`--espace`...: § 1.2), the ten named colours and a custom one by the same calculation.
  const style = { ...themeVars(space.theme, appearance), ...readyThemeRoleVars(space.theme, appearance), ...spaceColorVars(space.theme, appearance), ...spaceInkVars(space.theme, appearance), ...privateGround(snapshot), '--sidebar-width': `${docked ? DOCK_WIDTH : sidebarWidth}px`, ...windowLookVars(drawnLook(state.settings, snapshot.platform, systemLook)) } as CSSProperties
  const margin = pageMargin(state.settings)
  // Classes only for a window that was changed: the default window has none of them.
  const look = `${isTranslucent(drawnLook(state.settings, snapshot.platform, systemLook)) ? ' translucent' : ''}${state.settings.cardOutline ? ' outlined' : ''}`
  const sidebar = <Sidebar snapshot={snapshot} space={space} />

  if (FLOATING) {
    // Kept out of the page while nothing floats: the hidden copy would otherwise draw the whole sidebar again at every snapshot.
    return (
      // The pointer is « in » the floating sidebar as long as it is over its view: the panel and the transparent margin around it (the 5 px of its inset, where a
      // pointer resting at the window's edge is, and its shadow). Only leaving the view lets the main process hide it (Browser.hotEdge).
      <div
        className={`shell floating-shell ${appearance} ${snapshot.floating ?? ''} ${right ? 'sidebar-right' : ''}`}
        style={style}
        onMouseEnter={() => act.hotEdge(true)}
        onMouseLeave={() => act.hotEdge(false)}
      >
        {snapshot.floating ? sidebar : null}
      </div>
    )
  }

  // The panel docked beside the page: an extension's side panel, or one of the sites of the space (a web panel). One at a time.
  const dock = sidePanel ? { name: sidePanel.name } : snapshot.webPanel ? { name: snapshot.webPanel.title } : null
  const panelWidth = shownPanelWidth({ wanted: state.settings.sidePanelWidth, windowWidth, sideWidth: docked ? DOCK_WIDTH : sidebarVisible ? sidebarWidth : margin, margin })
  // A web panel shows the sites its space keeps, the open one among them; an extension's panel has its name alone.
  const panelSpace = state.spaces.find((space) => space.id === state.activeSpaceId)
  const pageUrl = activeTab(state)?.url
  const panelSites =
    !sidePanel && snapshot.webPanel
      ? {
          items: panelSpace?.webPanels ?? [],
          openId: snapshot.webPanel.id,
          onOpen: (panelId: string) => act.webPanel({ op: 'open', panelId }),
          onAdd: pageUrl !== undefined && webPanelRefusal(panelSpace?.webPanels, pageUrl) === null ? () => act.webPanel({ op: 'add' }) : undefined
        }
      : undefined
  const panelNav =
    !sidePanel && snapshot.webPanel
      ? {
          address: webPanelAddress(snapshot.webPanel.shownUrl ?? snapshot.webPanel.url),
          space: panelSpace?.name ?? '',
          canGoBack: snapshot.webPanel.canGoBack === true,
          onBack: () => act.webPanel({ op: 'back' }),
          onReload: () => act.webPanel({ op: 'reload' }),
          onOpenInTab: () => act.webPanel({ op: 'open-tab' })
        }
      : undefined
  // The card gives up the window border (`margin`) on the side away from the sidebar, or the panel with a margin on each side of it; on the sidebar's side
  // it gives up nothing while the sidebar is shown (the sidebar is its neighbour) and the border while it is hidden.
  const outer = dock ? panelWidth + margin * 2 : margin
  const inner = sidebarVisible ? 0 : margin
  // Where the page card starts, in window coordinates, when the traffic lights are over its toolbar: the sidebar at the right, or docked to a column
  // at the left (the lights stay at the window's top left corner whatever the side of the column).
  // A sidebar hidden at the left leaves them over the card too.
  const hiddenAt = sidebarVisible ? null : margin
  const stageLeft = cardLeftUnderLights({ sidebarRight: right, docked, outer, lights, hiddenAt })
  const leading = toolbarLeading({ sidebarRight: right, docked, outer, lights, hiddenAt })
  // The buttons of the system start `--controls-w` from the window's right edge (window-controls.css); the card ends this far from it, so the toolbar leaves
  // the difference empty. In the style of the shell: the sidebar's row and the panel's header read it too.
  const cardGap = cardRightGap({ sidebarRight: right, sidebarVisible, docked, sidebarWidth, outer, margin })
  const platform = platformOf(snapshot.platform)
  // Windows: the button ☰ starts the sidebar when the full sidebar is on screen, else the toolbar (spec § 14).
  // Where the menus have no bar of their own (Windows, and Linux unless the bar is kept), the button ☰ opens them.
  const appButton = !menuBar && (controls || menuButtonNeeded(PLATFORM_FACTS[platform], state.settings))
  // With the menu bar, the buttons of the system are on its row: the toolbar and the bars of the panes below have their whole width.
  const controlsOnBar = controls && !menuBar
  const menuInBar = appButton && !sidebarHoldsMenu({ sidebarVisible, docked, showToolbar })
  const newTabKeys = effectiveAccelerator('newTab', state.settings.keyBindings, platform)
  // The keys the tooltips of the toolbar show: the shortcuts as they are set now.
  const keys = toolbarKeys(state.settings.keyBindings, platform)
  // Away from macOS the keys are words that do not fit a capsule: the tooltips say them after their text.
  const suffixes = toolbarSuffixes(state.settings.keyBindings, platform)

  return (
    <div className={`shell ${appearance}${look} ${right ? 'sidebar-right' : ''}`} style={controls ? ({ ...style, '--card-gap-right': `${cardGap}px` } as CSSProperties) : style}>
      {sidebar}
      {snapshot.roundedRooms?.map((rounded, i) => (
        <RoundedBands key={i} {...rounded} />
      ))}
      {dock && (
        <SidePanelFrame sites={panelSites} nav={panelNav} lights={lights} name={dock.name} width={panelWidth} margin={margin} panelAtLeft={right} onClose={() => act.closeSidePanel()} onWidth={(sidePanelWidth) => void act.dispatch({ type: 'settings/update', patch: { sidePanelWidth } })} />
      )}
      <main
        className={`stage ${showToolbar || right || docked || controlsOnBar || (lights && !sidebarVisible) ? 'with-toolbar' : ''}${activeSplit ? ' split-view' : ''}${menuBar ? ' has-menu-bar' : ''}`}
        style={right ? { marginLeft: outer, marginRight: inner } : { marginLeft: inner, marginRight: outer }}
      >
        {/* Siblings keyed by the language need a key of their own each: two equal keys left the bar of the former language under the new one. */}
        {menuBar && <WindowMenuBar key={`menu-bar:${getLanguage()}`} />}
        {/* Windows, toolbar hidden: the strip above the card is bare, and it drags the window (window-controls.css). */}
        {controlsOnBar && !showToolbar && !activeSplit && <div className="stage-strip" aria-hidden="true" />}
        {showToolbar && !activeSplit && (
          <Toolbar key={`toolbar:${getLanguage()}`} space={space} current={current} runtime={runtime} sidebarVisible={sidebarVisible} fullUrl={state.settings.fullUrlInToolbar} layout={state.settings.toolbarLayout} arrange={snapshot.private !== true} draggable={state.settings.dragWindowFromToolbar} zoomMark={zoomMark(state.settings, current?.url)} sidebarRight={right} leading={leading} menu={menuInBar} underControls={controlsOnBar} badges={state.settings.tabStateBadges} keys={keys} suffixes={suffixes} updateSaid={versionWaiting(snapshot)?.said} />
        )}
        {activeSplit && (
          <SplitDividers split={activeSplit} tabs={state.tabs} activeId={current?.id} runtime={runtime} draggable={state.settings.dragWindowFromToolbar} stageLeft={stageLeft} lights={lights} controls={controlsOnBar} menu={menuInBar} scrollSync={state.settings.scrollSync} synced={snapshot.scrollSyncedSplits?.includes(activeSplit.id) === true} keys={keys} suffixes={suffixes} badges={state.settings.tabStateBadges} uiScale={state.settings.uiScale} spaceLocked={spaceLocked} />
        )}
        {spaceLocked && <LockScreen snapshot={snapshot} kind="space" space={space} systemDark={systemDark} />}
        {/* The page of the tab is in Lucium's floating window: its place says so, and brings the video back or the window to the front. */}
        {current && !spaceLocked && !activeSplit && runtime.tabs[current.id]?.floating === true && (
          <div className="empty floating-away" role="status">
            <p>{t('app.la-video-de-cet-onglet-flotte')}</p>
            <div className="floating-away-actions">
              <button type="button" onClick={() => act.floatingVideoTab(current.id, 'back')}>
                {t('app.ramener-la-video-ici')}
              </button>
              <button type="button" onClick={() => act.floatingVideoTab(current.id, 'show')}>
                {t('app.montrer-la-fenetre')}
              </button>
            </div>
          </div>
        )}
        {/* The whole page of the tab is in the call mini window: its place says so, brings the call back or shows the window. */}
        {current && !spaceLocked && !activeSplit && runtime.tabs[current.id]?.callOut !== undefined && (
          <CallAway tabId={current.id} onTop={runtime.tabs[current.id]!.callOut!.onTop} page={runtime.tabs[current.id]!.callOut!.page} />
        )}
        {/* The page waits for the user since the launch (an abnormal exit, or sleeping tabs asked for). */}
        {current && !spaceLocked && runtime.tabs[current.id]?.held === true && <HeldPage tabId={current.id} />}
        {/* « Aperçu mobile »: the page has the room of a phone in the middle of the card, under the bar that chooses the phone and gives the way out. */}
        {current && !activeSplit && phoneNoteZoom(runtime.tabs[current.id], spaceLocked) !== undefined && (
          <PhoneBar
            devices={PHONE_DEVICES}
            device={runtime.tabs[current.id]!.phonePreview!.device ?? PHONE_DEVICES[0].id}
            landscape={runtime.tabs[current.id]!.phonePreview!.landscape === true}
            onDevice={(device) => act.setPhonePreview(current.id, { device, landscape: runtime.tabs[current.id]!.phonePreview!.landscape === true })}
            onRotate={() => act.setPhonePreview(current.id, { device: runtime.tabs[current.id]!.phonePreview!.device ?? PHONE_DEVICES[0].id, landscape: runtime.tabs[current.id]!.phonePreview!.landscape !== true })}
            onLeave={() => act.togglePhonePreview(current.id)}
          />
        )}
        {/* A scanned PDF: its banner above the viewer, or the panel of its text beside it (shared/pdf-ocr.ts). */}
        {current && !spaceLocked && !activeSplit && runtime.tabs[current.id]?.pdfOcr && (
          <PdfOcrRoom key={`pdf-ocr:${current.id} ${current.url}`} tabId={current.id} state={runtime.tabs[current.id]!.pdfOcr!} />
        )}
        {/* Under the page of a local site: the shell leaves this room free (shared/local-site.ts). Not where the page is elsewhere. */}
        {current && !spaceLocked && localStripPresent({ settings: state.settings, splits: state.splits, tab: current, runtime: runtime.tabs[current.id] }) && (
          <LocalSiteStrip key={`local-site:${current.id} ${current.url}`} tabId={current.id} url={current.url} />
        )}
        {/* The key that opens a tab, as it is set now; none for a command left without a shortcut. */}
        {!current && !spaceLocked && <EmptyWindow privateWindow={snapshot.private === true} spaceName={space.name} newTabKeys={newTabKeys ? formatAccelerator(newTabKeys, platform) : null} open={(request) => act.openOverlay(request)} />}
      </main>
    </div>
  )
}

import { t } from '@shared/i18n'
