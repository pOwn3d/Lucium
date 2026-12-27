import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { pageColorBehind, popoverSurface, spacePopoverSurface } from '@shared/command-bar'
import { spaceColorOf, spaceColorVars } from '@shared/theme-roles'
import { activeTab } from '@shared/sidebar'
import type { Boost, PermissionDecision } from '@shared/model'
import { connectionState, hostnameOf } from '@shared/url'
import { isDeveloperUrl } from '@shared/developer-mode'
import { MEDIA_PERMISSION, mayRemember, sitePermissionRows } from '@shared/permissions'
import { isCopyUnblocked } from '@shared/copy-unblock'
import { isJavascriptOff, javascriptHostOf } from '@shared/site-javascript'
import { isUnreadOff } from '@shared/unread-sites'
import { siteMuteRuleOf } from '@shared/muted-sites'
import { SITE_LANGUAGES, siteLanguageOf } from '@shared/site-language'
import { genericLocaleFor } from '@shared/fingerprint'
import { languageName } from '@shared/translate-quick'
import { AUTOPLAY_LABELS, autoplayHostOf, autoplayModeFor, siteAutoplayOf, type AutoplayMode } from '@shared/autoplay'
import { BOOST_NAME_MAX } from '@shared/boost-share'
import { renamedBoost } from '@shared/boost-rows'
import { clearHostOfUrl, isClearedOnClose } from '@shared/site-clear'
import { READABLE_LABELS, isReadableWebPage, siteReadableOf, type ReadableMode } from '@shared/readable-mode'
import { blockingFacts, pageStorage, readSections, sectionSummary, sectionTitle, toggleSection, writeSections, type SectionSummary, type SiteFacts, type SiteSectionId } from '@shared/site-sections'
import { useCardScheme } from './card-scheme'
import { api, useSnapshot } from './api'
import { CookieBannerPanel } from './CookieBannerPanel'
import { Icon } from './ui/Icon'
import { SizedIcon } from './ui/SizedIcon'
import { Shields } from './Shields'
import { SitePermissionRows } from './SitePermissions'
import { Select } from './ui/Select'
import './site-panel.css'
import { settingsPath } from '@shared/settings-path'
import { PLATFORM_FACTS, platformOf } from '@shared/platform'
import { NOTES_LIST_REQUEST } from '@shared/notes'
import { siteActions, type SiteActionId } from '@shared/site-actions'

/**
 * The page actions at the top of the panel, as tiles: the same actions, in the same order, as the menu « Plus d'actions » (shared/site-actions.ts decides which are
 * drawn for this page; the rules of the menu are left out). Each has the icon of the family that the menu gives it. The translate and JSON tools also follow their
 * own setting (Réglages › Outils web, Traduction): the main process refuses their panels when the function is off, whoever asks.
 */
// `short`: the word on a tile whose full name takes two lines; the full name is then its accessible name and its tooltip.
const SITE_TILES: Record<SiteActionId, { title: () => string; short?: () => string; icon: string }> = {
  find: { title: () => t('cmd.rechercher-dans-la-page'), short: () => t('site-panel.rechercher'), icon: 'search' },
  translate: { title: () => t('translate.translate'), icon: 'translate' },
  'translate-text': { title: () => t('cmd.traduire-du-texte'), icon: 'translate' },
  'translate-zone': { title: () => t('cmd.traduire-une-zone'), icon: 'capture-area' },
  capture: { title: () => t('toolbar.capturer'), icon: 'capture' },
  annotate: { title: () => t('toolbar.annoter-la-page-titre'), short: () => t('site-panel.annoter'), icon: 'annotate' },
  json: { title: () => t('json-panel.titre'), icon: 'json' },
  tweak: { title: () => t('toolbar.retoucher-ce-site'), icon: 'brush' },
  share: { title: () => t('toolbar.partager'), icon: 'share' },
  notes: { title: () => t('toolbar.toutes-les-notes'), icon: 'document' },
  split: { title: () => t('toolbar.ajouter-une-vue-scindee'), short: () => t('site-panel.vue-scindee'), icon: 'split' },
  qr: { title: () => t('menu.code-qr-de-cette-page'), icon: 'qr' }
}

