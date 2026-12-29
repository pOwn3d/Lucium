import { ToolbarSheet } from './ToolbarSheet'
import { Component, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type Ref } from 'react'
import { FileOfferSheet } from './FileOfferSheet'
import { SITE_POPOVER_MOTION } from '@shared/command-bar'
import { downloadsPopover } from '@shared/downloads-popover'
import { paneRightInset, popoverRightInset, shownSidebarWidth, sidebarLeft, drawnSidebarWidth, sitePopoverAtShield } from '@shared/frame-layout'
import { pageMargin } from '@shared/window-look'
import { sidebarPlacement } from '@shared/window-sidebar'
import type { OverlayRequest } from '@shared/ipc'
import { api, followSnapshots, languageWait, useSnapshot } from './api'
import { activeTab } from '@shared/sidebar'
import { tabName } from '@shared/model'
import { followRequests } from './overlay-requests'
import { useWindowScheme } from './card-scheme'
import { CommandBar } from './CommandBar'
import { ShortcutHelp } from './ShortcutHelp'
import { EssentialShortcuts } from './EssentialShortcuts'
import { SyncConflictSheet } from './SyncConflictSheet'
import { TabSearch } from './TabSearch'
import { FindReplace } from './FindReplace'
import { ImportSheet } from './ImportSheet'
import { FirstLaunchSheet } from './FirstLaunchSheet'
import { WindowLandmarks } from './WindowLandmarks'
import { LaunchChoicesSheet } from './LaunchChoicesSheet'
import { LeaveSheet } from './LeaveSheet'
import { AskSheet } from './AskSheet'
import { PrintSheet } from './PrintSheet'
import { SharePicker } from './SharePicker'
import { WhatsNewSheet } from './WhatsNewSheet'
import { ArcGuide } from './ArcGuide'
import { Discover } from './Discover'
import { RestoreSheet } from './RestoreSheet'
import { ProblemReport } from './ProblemReport'
import { NoticesPanel } from './NoticesPanel'
import { HistoryPanel, SpacesPanel, TabEditor } from './ManagePanels'
import { PassphrasePrompt } from './PassphrasePrompt'
import { PlusMenu } from './PlusMenu'
import { SpaceMenu } from './SpaceMenu'
import { SpaceList } from './SpaceList'
import { ExtensionsPopover } from './ExtensionsPopover'
import { ProxyPopover } from './ProxyPilotMark'
import { MediaPopover } from './MediaPlayer'
import { TidyPanel } from './TidyPanel'
import { DeadTabsSheet } from './DeadTabsSheet'
import { FavoriteEditor } from './FavoriteEditor'
import { WorkViewListPanel } from './WorkViewListPanel'
import { WorkViewSheet } from './WorkViewSheet'
import { ReadLater } from './ReadLater'
import { Bookmarks } from './Bookmarks'
import { LiveFolderSheet } from './LiveFolderSheet'
import { FolderIconSheet } from './FolderIconSheet'
import { ExtensionReview } from './ExtensionReview'
import { NewerDataSheet } from './NewerDataSheet'
import { UpdateOfferSheet } from './UpdateOfferSheet'
import { Sessions } from './Sessions'
import { WindowName } from './WindowName'
import { SiteData } from './SiteData'
import { CookieManager } from './CookieManager'
import { SpaceCreate } from './SpaceCreate'
import { SplitDrop } from './SplitDrop'
import { SplitRatios } from './SplitRatios'
import { TabCycle } from './TabCycle'
import { TabGrid } from './TabGrid'
import { AutoReloadPanel } from './AutoReloadPanel'
import { QrPanel } from './QrPanel'
import { JsonPanel } from './JsonPanel'
import { CertificateSheet } from './CertificateSheet'
import { AnnotatedShareSheet } from './AnnotatedShareSheet'
import { AnnotateSheet } from './AnnotateSheet'
import { TranslatePanel } from './TranslatePanel'
import { TranslateSelection } from './TranslateSelection'
import { TranslateImagePanel } from './TranslateImagePanel'
import { TranslatePopover } from './TranslatePopover'
import { PasswordOffer } from './PasswordOffer'
import { PasswordsPanel } from './PasswordsPanel'
import { NotesPanel } from './NotesPanel'
import { ThemeEditor } from './ThemeEditor'
import { FileLibrary } from './FileLibrary'
import { ClientCertificateSheet } from './ClientCertificateSheet'
import { ArchivePanel, AuthPrompt, BoostEditor, RegionCapture, DownloadsPanel, FindBar, PeekHeader, PermissionPrompt, PromptDialog, SitePanel } from './Panels'
import { SpaceIconPopover } from './SpaceIconPopover'
import { SpaceCustomize } from './SpaceCustomize'
import { ShortcutSheet } from './ShortcutSheet'
import { keepPanelFocus, panelIsBusy } from './overlay-focus'
import { overlayHeld } from './overlay-hold'
import './popovers.css'

