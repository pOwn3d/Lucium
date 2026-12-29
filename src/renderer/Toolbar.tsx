import './cookie-banner.css'
import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { rectOf } from './anchor'
import { isActionSlot, ToolbarAction, TransientDownloads } from './ToolbarAction'
import type { RuntimeState, Space, TabItem } from '@shared/model'
import { connectionIcon, toolbarAddress } from '@shared/toolbar'
import { sameToolbar } from '@shared/row-equality'
import { defaultToolbarLayout, hasSiteCache, type ToolbarButton, type ToolbarLayout, type ToolbarSlot } from '@shared/toolbar-layout'
import type { NavCommand } from '@shared/ipc'
import { platformOf } from '@shared/platform'
import { addressLabel, saysNotSecure } from '@shared/url'
import { displayAddress } from '@shared/internal-page'
import { canBeFavorite, favoriteOfTab, favoriteToggle } from '@shared/favorite-scope'
import { effectiveAccelerator, formatAccelerator, type ToolbarKeys, type ToolbarSuffixes } from '@shared/keybindings'
import { api, useSnapshot } from './api'
import { reportShield, tellShield } from './shield-place'
import { AppMenuButton } from './AppMenuButton'
import { ExtensionActions, openExtensionsPopover } from './ExtensionActions'
import { HostText } from './HostText'
import { hideTooltip, tipProps } from './tooltip'
import { t } from '@shared/i18n'
import { Icon as UiIcon } from './ui/Icon'
import './toolbar.css'
import { ToolbarGhost } from './ToolbarGhost'
import { useSlotDrag } from './use-slot-drag'
// The tokens of the new interface, for the field of the address (`.lu`).
import './ui/ui.css'
import { COPIED_MS, useTransient } from './transient'

/** The sidebar button: the frame of the window with its sidebar (family of the handoff, § 3). */
export const SidebarIcon = () => <UiIcon name="sidebar" size={20} />

/** « Plier la barre »: the reverse of « Déplier », a chevron away from the page (drawn for a column at the left; mirrored at the right). */
export const FoldSidebarIcon = () => <UiIcon name="chevron-left" size={20} />

/** « Déplier la barre », at the foot of the docked column: a chevron towards the page (drawn for a column at the left; mirrored at the right). */
export const UnfoldSidebarIcon = () => <UiIcon name="chevron-right" size={20} />

// Reload every tab of every space: it lives in the sidebar header (next to the sidebar button).
export const ReloadAllIcon = () => <UiIcon name="reload-all" />

// Reload the tabs of this space only: one arrow around a square, where the one above is two arrows.
export const ReloadSpaceIcon = () => <UiIcon name="reload-space" />

interface ToolbarProps {
  /** A version waits (update-mark.ts): the button that shows the sidebar carries its mark. */
  updateSaid?: string
  space: Space
  current: TabItem | undefined
  runtime: RuntimeState
  sidebarVisible: boolean
  /** What the settings change about how the bar looks and behaves. */
  fullUrl: boolean
  draggable: boolean
  /** "125 %" while the page of this strip is zoomed (and the setting is on): a mark that puts the page back to 100 % when clicked. */
  zoomMark?: string | null
  /** The sidebar is at the right of the window: its button (when it is hidden) ends the bar instead of starting it. */
  sidebarRight?: boolean
  /** Room kept empty at the start of the bar for the traffic lights, which stay at the window's left edge when the sidebar is at the right. */
  leading?: number
  /** The keys the tooltips show, as the shortcuts are set now (Réglages › Raccourcis). Absent: tooltips without keys. */
  keys?: ToolbarKeys | undefined
  /** The shortcuts the tooltips say in words after their text, where the capsules cannot draw them (away from macOS, see `toolbarSuffixes`). Absent: none. */
  suffixes?: ToolbarSuffixes | undefined
  /** The button ☰ starts the bar: the window has no menu bar (Windows), so the menu of the application is opened from here. */
  menu?: boolean
  /** The buttons of the system lie over the end of this bar (the window's top right): its last group leaves them room (the stylesheet reads their width from the system). */
  underControls?: boolean
  /** The button « Plus d'actions » is drawn (it always is: the menu holds the page actions, SPEC § 19.9); false only to leave it out of a drawing. */
  moreActions?: boolean
  /** The buttons the person kept and their side of the address (« Personnaliser la barre d'outils… »). Absent: the bar as it comes. */
  layout?: ToolbarLayout | undefined
  /** The buttons can be dragged along the bar, or out of it. Not in a private window, which writes no setting. */
  arrange?: boolean
}