/** Icons (names of the family) of the setting rows, drawn in the disc. */
const ROW_GLYPHS = {
  developer: 'bug',
  pip: 'pip',
  // The bin of the sheet it opens (« Effacer les données du site »); the broom stays with what runs by itself on close.
  erase: 'trash',
  onClose: 'clean',
  speaker: 'sound',
  language: 'globe',
  sound: 'play',
  code: 'code',
  copy: 'copy',
  bell: 'bell',
  moon: 'sleep'
} as const

/** How long a click on the name of a Tweak waits for a second one before it flips the switch: a double-click there renames the Tweak. */
export const NAME_DOUBLE_CLICK_MS = 300

const Disc = ({ on, children }: { on?: boolean; children: ReactNode }) => <span className={`scc-badge ${on ? 'on' : ''}`}>{children}</span>
const RowGlyph = ({ path }: { path: string }) => <Icon name={path} />

/** The glyph of the footer for each state of the connection: a padlock, a warning triangle, and the "i" of a page that has none. */
const CONNECTION_GLYPHS = { secure: 'lock', insecure: 'warning', none: 'info' } as const

/** The choices of the autoplay row, in the order a click goes through them: the general choice, then the site's own. */
const AUTOPLAY_CYCLE: Array<AutoplayMode | null> = [null, 'allow', 'block']

/** The choices of the readable-mode row, in the order a click goes through them: the default, then the site's own. */
const READABLE_CYCLE: Array<ReadableMode | null> = [null, 'dark', 'light', 'original']

/** A language as an entry of a list: French and Spanish write its name in lower case in a sentence. */
const listedName = (code: string): string => languageName(code).replace(/^./u, (first) => first.toLocaleUpperCase())

/**
 * A section of the panel: a title that says what is inside, folds on a click, and keeps nothing mounted while it is folded. Its header has no tooltip:
 * it shows its name and its chevron already, and a tooltip under the pointer only hid the top of the line below (tooltip-repeats.test.ts).
 */
export function SiteSection({ id, open, summary, onToggle, children }: { id: SiteSectionId; open: boolean; summary: SectionSummary | null; onToggle(): void; children?: ReactNode }) {
  const title = sectionTitle(id)
  const body = `scc-section-${id}`
  return (
    <section className={`scc-section ${open ? 'open' : ''}`}>
      <button type="button" className="scc-section-head" aria-expanded={open} aria-controls={open ? body : undefined} onClick={onToggle}>
        <SizedIcon name="chevron-right" size={12} className="scc-section-chevron" />
        <span className="scc-section-title">{title}</span>
        {summary && (
          <span className={`scc-section-sum ${summary.tone ?? ''}`}>
            {summary.tone && <SizedIcon name={summary.tone === 'ok' ? 'check' : 'warning'} size={12} />}
            {summary.text}
          </span>
        )}
      </button>
      {open && (
        <div id={body} className="scc-section-body" role="group" aria-label={title}>
          {children}
        </div>
      )}
    </section>
  )
}

/**
 * The site control center: a popover under the toolbar button with the page
 * actions, the extensions, the Tweaks of the site, the settings of the site and the state of the connection. `closing` plays the
 * fold back to the button before the layer goes away (the host removes the panel once it is over).
 */