/**
 * Panels that dim the window; a click outside closes them. The others are small and leave the page usable.
 * The Tweak editor and Glance are not in the set: they cover the window like modal panels, but draw (or do not draw) their own dimming.
 */
const MODAL = new Set<OverlayRequest['panel']>(['syncconflict', 'commandbar', 'shortcuts', 'downloads', 'shortcut', 'space', 'spacecreate', 'plus', 'spacemenu', 'spacelist', 'mediaplayer', 'proxy', 'extmenu', 'tidy', 'deadtabs', 'archive', 'site', 'sitedata', 'cookies', 'sessions', 'readlater', 'filelibrary', 'history', 'spaces', 'tab', 'autoreload', 'import', 'firstlaunch', 'landmarks', 'launchchoices', 'qr', 'windowname', 'translate', 'translatepop', 'passwordoffer', 'translateselection', 'translateimage', 'passwords', 'bookmarks', 'livefolder', 'foldericon', 'whatsnew', 'arcguide', 'discover', 'restore', 'problemreport', 'notices', 'newerdata', 'updateoffer', 'notes', 'workview', 'workviews', 'tabgrid', 'share', 'json', 'certificate', 'toolbarlayout'])

/** Modal panels drawn as a popover next to what opened them (or, for the command bar, over the page): no dimming, and where they sit decides the variant. */
const POPOVER_CLASS: Partial<Record<OverlayRequest['panel'], string>> = { site: 'popover', downloads: 'popover popover-left', commandbar: 'cb-backdrop', plus: 'plus-host', spacemenu: 'plus-host', spacelist: 'plus-host', mediaplayer: 'plus-host', proxy: 'plus-host' }

/** Small editors that hang from the element that opened them when the request carries it: their layer is not dimmed, and a click on it closes them. */
const BUBBLE_PANELS = new Set<OverlayRequest['panel']>(['tab', 'favorite', 'autoreload', 'windowname', 'extmenu', 'translatepop', 'passwordoffer', 'translateselection', 'workview'])

const onResize = (changed: () => void): (() => void) => {
  window.addEventListener('resize', changed)
  return () => window.removeEventListener('resize', changed)
}
const windowWidth = (): number => window.innerWidth

/**
 * The backdrop of a popover that hangs from the toolbar (the site control centre) or from the downloads button of the sidebar's footer. With
 * the sidebar at the right those two are not where the default layout puts them: the numbers that place the popover come from the window's
 * geometry (the side of this window, and the width of its docked column when it has one). In the default layout no variable is set, and the
 * stylesheets' own values apply. With `shield` (the toolbar shows its shield), the site control centre hangs from it instead of the right end.
 */