const DEFAULT_LAYOUT = defaultToolbarLayout()

/** A bar that is not told the shortcuts in force draws its tooltips without keys: no system is assumed, so no glyph of another one is shown. */
const DEFAULT_KEYS: ToolbarKeys = { toggleSidebar: [], back: [], forward: [], reload: [], clearSiteCache: [], copyUrl: [], siteInfo: [], closeSplitPane: [], addSplit: [], zoomReset: [], boost: [], share: [], annotate: [] }
const DEFAULT_SUFFIXES: ToolbarSuffixes = { toggleSidebar: '', back: '', forward: '', reload: '', clearSiteCache: '', copyUrl: '', siteInfo: '', closeSplitPane: '', addSplit: '', zoomReset: '', boost: '', share: '', notes: '', annotate: '' }

/** How long a press on back or forward lasts before the page history opens (the button then does not navigate). */
const LONG_PRESS_MS = 500
/** Whether a press on Back or Forward may become a long press: the main button alone, and not with Control, which macOS reads as a right click. */
const armsLongPress = (e: { button: number; ctrlKey: boolean }): boolean => e.button === 0 && !e.ctrlKey

/**
 * The bar above the page (the toolbar): navigation on the left, the address in the middle, extensions and page
 * controls on the right. Its height is TOOLBAR_BAR_HEIGHT; the page view sits right below it.
 */