export function SitePanel({ closing = false }: { closing?: boolean }) {
  const scheme = useCardScheme()
  const snapshot = useSnapshot()
  // A Tweak of the list being renamed in place, or waiting for the answer to "Supprimer ?" (one at a time).
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  // Which sections are open: remembered between two openings of the panel (the page's own storage; unreadable or full, the panel opens on the defaults).
  const [sections, setSections] = useState(() => readSections(pageStorage()))
  // The Tweak whose « Supprimer ? » was answered « Annuler »: its bin comes back in place of the question, and takes the focus the answer had.
  const refocusDelete = useRef<string | null>(null)
  // The Tweak whose name was just given (Return) or left (Escape) from the keyboard: its switch takes the focus back, which the field had.
  const refocusSwitch = useRef<string | null>(null)
  // A click on the name of a Tweak may be the first of a double-click, which renames it: the switch waits that long before it flips, so
  // that a double-click never turns the Tweak off and on again (each flip of a Tweak with a script reloads the pages of its site).
  const pendingFlip = useRef<{ timer: ReturnType<typeof setTimeout>; flip: () => void } | null>(null)
  useEffect(
    () => () => {
      // The panel closed during the wait: the click still flips the Tweak.
      const pending = pendingFlip.current
      pendingFlip.current = null
      if (!pending) return
      clearTimeout(pending.timer)
      pending.flip()
    },
    []
  )
  const act = api()
  if (!snapshot) return null
  const { state } = snapshot
  const tab = activeTab(state)
  const surface = popoverSurface(pageColorBehind(tab ? (snapshot.runtime.tabs[tab.id]?.color ?? null) : undefined), scheme)
  // The card leans toward the colour of the active space, and its active discs and focus take that colour's solid tokens (the sidebar's own: --espace-plein).
  const space = state.spaces.find((s) => s.id === state.activeSpaceId)
  const tinted = spacePopoverSurface(surface, space ? spaceColorOf(space.theme) : null, scheme)
  const style = { colorScheme: scheme, '--scc-fill': tinted.fill, '--scc-tile': tinted.tile, ...(space ? spaceColorVars(space.theme, scheme) : {}) } as CSSProperties
  const arrow = (
    <svg className="scc-arrow" width="30" height="9" viewBox="0 0 30 9" aria-hidden="true">
      <path d="M0 9C7 9 9.500 0 15 0s8 9 15 9Z" fill="currentColor" />
    </svg>
  )
  if (!tab || !URL.canParse(tab.url)) {
    return (
      <div className={`scc ${closing ? 'closing' : ''}`} style={style} role="dialog" aria-label={t('settings.site')}>
        {arrow}
        <p className="muted">{t('site-panel.aucun-site-ouvert')}</p>
      </div>
    )
  }
  const url = new URL(tab.url)
  const host = hostnameOf(tab.url)
  const untrusted = snapshot.runtime.tabs[tab.id]?.untrustedCertificate === true
  const connection = connectionState(tab.url, untrusted || snapshot.runtime.tabs[tab.id]?.certificateRefused === true)
  // The answers remembered for a page of a container are the container's own: the panel shows those, and forgets those.
  const container = tab.container !== undefined && tab.private !== true ? state.settings.containers.find((c) => c.id === tab.container) : undefined
  const answers = (container ? container.permissions?.[url.origin] : state.sitePermissions[url.origin]) ?? {}
  // The camera and the microphone have a row of their own, so that they can be allowed before a page asks (a window with no place for the question never shows it).
  // A private tab keeps nothing: an answer written for it would leave its site in the settings.
  const mediaAnswer = answers[MEDIA_PERMISSION]
  const mediaRow = tab.private !== true && !snapshot.private && mayRemember(url.origin, MEDIA_PERMISSION)
  const permissions = Object.entries(answers).filter(([permission]) => permission !== MEDIA_PERMISSION)
  // A container has answers of its own and none for every site; the profile's answers hold the one for the notifications of every site.
  const permissionRows = sitePermissionRows(container ? { [url.origin]: container.permissions?.[url.origin] ?? {} } : state.sitePermissions, url.origin, mediaRow)
  const decide = (permission: string, decision: PermissionDecision | null) =>
    void act.dispatch(container ? { type: 'container/permission', id: container.id, origin: url.origin, permission, decision } : { type: 'permission/set', origin: url.origin, permission, decision })
  const boosts = state.boosts.filter((b) => host === b.host || host.endsWith(`.${b.host}`))
  const cancelPendingFlip = () => {
    if (pendingFlip.current) clearTimeout(pendingFlip.current.timer)
    pendingFlip.current = null
  }
  const rename = (b: Boost) => {
    cancelPendingFlip()
    setRenaming({ id: b.id, name: b.name })
  }
  // A key (a click of detail 0) or a click beside the name flips the Tweak at once; a click on the name waits for a possible second one.
  const flipBoost = (b: Boost, event: { detail: number; target: EventTarget | null }) => {
    const flip = () => void act.dispatch({ type: 'boost/save', boost: { ...b, enabled: !b.enabled } })
    const onName = event.detail > 0 && (event.target as Element | null)?.closest?.('.scc-boost-name') != null
    cancelPendingFlip()
    if (!onName) return flip()
    // The second click of a double-click: the double-click renames, the switch stays as it was.
    if (event.detail > 1) return
    const timer = setTimeout(() => {
      pendingFlip.current = null
      flip()
    }, NAME_DOUBLE_CLICK_MS)
    pendingFlip.current = { timer, flip }
  }
  const developer = isDeveloperUrl(tab.url, state.settings.developerHosts)
  const ownAutoplay = siteAutoplayOf(state.settings.siteAutoplay, tab.url)
  const ownLanguage = siteLanguageOf(state.settings.siteLanguage, tab.url)
  const effectiveAutoplay = autoplayModeFor(state.settings, tab.url)
  // What a site is asked in while it has no choice: the language of the application (navigator.language), or English under the generic locale.
  const luciumLanguage = genericLocaleFor(state.settings, tab.url) ? 'en' : (navigator.language.split('-')[0] ?? 'en')
  const nextAutoplay = AUTOPLAY_CYCLE[(AUTOPLAY_CYCLE.indexOf(ownAutoplay) + 1) % AUTOPLAY_CYCLE.length] ?? null
  // What a private tab visits is not written to the settings: no per-site choice is offered for it.
  const clearable = !snapshot.private && tab.private !== true && clearHostOfUrl(tab.url) !== null
  // JavaScript of the site: offered for every web page, but for a private tab (its sites are not kept).
  const javascriptShown = tab.private !== true && javascriptHostOf(tab.url) !== null
  // The unread count of the site: offered for every web page but a private tab's (its sites are not kept).
  // The sound of the site is offered on the same pages (in a private window, over its own list).
  const unreadShown = tab.private !== true && autoplayHostOf(tab.url) !== null
  const unreadOff = isUnreadOff(state.settings.siteUnreadOff, tab.url)
  const soundOff = siteMuteRuleOf(state.settings.siteMuted, tab.url) !== null
  const javascriptOff = isJavascriptOff(state.settings.siteJavascriptOff, tab.url)
  const copyUnblocked = isCopyUnblocked(state.settings.siteCopyUnblock, tab.url)
  const clearOnClose = state.settings.siteDataClearOnCloseEnabled && isClearedOnClose(state.settings.siteDataClearOnClose, tab.url)
  // The readable mode of the site: its own choice, else the default. Nothing is written for a private tab or window (their sites are not kept).
  const ownReadable = siteReadableOf(state.settings.siteReadableMode, tab.url)
  const readableShown = isReadableWebPage(tab.url) && tab.private !== true && !snapshot.private
  const shownReadable = ownReadable ?? state.settings.readableMode
  const nextReadable = READABLE_CYCLE[(READABLE_CYCLE.indexOf(ownReadable) + 1) % READABLE_CYCLE.length] ?? null
  const toggle = (id: SiteSectionId) => {
    const next = toggleSection(sections, id)
    setSections(next)
    writeSections(pageStorage(), next)
  }
  // What the titles say of the sections, so that the state reads without opening them.
  const blocking = blockingFacts(tab.url, tab.private === true, state.settings)
  const decisions = [...permissions.map(([, decision]) => decision), ...(mediaAnswer ? [mediaAnswer] : [])]
  // The autoplay of this site is always offered (but for a private tab, whose sites are not kept).
  const autoplayShown = tab.private !== true && autoplayHostOf(tab.url) !== null
  const facts: SiteFacts = {
    blocking: blocking.state,
    allowed: decisions.filter((d) => d === 'allow').length,
    denied: decisions.filter((d) => d === 'deny').length,
    clearOnClose: clearable && clearOnClose,
    // What is on for this site. Automatic Picture in Picture is not counted: it is one setting for every site, shown here for its switch.
    displayOn: [developer, readableShown && shownReadable !== 'original', autoplayShown && ownAutoplay === 'allow', autoplayShown && ownLanguage !== null, javascriptShown && javascriptOff, javascriptShown && copyUnblocked, unreadShown && unreadOff, unreadShown && soundOff].filter(Boolean).length,
    boosts: boosts.length,
    boostsOn: boosts.filter((b) => b.enabled).length
  }
  const tiles = siteActions({ url: tab.url, host, privateTab: tab.private === true, privateWindow: snapshot.private === true, settings: state.settings, shareSheet: PLATFORM_FACTS[platformOf(snapshot.platform)].shareSheet, imageText: PLATFORM_FACTS[platformOf(snapshot.platform)].imageText, annotateEnabled: snapshot.annotateEnabled === true }).filter((entry): entry is SiteActionId => entry !== 'separator')
  const run = (id: SiteActionId) => {
    // The panels replace this one when they open; the share menu and the annotation act on the page itself, so the panel is put away first.
    if (id === 'find') act.openOverlay({ panel: 'find' })
    // The tile opens the same submenu as « Capturer » of the menu ⋯ (area, visible part, whole page): the panel is put away, the menu opens at the pointer.
    else if (id === 'capture') (act.closeOverlay(), act.showMenu({ kind: 'toolbar', id: 'capture' }))
    else if (id === 'translate') act.openOverlay({ panel: 'translate' })
    else if (id === 'translate-text') void act.translateText({ action: 'open-window' })
    else if (id === 'translate-zone') act.openOverlay({ panel: 'capture', translate: true })
    else if (id === 'json') act.openOverlay({ panel: 'json' })
    else if (id === 'tweak') act.openOverlay({ panel: 'boost', host })
    else if (id === 'share') (act.closeOverlay(), act.shareSite())
    else if (id === 'annotate') (act.closeOverlay(), act.annotatePage())
    else if (id === 'notes') act.openOverlay(NOTES_LIST_REQUEST)
    else if (id === 'split') act.openOverlay({ panel: 'commandbar', mode: 'split', initial: '' })
    else if (id === 'qr') act.openOverlay({ panel: 'qr', text: tab.url })
  }

  return (
    <div className={`scc ${closing ? 'closing' : ''}`} style={style} role="dialog" aria-label={t('site-panel.infos-et-reglages-du-site')}>
      {arrow}
      <div className="scc-footer">
        {/* Only http: warns. A page with no connection to judge (a file, about:blank, a page of an extension) says what it is, not that it is unsafe. */}
        <span className={`scc-secure ${connection === 'insecure' ? 'warning' : connection === 'secure' ? 'safe' : ''}`}>
          <SizedIcon name={CONNECTION_GLYPHS[connection]} size={14} />
          {connection === 'secure' ? t('site-panel.securise') : untrusted && connection === 'insecure' ? t('site-panel.non-securise-certificat-accepte') : connection === 'insecure' ? t('site-panel.non-securise') : t('site-panel.page-locale')}
        </span>
        {/* The certificate of the page on screen, read by the main process: an https page has one, an http page says it has none. A page of no server has nothing to show. */}
        {connection !== 'none' && (
          <button type="button" className="scc-cert" onClick={() => act.openOverlay({ panel: 'certificate' })}>
            {t('site-panel.certificat')}
            <SizedIcon name="chevron-right" size={12} />
          </button>
        )}
      </div>

      <div className="scc-tiles">
        {tiles.map((id) => (
          <button key={id} className="scc-tile" aria-label={SITE_TILES[id].title()} title={SITE_TILES[id].short ? SITE_TILES[id].title() : undefined} aria-haspopup={id === 'capture' ? 'menu' : undefined} onClick={() => run(id)}>
            <Icon name={SITE_TILES[id].icon} />
            <span>{(SITE_TILES[id].short ?? SITE_TILES[id].title)()}</span>
            {id === 'capture' && <SizedIcon name="chevron-right" size={12} className="scc-tile-more" />}
          </button>
        ))}
      </div>

      <div className="scc-scroll">
        {blocking.shown && (
          <SiteSection id="blocking" open={sections.blocking} summary={sectionSummary('blocking', facts)} onToggle={() => toggle('blocking')}>
            <Shields url={tab.url} tabId={tab.id} />
            <CookieBannerPanel url={tab.url} tabId={tab.id} privateTab={tab.private === true} />
          </SiteSection>
        )}

        {permissionRows.length > 0 && (
          <SiteSection id="permissions" open={sections.permissions} summary={sectionSummary('permissions', facts)} onToggle={() => toggle('permissions')}>
            <SitePermissionRows rows={permissionRows} onDecide={decide} />
          </SiteSection>
        )}

        <SiteSection id="data" open={sections.data} summary={sectionSummary('data', facts)} onToggle={() => toggle('data')}>
          <button className="scc-setting" onClick={() => act.openOverlay({ panel: 'sitedata' })}>
            <Disc>
              <RowGlyph path={ROW_GLYPHS.erase} />
            </Disc>
            <span className="scc-setting-text">
              <strong>{t('site-panel.effacer-les-donnees')}</strong>
              <span>{t('site-panel.cookies-cache-stockage')}</span>
            </span>
          </button>

          {clearable && (
            <button className="scc-setting" title={t('site-panel.effacer-les-cookies-et-le-stockage-de-ce-site', { settingsPath: settingsPath('clearOnClose') })} role="switch" aria-checked={clearOnClose} onClick={() => void act.dispatch({ type: 'siteclear/site', site: tab.url, on: !clearOnClose, tabId: tab.id })}>
              <Disc on={clearOnClose}>
                <RowGlyph path={ROW_GLYPHS.onClose} />
              </Disc>
              <span className="scc-setting-text">
                <strong>{t('site-panel.effacer-a-la-fermeture')}</strong>
                <span>{clearOnClose ? t('site-panel.active') : t('menu.desactive')}</span>
              </span>
            </button>
          )}
        </SiteSection>

        <SiteSection id="display" open={sections.display} summary={sectionSummary('display', facts)} onToggle={() => toggle('display')}>
          <button className="scc-setting" title={t('site-panel.mode-developpeur-pour-ce-site-d', { shortcut: shortcutSuffix('developerMode', state.settings.keyBindings, platformOf(snapshot.platform)) })} role="switch" aria-checked={developer} onClick={() => void act.dispatch({ type: 'developer/site', site: host, enabled: !developer })}>
            <Disc on={developer}>
              <RowGlyph path={ROW_GLYPHS.developer} />
            </Disc>
            <span className="scc-setting-text">
              <strong>{t('sidebar.mode-developpeur')}</strong>
              <span>{developer ? t('site-panel.active') : t('menu.desactive')}</span>
            </span>
          </button>
          {readableShown && (
            <button
              className="scc-setting"
              title={t('site-panel.contraste-de-la-page-pour-ce-site-hint', { hint: READABLE_LABELS[shownReadable].hint })}
              onClick={() => void act.dispatch({ type: 'readable/site', site: tab.url, mode: nextReadable, tabId: tab.id })}
            >
              <Disc on={shownReadable !== 'original'}>
                <RowGlyph path={ROW_GLYPHS.moon} />
              </Disc>
              <span className="scc-setting-text">
                <strong>{t('site-panel.contraste-de-la-page')}</strong>
                <span>{ownReadable === null ? t('site-panel.par-defaut-name', { name: READABLE_LABELS[state.settings.readableMode].name }) : READABLE_LABELS[ownReadable].name}</span>
              </span>
            </button>
          )}
          {javascriptShown && (
            <button className="scc-setting" title={t('site-panel.javascript-hint')} role="switch" aria-checked={!javascriptOff} onClick={() => void act.dispatch({ type: 'javascript/site', site: tab.url, off: !javascriptOff, tabId: tab.id })}>
              <Disc on={!javascriptOff}>
                <RowGlyph path={ROW_GLYPHS.code} />
              </Disc>
              <span className="scc-setting-text">
                <strong>{t('site-panel.javascript')}</strong>
                <span>{javascriptOff ? t('site-panel.javascript-bloque') : t('site-panel.javascript-autorise')}</span>
              </span>
            </button>
          )}
          {/* Offered where the JavaScript row is: a web page whose tab keeps what is chosen for its site. */}
          {javascriptShown && (
            <button className="scc-setting" title={t('site-panel.copy-unblock-hint')} role="switch" aria-checked={copyUnblocked} onClick={() => void act.dispatch({ type: 'copyunblock/site', site: tab.url, on: !copyUnblocked, tabId: tab.id })}>
              <Disc on={copyUnblocked}>
                <RowGlyph path={ROW_GLYPHS.copy} />
              </Disc>
              <span className="scc-setting-text">
                <strong>{t('site-panel.copy-unblock')}</strong>
                <span>{copyUnblocked ? t('site-panel.copy-unblock-on') : t('site-panel.copy-unblock-off')}</span>
              </span>
            </button>
          )}
          {unreadShown && (
            <button className="scc-setting" title={t('site-panel.son-du-site-hint')} role="switch" aria-checked={!soundOff} onClick={() => void act.dispatch({ type: 'mute/site', site: tab.url, muted: !soundOff, tabId: tab.id })}>
              <Disc on={!soundOff}>
                <RowGlyph path={ROW_GLYPHS.speaker} />
              </Disc>
              <span className="scc-setting-text">
                <strong>{t('site-panel.son-du-site')}</strong>
                <span>{soundOff ? t('site-panel.son-du-site-coupe') : t('site-panel.son-du-site-actif')}</span>
              </span>
            </button>
          )}
          {unreadShown && (
            <button className="scc-setting" title={t('site-panel.notifications-hint')} role="switch" aria-checked={!unreadOff} onClick={() => void act.dispatch({ type: 'unread/site', site: tab.url, off: !unreadOff, tabId: tab.id })}>
              <Disc on={!unreadOff}>
                <RowGlyph path={ROW_GLYPHS.bell} />
              </Disc>
              <span className="scc-setting-text">
                <strong>{t('site-panel.notifications')}</strong>
                <span>{unreadOff ? t('site-panel.notifications-masque') : t('site-panel.notifications-affiche')}</span>
              </span>
            </button>
          )}
          <button className="scc-setting" role="switch" aria-checked={state.settings.autoPictureInPicture} onClick={() => void act.dispatch({ type: 'settings/update', patch: { autoPictureInPicture: !state.settings.autoPictureInPicture } })}>
            <Disc on={state.settings.autoPictureInPicture}>
              <RowGlyph path={ROW_GLYPHS.pip} />
            </Disc>
            <span className="scc-setting-text">
              <strong>{t('site-panel.image-dans-l-image-automatique')}</strong>
              {/* The only row of the section that is not about this site alone: said in the row. */}
              <span>{state.settings.autoPictureInPicture ? t('site-panel.autorisee-pour-tous-les-sites') : t('site-panel.desactivee-pour-tous-les-sites')}</span>
            </span>
          </button>
          {autoplayShown && (
            <button
              className="scc-setting"
              title={t('site-panel.lecture-automatique-pour-ce-site-hint', { hint: AUTOPLAY_LABELS[effectiveAutoplay].hint })}
              onClick={() => void act.dispatch({ type: 'autoplay/site', site: tab.url, mode: nextAutoplay, tabId: tab.id })}
            >
              <Disc on={ownAutoplay === 'allow'}>
                <RowGlyph path={ROW_GLYPHS.sound} />
              </Disc>
              <span className="scc-setting-text">
                <strong>{t('site-panel.lecture-automatique')}</strong>
                <span>{ownAutoplay === null ? t('site-panel.par-defaut-name', { name: AUTOPLAY_LABELS[effectiveAutoplay].name }) : AUTOPLAY_LABELS[ownAutoplay].name}</span>
              </span>
            </button>
          )}
          {autoplayShown && (
            <div className="scc-setting" title={t('site-panel.langue-du-site-hint')}>
              <Disc on={ownLanguage !== null}>
                <RowGlyph path={ROW_GLYPHS.language} />
              </Disc>
              <span className="scc-setting-text">
                <strong id="scc-language-name">{t('site-panel.langue-du-site')}</strong>
                <span>{ownLanguage === null ? t('site-panel.langue-par-defaut') : t('site-panel.langue-choisie')}</span>
              </span>
              <Select<string>
                className="scc-language"
                labelledBy="scc-language-name"
                value={ownLanguage ?? ''}
                onChange={(language) => void act.dispatch({ type: 'language/site', site: tab.url, language: language || null, tabId: tab.id })}
                options={[
                  { value: '', label: ownLanguage === null ? listedName(luciumLanguage) : t('site-panel.name-de-lucium', { name: listedName(luciumLanguage) }) },
                  // Lucium's own language is the first entry already: listed twice only while it is the site's explicit choice.
                  ...SITE_LANGUAGES.filter((code) => code !== luciumLanguage || code === ownLanguage).map((code) => ({ value: code, label: listedName(code) }))
                ]}
              />
            </div>
          )}
        </SiteSection>

        {boosts.length > 0 && (
          <SiteSection id="boosts" open={sections.boosts} summary={sectionSummary('boosts', facts)} onToggle={() => toggle('boosts')}>
            {boosts.map((b) =>
              deleting === b.id ? (
                // A key of its own: with the row's key React would keep the buttons of the row and only change what they say. The bin that was
                // just clicked, and has the focus, would become « Supprimer », and « Annuler » would not be mounted, so never take the focus.
                <div key={`${b.id}:confirm`} className="scc-boost-row scc-boost-confirm" role="group" aria-label={t('site-panel.supprimer-name-question', { name: b.name })}>
                  <span>{t('site-panel.supprimer-name-question', { name: b.name })}</span>
                  <button
                    type="button"
                    className="scc-mini"
                    autoFocus
                    onClick={() => {
                      refocusDelete.current = b.id
                      setDeleting(null)
                    }}
                  >
                    {t('confirm-box.annuler')}
                  </button>
                  <button
                    type="button"
                    className="scc-mini danger"
                    onClick={() => {
                      setDeleting(null)
                      void act.dispatch({ type: 'boost/delete', id: b.id })
                    }}
                  >
                    {t('site-panel.supprimer')}
                  </button>
                </div>
              ) : renaming?.id === b.id ? (
                <div key={b.id} className="scc-boost-row scc-boost-rename">
                  <input
                    className="scc-rename-field"
                    autoFocus
                    maxLength={BOOST_NAME_MAX}
                    aria-label={t('site-panel.nom-de-la-retouche')}
                    value={renaming.name}
                    onChange={(e) => setRenaming({ id: b.id, name: e.target.value })}
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={() => setRenaming(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation()
                        refocusSwitch.current = b.id
                        setRenaming(null)
                      } else if (e.key === 'Enter') {
                        const name = renamedBoost(renaming.name, b.name)
                        refocusSwitch.current = b.id
                        setRenaming(null)
                        if (name !== null) void act.dispatch({ type: 'boost/save', boost: { ...b, name } })
                      }
                    }}
                  />
                </div>
              ) : (
              <div
                key={b.id}
                className="scc-boost-row"
                // F2 renames the Tweak from the keyboard, wherever the focus is in its row: the double-click on the name is the pointer's way.
                onKeyDown={(e) => {
                  if (e.key !== 'F2') return
                  e.preventDefault()
                  rename(b)
                }}
              >
                <button
                  ref={(row) => {
                    if (!row || refocusSwitch.current !== b.id) return
                    refocusSwitch.current = null
                    row.focus()
                  }}
                  className="scc-setting scc-boost"
                  role="switch"
                  aria-checked={b.enabled}
                  onClick={(e) => flipBoost(b, e)}
                >
                  <Disc on={b.enabled}>
                    <Icon name="sparkle" />
                  </Disc>
                  <span className="scc-setting-text">
                    <strong className="scc-boost-name" onDoubleClick={() => rename(b)}>
                      {b.name}
                    </strong>
                    <span>{b.enabled ? t('site-panel.activee') : t('site-panel.desactivee')}</span>
                  </span>
                </button>
                {/* After the switch, in the order of the keyboard: edit, export, delete. Each one in view, beside the others. */}
                <div className="scc-boost-actions">
                  <button
                    type="button"
                    className="scc-boost-action scc-edit"
                    title={t('site-panel.modifier-name', { name: b.name })}
                    aria-label={t('site-panel.modifier-name', { name: b.name })}
                    onClick={() => act.openOverlay({ panel: 'boost', host: b.host, id: b.id })}
                  >
                    <Icon name="rename" />
                  </button>
                  {state.settings.boostSharing && !snapshot.private && (
                    <button
                      type="button"
                      className="scc-boost-action scc-export"
                      title={t('site-panel.exporter-name', { name: b.name })}
                      aria-label={t('site-panel.exporter-name', { name: b.name })}
                      onClick={() => void act.boostShare({ kind: 'export-file', boostId: b.id }).catch((error: unknown) => console.error('[boost] sharing failed:', error))}
                    >
                      <Icon name="share" />
                    </button>
                  )}
                  <button
                    type="button"
                    ref={(bin) => {
                      if (!bin || refocusDelete.current !== b.id) return
                      refocusDelete.current = null
                      bin.focus()
                    }}
                    className="scc-boost-action scc-delete"
                    title={t('site-panel.supprimer-name', { name: b.name })}
                    aria-label={t('site-panel.supprimer-name', { name: b.name })}
                    onClick={() => setDeleting(b.id)}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </div>
              )
            )}
          </SiteSection>
        )}
      </div>

    </div>
  )
}

import { t } from '@shared/i18n'
import { shortcutSuffix } from '@shared/keybindings'