export function SideBackdrop({ className, onKeyDown, onMouseDown, strip, shield, backdrop, children }: { className: string; onKeyDown: (e: React.KeyboardEvent) => void; onMouseDown: (e: React.MouseEvent) => void; strip?: { x: number; width: number }; shield?: number; backdrop?: Ref<HTMLDivElement>; children: ReactNode }) {
  const snapshot = useSnapshot()
  const innerWidth = useSyncExternalStore(onResize, windowWidth, windowWidth)
  const settings = snapshot?.state.settings
  const placement = settings ? sidebarPlacement(settings, snapshot?.windowSidebar) : null
  const width = settings && placement ? shownSidebarWidth({ docked: placement.docked, sidebarWidth: drawnSidebarWidth(settings.sidebarWidth, window.innerWidth, pageMargin(settings)) }) : 0
  const style = settings && placement?.right
    ? ({
        '--popover-right': `${popoverRightInset({ sidebarRight: true, sidebarVisible: settings.sidebarVisible, sidebarWidth: width })}px`,
        '--sb-left': `${settings.sidebarVisible ? sidebarLeft({ width: window.innerWidth, sidebarWidth: width, sidebarRight: true, floating: false }) : 0}px`
      } as CSSProperties)
    : undefined
  // Opened from the strip of a split pane: it hangs from that pane's right edge, not the window's (which is the other pane's).
  const paneInset = paneRightInset(strip, window.innerWidth)
  let placed = paneInset === null ? style : ({ ...style, '--popover-right': `${paneInset}px` } as CSSProperties)
  // The Downloads panel with the sidebar at the right opens towards the page (mock-up O02), from a place of its own.
  const downloads = settings && placement?.right && className.includes('popover-left')
    ? downloadsPopover({ windowWidth: window.innerWidth, sidebarWidth: width, sidebarVisible: settings.sidebarVisible, docked: placement.docked, privateWindow: snapshot?.private === true, downloadChip: settings.downloadStatusChip, resourceGauge: settings.resourceGauge })
    : null
  if (downloads) placed = { ...placed, '--dl-right': `${downloads.right}px`, '--dl-width': `${downloads.width}px` } as CSSProperties
  if (shield !== undefined && paneInset === null) {
    const rightInset = popoverRightInset({ sidebarRight: placement?.right === true, sidebarVisible: settings?.sidebarVisible === true, sidebarWidth: width })
    const at = sitePopoverAtShield({ shield, windowWidth: innerWidth, rightInset })
    placed = { ...placed, '--scc-left': `${at.left}px`, '--scc-arrow-x': `${at.arrow}px` } as CSSProperties
  }
  const variant = downloads ? ' popover-end' : shield !== undefined && paneInset === null ? ' popover-shield' : ''
  return (
    <div ref={backdrop} className={`${className}${variant}`} style={placed} onKeyDown={onKeyDown} onMouseDown={onMouseDown}>
      {children}
    </div>
  )
}

/**
 * A panel that fails to draw leaves the layer empty until the next request, not for good: React unmounts a whole tree whose render throws, and
 * the layer is one tree for every panel. The failure is logged with the panel's name (the engine test reads it), and the layer is closed: an
 * empty layer left over the window would have no way out (a small panel has no backdrop to click), and a question it carried (a permission,
 * a login) would wait for good. Closing answers it as a refusal.
 */
export class PanelBoundary extends Component<{ panel: string; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }
  override componentDidCatch(error: Error): void {
    console.error(`[overlay] the ${this.props.panel} panel failed to draw:`, error.message)
    api().closeOverlay()
  }
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children
  }
}