function ToolbarView({ space, current, runtime, sidebarVisible, fullUrl, draggable, zoomMark = null, sidebarRight = false, leading = 0, keys = DEFAULT_KEYS, suffixes = DEFAULT_SUFFIXES, menu = false, underControls = false, moreActions = true, layout: saved = DEFAULT_LAYOUT, arrange = false, updateSaid }: ToolbarProps) {
  const act = api()
  // A tooltip with the keys of its command as they are set now; a command the user left without a shortcut shows its text alone.
  // Where the keys do not fit the capsules (away from macOS) the shortcut follows the text in words: « Actualiser (Ctrl+R) ». The label read aloud stays the name alone.
  const tip = (text: string, command: keyof ToolbarKeys) => tipProps(`${text}${suffixes[command]}`, keys[command].length > 0 ? [...keys[command]] : undefined)
  const [copied, showCopied] = useTransient(false, COPIED_MS)
  const rootRef = useRef<HTMLDivElement>(null)
  const leftRef = useRef<HTMLDivElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(tellShield)

  // What VoiceOver hears once the cache is emptied: only for a change seen on the tab on screen, never for one found done when the tab is shown.
  const cleared = current ? runtime.tabs[current.id]?.cacheCleared : undefined
  const seen = useRef({ tab: current?.id, at: cleared })
  // A button dragged along the bar: the bar is drawn as the release would leave it, and nothing is saved before it.
  const [said, setSaid] = useState('')
  const { drag, press: pick } = useSlotDrag({ root: rootRef, layout: saved, say: setSaid, commit: (toolbarLayout) => void act.dispatch({ type: 'settings/update', patch: { toolbarLayout } }) })
  const layout = drag?.preview ?? saved
  useEffect(() => {
    const last = seen.current
    seen.current = { tab: current?.id, at: cleared }
    if (current && last.tab === current.id && cleared !== undefined && cleared !== last.at) setSaid(t('toolbar.cache-vide-rechargement', { host: new URL(current.url).host }))
  }, [current, cleared])
  const movable = (id: ToolbarSlot) => ({
    'data-slot': id,
    'data-held': drag?.slot !== id ? undefined : drag.kind === 'place' ? 'place' : 'origin',
    onPointerDown: arrange
      ? (e: PointerEvent) => {
          hideTooltip()
          pick(id, e)
        }
      : undefined
  })

  // A long press (or a right click) on back or forward lists the pages this tab went through.
  const press = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressed = useRef(false)
  const disarm = () => {
    if (press.current) clearTimeout(press.current)
    press.current = null
  }
  const history = (id: 'back' | 'forward') => ({
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      // The native menu takes the pointer: the page may never see the button come up, and a press still armed would open the menu a second time.
      disarm()
      act.showMenu({ kind: 'nav', id })
    },
    // The same list from the keyboard, with the Menu key or Shift+F10: a long press and a right click are the pointer's alone.
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return
      e.preventDefault()
      act.showMenu({ kind: 'nav', id })
    },
    // These replace the tooltip's own mouse handlers on the same button, so they put the tooltip away themselves.
    onMouseDown: (e: MouseEvent) => {
      hideTooltip()
      longPressed.current = false
      disarm()
      // A right click and a Control-click open the menu at once (onContextMenu): only a plain press of the main button can become a long press.
      if (!armsLongPress(e)) return
      press.current = setTimeout(() => {
        press.current = null
        longPressed.current = true
        act.showMenu({ kind: 'nav', id })
      }, LONG_PRESS_MS)
    },
    onMouseUp: disarm,
    onMouseLeave: () => {
      hideTooltip()
      disarm()
    }
  })
  // A press still armed when the toolbar goes would open a menu for a button that is no longer there.
  useEffect(() => disarm, [])
  const go = (command: NavCommand) => () => {
    // The press that opened the history menu is not a click on the button.
    if (longPressed.current && (command === 'back' || command === 'forward')) {
      longPressed.current = false
      return
    }
    act.nav(command)
  }

  // A split view draws a bar of its own over each pane (PaneBar.tsx): this one is the bar of a single page.
  const tabInfo = current ? runtime.tabs[current.id] : undefined
  // A banner dealt with on the page on screen marks the shield; one the site had already answered does not.
  const bannerMark = tabInfo?.cookieBanner && tabInfo.cookieBanner.state !== 'answered' ? tabInfo.cookieBanner.state : null
  // Back on the first page of a tab opened from a link closes the tab: the button stays enabled.
  const canGoBack = runtime.canGoBack || runtime.backCloses === true
  const canGoForward = runtime.canGoForward
  const loading = tabInfo?.loading === true
  const address = current ? toolbarAddress(current.url, fullUrl) : { host: '', rest: '' }
  // What stands where the host is read is taken from the address alone, never from the title, which the page writes (`addressLabel`).
  const addressName = current ? address.host || addressLabel(current.url) : ''
  const refused = tabInfo?.certificateRefused === true
  const insecure = current ? saysNotSecure(current.url, tabInfo?.untrustedCertificate === true || refused) : false
  const connection = current ? connectionIcon(current.url, insecure) : null
  // A page that came without encryption from another machine, or over a certificate that was refused, or let through although it was not valid (`saysNotSecure`): said in words.
  const insecureWords = (
    <span className="tb-insecure" title={refused ? t('toolbar.certificat-refuse') : tabInfo?.untrustedCertificate === true ? t('toolbar.certificat-non-valide-accepte') : t('toolbar.connexion-http-sans-chiffrement')}>
      {t('toolbar.non-securise')}
    </span>
  )
  const editAddress = () => act.openOverlay({ panel: 'commandbar', mode: 'current', initial: current ? displayAddress(current.url) : '' })
  // The main process copies (it does not depend on this window having the focus) and says so in a toast; the glyph confirms it too.
  const copy = () => {
    if (!current) return
    act.copyUrl()
    showCopied(true)
  }

  const shown = (button: ToolbarButton) => !layout.hidden.includes(button)
  const middle = layout.order.indexOf('address')
  const before = layout.order.slice(0, middle)
  const after = layout.order.slice(middle + 1)
  // After the address, the pinned icons travel with « Extensions »: what is placed before it stands before them, what is placed after it follows the button.
  const puzzle = after.indexOf('extensions')
  const split = puzzle < 0 || !shown('extensions') ? after.length : puzzle
  // One slot of the bar, drawn on whichever side of the address the layout puts it.
  const slot = (id: ToolbarSlot): ReactNode => {
    if (id === 'nav')
      return (
        <Fragment key={id}>
          <button data-fixed="" className="tb-button" aria-label={t('toolbar.precedent')} {...tip(t('toolbar.precedent'), 'back')} disabled={!canGoBack} onClick={go('back')} {...history('back')}>
            <UiIcon name="back" />
          </button>
          <button data-fixed="" className="tb-button tb-forward" aria-label={t('toolbar.suivant')} {...tip(t('toolbar.suivant'), 'forward')} disabled={!canGoForward} onClick={go('forward')} {...history('forward')}>
            <UiIcon name="forward" />
          </button>
        </Fragment>
      )
    if (id === 'extensions') return shown(id) ? <ExtensionsButton key={id} held={movable(id)} /> : null
    if (id === 'reload' && shown(id))
      return (
        <Fragment key={id}>
          {/* « Actualiser » becomes « Arrêter » (the `close` icon) while the page loads; the main process answers `stop` as the menu View › Arrêter le chargement does. */}
          {loading ? (
            <button data-slot={id} className="tb-button tb-stop" aria-label={t('toolbar.arreter-le-chargement')} {...tipProps(t('toolbar.arreter-le-chargement'))} onClick={go('stop')}>
              <UiIcon name="close" />
            </button>
          ) : (
            <button {...movable(id)} className="tb-button tb-reload" aria-label={t('toolbar.actualiser')} {...tip(t('toolbar.actualiser'), 'reload')} onClick={go('reload')}>
              <UiIcon name="reload" />
            </button>
          )}
        </Fragment>
      )
    if (id === 'purge' && shown(id)) {
      const unavailable = current && hasSiteCache(current.url) ? null : current?.url.startsWith('file:') ? t('toolbar.pas-de-cache-fichier') : t('toolbar.pas-de-cache-page-lucium')
      const clearing = tabInfo?.cacheClearing === true
      const name = t('toolbar.vider-le-cache-et-recharger')
      const detail = unavailable ?? t('toolbar.vider-le-cache-garde')
      return (
        <Fragment key={id}>
          {/* Unavailable without `disabled`: it stays in the order of Tab, so that VoiceOver finds it and its tooltip says why. */}
          <button {...movable(id)} className={`tb-button tb-purge${clearing ? ' clearing' : ''}`} aria-label={name} aria-describedby="tb-purge-words" aria-disabled={unavailable !== null || clearing} {...tipProps(`${name}${suffixes.clearSiteCache}`, keys.clearSiteCache.length > 0 ? [...keys.clearSiteCache] : undefined, undefined, undefined, detail)} onClick={unavailable === null && !clearing ? go('purge') : undefined}>
            <UiIcon name="cache-clear" />
          </button>
          <span id="tb-purge-words" className="lu-sr">{detail}</span>
        </Fragment>
      )
    }
    // Not pinned, the download indicator is there while a download runs, and only then.
    if (id === 'downloads' && !shown(id)) return <TransientDownloads key={id} current={current} keys={keys} suffixes={suffixes} />
    if (isActionSlot(id) && shown(id)) return <ToolbarAction key={id} id={id} current={current} held={movable(id)} keys={keys} suffixes={suffixes} />
    return null
  }

  return (
    <div
      ref={rootRef}
      className={`page-toolbar ${draggable ? 'draggable' : ''}${drag ? ` arranging ${drag.kind}` : ''}`}
      style={(leading > 0 ? { paddingLeft: 5 + leading } : undefined) as CSSProperties | undefined}
    >
      <div className="tb-left" ref={leftRef}>
        {menu && <AppMenuButton className="tb-button" />}
        {!sidebarVisible && !sidebarRight && shown('sidebar') && (
          <button data-fixed="" className={updateSaid ? 'tb-button update-waiting' : 'tb-button'} aria-description={updateSaid} aria-label={t('toolbar.afficher-la-barre-laterale')} {...tip(t('toolbar.afficher-la-barre-laterale'), 'toggleSidebar')} onClick={() => void act.dispatch({ type: 'settings/update', patch: { sidebarVisible: true } })}>
            <UiIcon name="sidebar" />
          </button>
        )}
        {before.map(slot)}
      </div>

      <div className="tb-address">
        {/* The field of the address (design handoff § 6.2): from the left, the label of a private page, the mark of the connection, the host in bold then the path, and at the right the zoom and « Copier l'adresse ». `lu` gives it the tokens of the new interface. */}
        {/* The whole field opens the entry, not the host alone: the click of « .tb-url » (the control of the keyboard) comes up to here, the other buttons keep theirs. */}
        <div
          data-slot="address"
          data-fixed=""
          className="tb-address-inner lu"
          onClick={(event) => {
            const button = (event.target as Element).closest('button')
            if (!button || button.classList.contains('tb-url')) editAddress()
          }}
        >
          {/* « Navigation privée » with the mask, before the address: lit for a private tab, and by `html.private` in a private window (toolbar.css). */}
          <span className={`tb-chip ${current?.private ? 'on' : ''}`}>
            <UiIcon name="mask" />
            {t('toolbar.navigation-privee')}
          </span>
          {/* The padlock of a page that came over https, the warning of one that did not (`saysNotSecure`): the words « Non sécurisé » come after the address, the icon is never alone. */}
          {/* « Infos et réglages du site » is part of the address: the shield, or for a page that is not safe the warning and « Non sécurisé » in words. Hidden by the person, the mark of the connection stands alone again. */}
          {shown('site') ? (
            <>
              <button ref={reportShield} className="tb-button tb-control" data-insecure={insecure || undefined} aria-label={t('toolbar.infos-et-reglages-du-site')} aria-description={insecure ? t('toolbar.non-securise') : undefined} aria-describedby={bannerMark ? 'tb-cookie-mark' : undefined} {...tip(t('toolbar.infos-et-reglages-du-site'), 'siteInfo')} disabled={!current} onClick={() => act.openOverlay({ panel: 'site' })}>
                {insecure ? (
                  <>
                    <span className="tb-conn warning" aria-hidden="true">
                      <UiIcon name="warning" />
                    </span>
                    {insecureWords}
                  </>
                ) : (
                  <UiIcon name="shield" />
                )}
                {bannerMark && <span className={`tb-cookie-dot ${bannerMark}`} aria-hidden="true" />}
              </button>
              {bannerMark && (
                <span id="tb-cookie-mark" className="tb-cookie-words">
                  {bannerMark === 'refused' ? t('cookie-banner.badge-refused') : t('cookie-banner.badge-hidden')}
                </span>
              )}
            </>
          ) : (
            connection && (
              <span className={`tb-conn ${connection}`} aria-hidden="true">
                <UiIcon name={connection} />
              </span>
            )
          )}
          <button className="tb-url" aria-label={addressName ? t('toolbar.modify-address', { host: addressName }) : t('toolbar.saisir-une-adresse')}>
            {addressName ? (
              <>
                {address.host ? <HostText host={address.host} className="tb-host" /> : <span className="tb-host">{addressName}</span>}
                {address.rest && <span className="tb-rest">{address.rest}</span>}
              </>
            ) : (
              <span className="tb-host tb-placeholder">{t('toolbar.rechercher-ou-saisir-une-adresse')}</span>
            )}
          </button>
          {!shown('site') && insecure && insecureWords}
          {/* The zoom of the page when it is not at 100 % (a button that puts it back), then the star of the favourites and the link glyph: « Copier l'adresse ». They stay at the right of the field. */}
          {zoomMark && <ZoomMark mark={zoomMark} keys={keys.zoomReset} suffix={suffixes.zoomReset} />}
          {current && <PasswordKey tabId={current.id} />}
          {shown('star') && <FavoriteStar current={current} />}
          {shown('link') && (
            <button className="tb-link" aria-label={t('toolbar.copier-l-adresse')} disabled={!current} {...tip(t('toolbar.copier-l-adresse'), 'copyUrl')} onClick={copy}>
              {copied ? (
                <UiIcon name="check" />
              ) : (
                <UiIcon name="link" />
              )}
            </button>
          )}
        </div>
      </div>

      <div className="tb-right" ref={rightRef}>
        <>
          {/* An extension captures the sound of the page on screen: said here, and a click stops it. */}
          {current && tabInfo?.capturedBy !== undefined && <CaptureMark by={tabInfo.capturedBy} tabId={current.id} />}
          {current && tabInfo?.sharedWith !== undefined && <ShareMark to={tabInfo.sharedWith} />}
          {after.slice(0, split).filter((id) => id !== 'extensions').map(slot)}
          {/* The pinned extension icons stand after the rule, before « Extensions » (design handoff § 6.1 and § 14). */}
          <BarEnd moreActions={moreActions} held={movable('extensions')} extensions={split < after.length} tail={after.slice(split + 1).map(slot)}>
            <ExtensionActions partition={`persist:profile-${space.profileId}`} profileId={space.profileId} bar={rootRef} left={leftRef} right={rightRef} />
          </BarEnd>
          {/* With the sidebar at the right, its button stands on that side: it ends the bar. */}
          {!sidebarVisible && sidebarRight && shown('sidebar') && (
            <button data-fixed="" className={updateSaid ? 'tb-button show-sidebar update-waiting' : 'tb-button show-sidebar'} aria-description={updateSaid} aria-label={t('toolbar.afficher-la-barre-laterale')} {...tip(t('toolbar.afficher-la-barre-laterale'), 'toggleSidebar')} onClick={() => void act.dispatch({ type: 'settings/update', patch: { sidebarVisible: true } })}>
              <SidebarIcon />
            </button>
          )}
        </>
        {/* The room for the buttons of the system over the end of the bar: empty, as wide as what of them lies over this bar (the stylesheet knows it). It is in the group so that the address, which fills the row between the groups, keeps clear of it too. */}
        {underControls && <span className="tb-controls-room" aria-hidden="true" />}
      </div>
      <p className="lu-sr" role="status">
        {said}
      </p>
      <ToolbarGhost drag={drag} maxY={(rootRef.current?.getBoundingClientRect().bottom ?? 0) - 14} />
      {/* A line of 2 px under the bar while this page loads: it has no figure to show (the shell knows loading or not), so it moves. Drawn whatever the marks of the rows (`tabStateBadges`) say: it is the only sign of a page on its way once the sidebar is hidden. */}
      {current !== undefined && runtime.tabs[current.id]?.loading === true && <div className="tb-progress" role="progressbar" aria-label={t('tab-state.chargement')} />}
    </div>
  )
}

/** Drawn again only when what it shows changed (see row-equality.ts): a background tab that retitles itself does not touch the bar of the page on screen. */
export const Toolbar = memo(ToolbarView, sameToolbar)

/** An extension is capturing the sound of this page: the ring of a recording, with the name of the extension in its tooltip. A click is « Arrêter la capture du son ». */
/** This tab is shared with a call (tab sharing): the mark says with which site, and a click goes to the call, where the sharing is stopped. */
export function ShareMark({ to }: { to: { site: string; tabId: string } }) {
  const label = t('share-picker.onglet-partage-avec', { site: to.site })
  return (
    <button className="tb-button tb-capture" aria-label={label} {...tipProps(label)} onClick={() => void api().dispatch({ type: 'tab/select', id: to.tabId })}>
      <UiIcon name="screen-share" />
    </button>
  )
}

export function CaptureMark({ by, tabId }: { by: string; tabId: string }) {
  return (
    <button className="tb-button tb-capture" aria-label={t('tab-capture.arreter-la-capture-du-son-par-name', { name: by })} aria-description={t('tab-capture.name-capte-le-son-de-cet-onglet', { name: by })} {...tipProps(t('tab-capture.arreter-la-capture-du-son-par-name', { name: by }))} onClick={() => api().stopTabCapture(tabId)}>
      {/* The ring of a recording has no equal in the family (a dot inside a ring, solid): it stays drawn here. */}
      <svg viewBox="0 0 20 20" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
        <circle cx="10" cy="10" r="6.500" />
        <circle cx="10" cy="10" r="2.500" fill="currentColor" stroke="none" />
      </svg>
    </button>
  )
}