export function OverlayHost() {
  const [request, setRequest] = useState<OverlayRequest | null>(null)
  // Panels remount on every request so their inputs reset and refocus.
  const [version, setVersion] = useState(0)
  // The site popover folds back to its button before it goes away (0.15 s); the other panels leave at once.
  const [closing, setClosing] = useState(false)
  // The layer is a page apart, and the language of its texts is set by the views that draw the state. Many panels draw none (they are given all
  // they show): the layer draws it itself, so that every panel is in the language of the interface from its first opening.
  const snapshot = useSnapshot()
  // Everything this layer draws is of the window's appearance (its space's, else the application's): SPEC § 20.1.
  useWindowScheme()

  // The closing of the site popover that is waiting for its fold to end. It closes whatever panel is shown when it fires, so it is given up as
  // soon as the layer is told anything else (another panel opened meanwhile, or the popover was closed by the main process).
  const closeTimer = useRef<number | null>(null)
  const forgetCloseTimer = () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current)
    closeTimer.current = null
  }

  useEffect(() => {
    // A panel is drawn from its first frame over the state the layer was sent before the request (api.ts).
    const unfollow = followSnapshots()
    // `null` is the main process saying that the panel is closed: the layer draws nothing, so the panel is unmounted (its state, its listeners
    // and its timers go, and its clean-up runs) instead of staying there, out of sight, until the next panel.
    // A panel asked for while the catalogue of the state's language is still loading waits for it: it would be drawn in the previous language. Only
    // the latest request is drawn.
    let latest = 0
    const off = followRequests((next) => {
      const moved = next?.panel === 'site' && next.moved === true
      if (!moved) forgetCloseTimer()
      const mine = ++latest
      const show = () => {
        if (mine !== latest) return
        setRequest(next)
        // The panel of the site told again because its shield moved: it stays as it is, open sections and a fold under way included.
        if (moved) return
        setVersion((v) => v + 1)
        setClosing(false)
      }
      const wait = next === null ? null : languageWait()
      if (wait) void wait.then(show)
      else show()
    })
    return () => {
      latest += 1
      forgetCloseTimer()
      off()
      unfollow()
    }
  }, [])

  // A sheet or a dialog is centred on the page area: the main process gives what the page card leaves of the window at each side, and the style of the
  // shared surfaces (ui/ui.css) reads it. Without a request, or for a panel that is not centred on the page, both are 0.
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--page-l', `${request?.page?.left ?? 0}px`)
    root.setProperty('--page-r', `${request?.page?.right ?? 0}px`)
    root.setProperty('--page-t', `${request?.page?.top ?? 0}px`)
  }, [request])

  // A panel with no field leaves the focus on nothing, and then Escape and Tab reach no one: the panel itself (a dialog or a menu) takes the focus.
  // Some panels draw nothing until the first snapshot has arrived, and a row that is removed takes the focus away with it: the panel is watched
  // for as long as it is open (overlay-focus.ts).
  const backdrop = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = backdrop.current
    if (!root) return
    return keepPanelFocus(root, document, (changed) => {
      const observer = new MutationObserver(changed)
      observer.observe(root, { childList: true, subtree: true })
      return () => observer.disconnect()
    })
  }, [request, version])

  const dismiss = () => {
    // A panel in the middle of a write that cannot be stopped keeps the layer (overlay-hold.ts).
    if (overlayHeld()) return
    if (request?.panel !== 'site') return api().closeOverlay()
    if (closing) return
    setClosing(true)
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null
      api().closeOverlay()
    }, SITE_POPOVER_MOTION.closeMs)
  }

  // The popover holds no field: without a focused element the keys reach the page, not the backdrop, so Escape is heard on the window.
  // The listener follows `popover` only: `dismiss` is read through a ref, since it is a new function at each render.
  const popover = request?.panel === 'site'
  const dismissLatest = useRef(dismiss)
  dismissLatest.current = dismiss
  useEffect(() => {
    if (!popover) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dismissLatest.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [popover])

  if (!request) return null

  const panel = (() => {
    switch (request.panel) {
      case 'commandbar':
        // ⌘⇧A: the same card, over the open tabs of every space.
        return request.mode === 'tabs' ? <TabSearch key={version} /> : <CommandBar key={version} mode={request.mode} initial={request.initial} page={request.page} />
      case 'shortcuts':
        return request.essentials ? <EssentialShortcuts key={version} /> : <ShortcutHelp key={version} />
      case 'find':
        return <FindBar key={version} />
      case 'findreplace':
        return <FindReplace key={version} />
      case 'import':
        return <ImportSheet key={version} />
      case 'landmarks':
        return <WindowLandmarks key={version} />
      case 'firstlaunch':
        return <FirstLaunchSheet key={version} />
      case 'launchchoices':
        return <LaunchChoicesSheet key={version} />
      case 'downloads':
        return <DownloadsPanel key={version} />
      case 'space':
        if (request.anchor && request.focus === 'icon') return <SpaceIconPopover key={version} spaceId={request.spaceId} anchor={request.anchor} />
        return <SpaceCustomize key={version} spaceId={request.spaceId} focus={request.focus} />
      case 'spacecreate':
        return <SpaceCreate key={version} />
      case 'plus':
        return <PlusMenu key={version} anchor={request.anchor} />
      case 'spacemenu':
        return <SpaceMenu key={version} spaceId={request.spaceId} anchor={request.anchor} />
      case 'spacelist':
        return <SpaceList key={version} anchor={request.anchor} />
      case 'mediaplayer':
        return <MediaPopover key={version} anchor={request.anchor} />
      case 'proxy':
        return <ProxyPopover key={version} anchor={request.anchor} profileId={request.profileId} />
      case 'extmenu':
        return <ExtensionsPopover key={version} anchor={request.anchor} />
      case 'splitratios':
        return <SplitRatios key={version} splitId={request.splitId} anchor={request.anchor} />
      case 'tidy':
        return <TidyPanel key={version} spaceId={request.spaceId} />
      case 'deadtabs':
        return <DeadTabsSheet key={version} entries={request.entries} />
      case 'theme':
        return <ThemeEditor key={version} spaceId={request.spaceId} from={request.from} />
      case 'archive':
        return <ArchivePanel key={version} />
      case 'tab':
        return <TabEditor key={version} tabId={request.tabId} focus={request.focus} anchor={request.anchor} />
      case 'toolbarlayout':
        return <ToolbarSheet key={version} />
      case 'autoreload':
        return <AutoReloadPanel key={version} tabId={request.tabId} anchor={request.anchor} />
      case 'windowname':
        return <WindowName key={version} anchor={request.anchor} />
      case 'favorite':
        return <FavoriteEditor key={version} favoriteId={request.favoriteId} anchor={request.anchor} />
      case 'workviews':
        return <WorkViewListPanel key={version} />
      case 'workview':
        return <WorkViewSheet key={version} splitId={request.splitId} viewId={request.viewId} full={request.full} anchor={request.anchor} />
      case 'history':
        return <HistoryPanel key={version} clearRange={request.clearRange === true} find={request.find} />
      case 'spaces':
        return <SpacesPanel key={version} remove={request.remove} />
      case 'capture':
        return <RegionCapture key={version} translate={request.translate === true} />
      case 'fileoffer':
        return <FileOfferSheet key={version} id={request.id} host={request.host} multiple={request.multiple} rows={request.rows} />
      case 'annotate':
        if (request.drawn) return <AnnotatedShareSheet key={version} id={request.id} />
        return <AnnotateSheet key={version} id={request.id} width={request.width} height={request.height} isPrivate={request.private === true} />
      case 'site':
        return <SitePanel key={version} closing={closing} />
      case 'sitedata':
        return <SiteData key={version} />
      case 'cookies':
        return <CookieManager key={version} />
      case 'sessions':
        return <Sessions key={version} focus={request.focus} tabIds={request.tabIds} />
      case 'filelibrary':
        return <FileLibrary key={version} initialKind={request.kind} />
      case 'readlater':
        return <ReadLater key={version} />
      case 'bookmarks':
        return <Bookmarks key={version} />
      case 'livefolder':
        return <LiveFolderSheet key={version} folderId={request.folderId} />
      case 'foldericon':
        return <FolderIconSheet key={version} folderId={request.folderId} />
      case 'settings':
        // The Settings window is a window of its own: the overlay never receives this request.
        return null
      case 'extensions':
        // The Extensions page is a tab (browser-overlay.ts): the overlay never receives this request.
        return null
      case 'boost':
        return <BoostEditor key={version} host={request.host} id={request.id} zap={request.zap === true} />
      case 'peek':
        return <PeekHeader key={version} rect={request.rect} stage={request.stage} />
      case 'permission':
        return <PermissionPrompt key={version} request={request.request} />
      case 'auth':
        return <AuthPrompt key={version} request={request.request} page={request.page} />
      case 'clientcert':
        return <ClientCertificateSheet key={version} request={request.request} />
      case 'extreview':
        return <ExtensionReview key={version} request={request.request} />
      case 'dialog':
        return <PromptDialog key={version} request={request.request} />
      case 'leave':
        return <LeaveSheet key={version} request={request.request} />
      case 'ask':
        return <AskSheet key={version} request={request.request} />
      case 'print':
        return <PrintSheet key={version} request={request.request} />
      case 'share':
        return <SharePicker key={version} request={request.request} />
      case 'whatsnew':
        return <WhatsNewSheet key={version} sheet={request.sheet} />
      case 'arcguide':
        return <ArcGuide key={version} imported={request.imported} />
      case 'discover':
        return <Discover key={version} />
      case 'restore':
        return <RestoreSheet key={version} />
      case 'problemreport':
        return <ProblemReport key={version} />
      case 'notices':
        return <NoticesPanel key={version} items={request.items ?? []} />
      case 'newerdata':
        return <NewerDataSheet key={version} writer={request.writer} running={request.running} />
      case 'updateoffer':
        return <UpdateOfferSheet key={version} version={request.version} current={request.current} size={request.size} points={request.points} />
      case 'passphrase':
        return <PassphrasePrompt key={version} request={request.request} />
      case 'qr': {
        const shownTab = snapshot ? activeTab(snapshot.state) : undefined
        return <QrPanel key={version} text={request.text} pageTitle={shownTab && shownTab.url === request.text ? tabName(shownTab) : undefined} />
      }
      case 'json':
        return <JsonPanel key={version} />
      case 'certificate':
        return <CertificateSheet key={version} />
      case 'shortcut':
        return <ShortcutSheet key={version} url={request.url} title={request.title} />
      case 'translate':
        return <TranslatePanel key={version} />
      case 'translatepop':
        return <TranslatePopover key={version} anchor={request.anchor} />
      case 'passwordoffer':
        return <PasswordOffer key={version} anchor={request.anchor} />
      case 'translateimage':
        return <TranslateImagePanel key={request.step} />
      case 'translateselection':
        return <TranslateSelection key={version} anchor={request.anchor} text={request.text} error={request.error} cause={request.cause} from={request.from} to={request.to} />
      case 'passwords':
        return <PasswordsPanel key={version} />
      case 'notes':
        return <NotesPanel key={version} compose={request.compose === true} scope={request.scope} />
      case 'splitdrop':
        return <SplitDrop key={version} size={request.size} snapshot={request.snapshot} sidebarRight={request.sidebarRight} split={request.split} />
      case 'tabgrid':
        return <TabGrid key={version} pictures={request.pictures ?? {}} />
      case 'syncconflict':
        // Only the demonstration sends it: there is nothing to put back, so both buttons close the sheet.
        return <SyncConflictSheet key={version} entries={request.entries} now={request.now} onClose={() => api().closeOverlay()} onRestore={() => api().closeOverlay()} />
      case 'tabcycle':
        return <TabCycle key={version} cards={request.cards} index={request.index} />
    }
  })()

  // The selection surface draws its own dimming: it must not sit inside the centred modal backdrop.
  if (!MODAL.has(request.panel)) return <PanelBoundary key={version} panel={request.panel}>{panel}</PanelBoundary>

  const bubble = BUBBLE_PANELS.has(request.panel) && 'anchor' in request && request.anchor !== undefined
  const className = `backdrop ${POPOVER_CLASS[request.panel] ?? ''}${bubble ? ' bubble-host' : ''}`
  const onKeyDown = (e: React.KeyboardEvent) =>
    e.key === 'Escape' && !popover && !overlayHeld() && !panelIsBusy(e.currentTarget) && api().closeOverlay()
  // The sheets of the new interface (ui/surfaces.tsx) draw their own dimming layer over the backdrop: a click on that layer is a click outside.
  const onMouseDown = (e: React.MouseEvent) => (e.target === e.currentTarget || (e.target instanceof Element && e.target.classList.contains('lu-scrim'))) && !panelIsBusy(e.currentTarget) && dismiss()
  if (request.panel === 'site' || request.panel === 'downloads') {
    return (
      <SideBackdrop backdrop={backdrop} className={className} onKeyDown={onKeyDown} onMouseDown={onMouseDown} strip={request.panel === 'site' ? request.anchor : undefined} shield={request.panel === 'site' ? request.shield : undefined}>
        <PanelBoundary key={version} panel={request.panel}>
          {panel}
        </PanelBoundary>
      </SideBackdrop>
    )
  }
  return (
    <div ref={backdrop} className={className} onKeyDown={onKeyDown} onMouseDown={onMouseDown}>
      <PanelBoundary key={version} panel={request.panel}>
        {panel}
      </PanelBoundary>
    </div>
  )
}