/**
 * The star of the address field (board M3): the page on screen is kept as a favourite, a tile of the sidebar, or taken back. Nothing for a page that cannot
 * be one (a private page, a page of Lucium). It reads the favourites itself: the bar is not drawn again when one changes.
 */
function FavoriteStar({ current }: { current: TabItem | undefined }) {
  const snapshot = useSnapshot()
  if (!snapshot || snapshot.private === true || !current || !canBeFavorite(current)) return null
  const { state } = snapshot
  const platform = platformOf(snapshot.platform)
  const kept = favoriteOfTab(state, current) !== undefined
  const keys = effectiveAccelerator('favorite', state.settings.keyBindings, platform)
  const name = kept ? t('sidebar.retirer-des-favoris') : t('sidebar.ajouter-aux-favoris')
  return (
    <button className={`tb-link tb-star${kept ? ' on' : ''}`} aria-label={name} {...tipProps(name, keys ? [formatAccelerator(keys, platform)] : undefined)} onClick={() => void api().dispatch(favoriteToggle(state, current))}>
      <UiIcon name={kept ? 'star-filled' : 'star'} />
    </button>
  )
}

/** A login typed in this tab waits for an answer (three minutes at most): the key opens « Enregistrer le mot de passe ? », once the notice has gone. */
function PasswordKey({ tabId }: { tabId: string }) {
  if (useSnapshot()?.passwordOffer !== tabId) return null
  const name = t('password-offer.titre-court')
  return (
    <button className="tb-link tb-key" aria-label={name} aria-haspopup="dialog" {...tipProps(name)} onClick={(event) => api().openOverlay({ panel: 'passwordoffer', anchor: rectOf(event.currentTarget) })}>
      <UiIcon name="key" />
    </button>
  )
}

/** The page is not at 100 %: its zoom, small and quiet, in the right group; a click is « Taille réelle » (the zoom of the site is forgotten), whose keys the tooltip shows. */
function ZoomMark({ mark, keys, suffix }: { mark: string; keys: readonly string[]; suffix: string }) {
  return (
    <button className="tb-zoom" aria-label={t('toolbar.zoom-aria', { mark })} {...tipProps(`${t('toolbar.zoom-tip', { mark })}${suffix}`, keys.length > 0 ? [...keys] : undefined)} onClick={() => api().resetZoom()}>
      {mark}
    </button>
  )
}

/** « Extensions » (the pinning of the icons and the page of the extensions). */
function ExtensionsButton({ held }: { held: object }) {
  // A private window has no extensions: nothing to pin or to manage there. The menu is the one of the « button, with no icon that did not fit.
  if (useSnapshot()?.private === true) return null
  return (
    <button {...held} className="tb-button tb-extensions" aria-label={t('toolbar.extensions')} aria-haspopup="dialog" {...tipProps(t('toolbar.extensions'))} onClick={(e) => openExtensionsPopover(e.currentTarget)}>
      <UiIcon name="puzzle" />
    </button>
  )
}

/** The end of the bar (design handoff § 6.1): a rule, the pinned extension icons (`children`), « Extensions » (the pinning of the icons and the page of the extensions) and « Plus d'actions ». */
function BarEnd({ children, moreActions, extensions, tail, held }: { children?: ReactNode; moreActions: boolean; extensions: boolean; tail: ReactNode; held: object }) {
  const act = api()
  return (
    <>
      <span className="tb-rule" aria-hidden="true" />
      {children}
      {extensions && <ExtensionsButton held={held} />}
      {tail}
      {moreActions && (
        <button data-fixed="" className="tb-button tb-more" aria-label={t('toolbar.plus-d-actions')} aria-haspopup="menu" {...tipProps(t('toolbar.plus-d-actions'))} onClick={(e) => act.showMenu({ kind: 'toolbar', id: 'more', anchor: rectOf(e.currentTarget) })}>
          <UiIcon name="more" />
        </button>
      )}
    </>
  )
}
