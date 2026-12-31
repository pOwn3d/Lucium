// The Extensions page (chrome://extensions): the extensions of each profile, and the developer's tools (reload, errors and journal,
// load a folder, pack). A tab (lucium-ui://extensions/, shared/internal-page.ts) with the look of Settings, laid out the way extension pages usually are, so that each thing is where it is expected: the
// menu ☰ on the left, the search and the switch "Mode développeur" on the right, the developer's bar under it, a grid of cards (Détails, Supprimer,
// Erreurs, the switch at the bottom right) and a page "Détails" with its rows. Nothing is decided here: each action is one request to the main
// process (shared/extension-page.ts), which checks it and answers with a sentence; the list itself comes with the snapshots.

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import type { ExtensionInfo, InternalPageApi } from '@shared/ipc'
import type { Settings } from '@shared/model'
import type { JournalEntry } from '@shared/extension-journal'
import { JOURNAL_MAX, journalCounts, journalRuns, noiseOf } from '@shared/extension-journal'
import { takenExtensionShortcuts } from '@shared/keybindings'
import { formatAcceleratorFor, platformOf } from '@shared/platform'
import {
  copyToShow,
  dataAccessLine,
  requestBlockingLine,
  proxyControlLine,
  proxyPilotSwitch,
  extensionRows,
  extensionState,
  filterRows,
  inspectDisabledReason,
  journalOf,
  keptAfterClear,
  legacyManifestLine,
  extensionsPath,
  listedProfiles,
  parseExtensionsLocation,
  profileToShow,
  readDeveloperMode,
  sortRows,
  stateLabel,
  unlistedJournal,
  writeDeveloperMode,
  type ExtensionDetail,
  type ExtensionRow,
  type ExtensionsReply,
  type ExtensionsRequest,
  type ExtensionsTarget
} from '@shared/extension-page'
import { STORE_ORIGIN } from '@shared/web-store'
import { profileLabel, type ProfileOverrides } from '@shared/profiles'
import { captureOffLine, captureSwitch } from '@shared/tab-capture'
import { userScriptsSwitch } from '@shared/extension-user-scripts'
import { api, useSnapshot } from './api'
import { SearchGlyph } from './templates/glyphs'
import { SizedIcon } from './ui/SizedIcon'
import { Select } from './ui/Select'
import { getLanguage, t, tp } from '@shared/i18n'
import { ipcErrorText } from '@shared/ipc-error'
import { JournalActions, JournalPanel } from './ExtensionJournal'
import { tabListKeys } from './radio-keys'
import { settingsPath } from '@shared/settings-path'

const POLL_MS = 1500

/** The calls only the tab of this page has (preload/internal-extensions.ts). */
const pageApi = (): InternalPageApi => api() as unknown as InternalPageApi

interface Notice {
  text: string
  failed: boolean
  /** "Annuler": puts back the folder that was just removed. */
  undo?: boolean
}

/**
 * Moves the page to a view. The address of the tab follows it (`history.pushState`, which reloads nothing and which the tab's Back goes back through), as
 * `chrome://extensions/shortcuts` and `chrome://extensions/?id=<extension>` do in Chrome; the page itself listens to `popstate` for what the address asks.
 */
export function navigate(target: ExtensionsTarget): void {
  // The view already shown (its tab clicked again) is not a step for Back to go through.
  if (extensionsPath(target) === `${location.pathname}${location.search}`) return
  history.pushState(null, '', extensionsPath(target))
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export { JournalLines } from './ExtensionJournal'

// ---- small pieces ----

const BackGlyph = () => <SizedIcon name="chevron-left" size={14} />
const ForwardGlyph = () => <SizedIcon name="chevron-right" size={12} />
const MenuGlyph = () => <SizedIcon name="more" size={16} />
const ReloadGlyph = () => <SizedIcon name="reload" size={14} />

/** One "Supprimer" for both kinds: a Web Store extension is uninstalled from its profile, a folder is taken out of every profile. */
function removalOf(info: ExtensionInfo): { request: ExtensionsRequest; title: string } {
  return info.source === 'unpacked'
    ? { request: { op: 'remove-folder', extensionId: info.id }, title: t('extpage.sort-l-extension-de-tous-les-profils-le-dossier-n-est-pas-touche') }
    : { request: { op: 'uninstall', profileId: info.profileId, extensionId: info.id }, title: t('extpage.supprime-l-extension-et-ses-donnees-du-profil') }
}

/** The picture of the extension, or its initial when the manifest gives none. */
function Picture({ row }: { row: Pick<ExtensionRow, 'info' | 'detail'> }) {
  return (
    <span className="xp-glyph" aria-hidden="true">
      {row.detail?.icon ? <img src={row.detail.icon} alt="" /> : row.info.name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

/** A word on a pastille: the state is written, the colour and the icon only repeat it. */
function Chip({ tone, icon, children }: { tone?: 'ok' | 'danger' | 'warn' | 'outline'; icon?: string; children: ReactNode }) {
  return (
    <span className={`xp-chip ${tone ?? ''}`}>
      {icon && <SizedIcon name={icon} size={12} />}
      {children}
    </span>
  )
}

/** The name, the version and the state in words, on a card and at the top of "Détails". */
function NameLine({ row, nameId }: { row: ExtensionRow; nameId: string }) {
  return (
    <div className="xp-name">
      <div className="xp-lead">
        <span className="xp-called">
          <span id={nameId}>{row.info.name}</span> <span className="xp-ver">{row.info.version}</span>
        </span>
        <Chip tone={row.state === 'enabled' ? 'ok' : row.state === 'failed' ? 'danger' : undefined} {...(row.state === 'enabled' ? { icon: 'check' } : {})}>{stateLabel(row.state)}</Chip>
      </div>
      {row.errors - (row.lucium ?? 0) > 0 && <Chip tone="outline">{tp('extpage.count-erreurs-extension', row.errors - (row.lucium ?? 0))}</Chip>}
      {(row.lucium ?? 0) > 0 && <Chip tone="outline">{tp('extpage.count-erreurs-lucium', row.lucium ?? 0)}</Chip>}
      {row.info.source === 'unpacked' && <Chip icon="folder">{t('extpage.non-empaquetee')}</Chip>}
    </div>
  )
}

function DeveloperSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const id = useId()
  return (
    <label className="xp-dev" htmlFor={id}>
      {t('extpage.mode-developpeur')}
      <input id={id} type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** The ☰ menu: the list, the shortcuts, the Web Store, and (Lucium's own) the settings of the extensions. Closed by Échap or by leaving it. */
function MainMenu({ view, webStore }: { view: ExtensionsTarget['view']; webStore: boolean }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    if (open) nav.current?.querySelector('button')?.focus()
  }, [open])
  const go = (run: () => void) => () => {
    setOpen(false)
    run()
  }
  return (
    <div
      className="xp-menu"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault()
          setOpen(false)
          button.current?.focus()
        }
      }}
    >
      <button ref={button} className="tk-btn quiet xp-icon" aria-label={t('toolbar.plus-d-actions')} title={t('toolbar.plus-d-actions')} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <MenuGlyph />
      </button>
      <nav ref={nav} id={id} className="xp-pop" hidden={!open} aria-label={t('toolbar.plus-d-actions')}>
        <button className="xp-item" aria-current={view === 'list' ? 'page' : undefined} onClick={go(() => navigate({ view: 'list' }))}>
          {t('extpage.mes-extensions')}
        </button>
        <button className="xp-item" aria-current={view === 'shortcuts' ? 'page' : undefined} onClick={go(() => navigate({ view: 'shortcuts' }))}>
          {t('extpage.raccourcis-clavier')}
        </button>
        {webStore && (
          <button className="xp-item" onClick={go(() => api().openWebStore())}>
            {t('extension-settings.chrome-web-store')}
          </button>
        )}
        <button className="xp-item" onClick={go(() => api().openOverlay({ panel: 'settings', pane: 'tools', anchor: 'extensions' }))}>
          {t('extpage.reglages-des-extensions-points')}
        </button>
      </nav>
    </div>
  )
}

type ListView = 'list' | 'store'

/** The two tabs at the top of the page. « Boutique » is greyed out, with the reason written beside it, while installing from the store is switched off. */
export function ViewTabs({ view, installed, storeAllowed, onShow }: { view: ListView; installed: number; storeAllowed: boolean; onShow: (view: ListView) => void }) {
  const tab = (id: ListView, label: string, count?: number, disabled = false) => (
    <button
      id={`xp-tab-${id}`}
      className="xp-tab"
      role="tab"
      aria-selected={view === id}
      aria-controls={view === id ? 'xp-panel' : undefined}
      aria-describedby={disabled ? 'xp-store-off' : undefined}
      tabIndex={view === id ? 0 : -1}
      disabled={disabled}
      onClick={() => onShow(id)}
    >
      {id === 'store' && <SizedIcon name="store" size={14} />}
      {label}
      {count !== undefined && <span className="xp-count"> {count}</span>}
    </button>
  )
  return (
    <div className="xp-tabbar">
      <div className="xp-tabs" role="tablist" aria-label={t('extpage.extensions')} onKeyDown={tabListKeys}>
        {tab('list', t('extpage.installees'), installed)}
        {/* The tab shown stays reachable: an address can lead to the store's tab while the store is off. */}
        {tab('store', t('extpage.boutique'), undefined, !storeAllowed && view !== 'store')}
      </div>
      {!storeAllowed && (
        <p id="xp-store-off" className="xp-note">
          {t('browser.l-installation-depuis-le-chrome-web-store-est', { settingsPath: settingsPath('webStoreInstall') })}
        </p>
      )}
    </div>
  )
}

/** Whose page the tab « Boutique » shows, in sight above it: the address of the tab says « Extensions ». */
const StoreAddress = () => <p className="xp-store-address">{new URL(STORE_ORIGIN).host}</p>

/**
 * What the tab « Boutique » shows: the store itself, drawn by the main process over the room kept here (shell/store-view.ts; the store refuses to be
 * framed, `x-frame-options: DENY`), with the way to the store in a tab above it. When it is not drawn, or the system says there is no network, that
 * way is all there is. Nothing is asked of Google while another tab is shown.
 */
export function StorePanel({ allowed, online, onRetry, drawn = null, room }: { allowed: boolean; online: boolean; onRetry: () => void; drawn?: boolean | null; room?: Ref<HTMLDivElement> }) {
  if (!allowed) return null
  if (online && drawn !== false) {
    return (
      <>
        <div className="xp-store-bar">
          <button className="tk-btn quiet" onClick={() => api().openWebStore()}>
            {t('extpage.ouvrir-la-boutique-dans-un-onglet')}
          </button>
        </div>
        <StoreAddress />
        <div ref={room} className="xp-store-room" />
      </>
    )
  }
  return (
    <div className="tk-empty" role="status">
      <StoreAddress />
      <b>{online ? t('extpage.la-boutique-ne-s-affiche-pas-ici') : t('extpage.la-boutique-n-est-pas-joignable')}</b>
      <button className="tk-btn primary" onClick={online ? () => api().openWebStore() : onRetry}>
        {online ? t('extpage.ouvrir-la-boutique-dans-un-onglet') : t('extpage.reessayer')}
      </button>
    </div>
  )
}

/** The place of an element in the page, as the main process takes it (CSS pixels, whole). */
export function placeOf(element: Pick<Element, 'getBoundingClientRect'>): { x: number; y: number; width: number; height: number } {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { x: Math.round(left), y: Math.round(top), width: Math.round(width), height: Math.round(height) }
}

/** The extensions from the store that are in `now` and were not in `before`. */
export function addedFromStore(before: ReadonlySet<string>, now: readonly ExtensionInfo[]): ExtensionInfo[] {
  return now.filter((info) => info.source === 'store' && !before.has(`${info.profileId}:${info.id}`))
}

/** Calls `read` each time the system says the network came or went; answers how to stop listening. */
export function watchNetwork(source: Pick<Window, 'addEventListener' | 'removeEventListener'>, read: () => void): () => void {
  source.addEventListener('online', read)
  source.addEventListener('offline', read)
  return () => {
    source.removeEventListener('online', read)
    source.removeEventListener('offline', read)
  }
}

function Frame({ title, menu, back, tools, tabs, view, children }: { title: string; menu: ReactNode; back?: () => void; tools?: ReactNode; tabs?: ReactNode; view?: ListView; children: ReactNode }) {
  return (
    <div className="xp">
      <header className="xp-titlebar" lang={getLanguage()}>
        {menu}
        {back && (
          <button className="tk-btn quiet xp-back" onClick={back}>
            <BackGlyph />
            {t('extpage.extensions')}
          </button>
        )}
        <h1 className="xp-title">{title}</h1>
        <div className="xp-tools">{tools}</div>
        {tabs}
      </header>
      <main className="xp-main" lang={getLanguage()}>
        {view === undefined ? (
          children
        ) : (
          <div id="xp-panel" className="xp-panel" role="tabpanel" aria-labelledby={`xp-tab-${view}`}>
            {children}
          </div>
        )}
      </main>
    </div>
  )
}

function Section({ title, note, children }: { title: string; note?: string | undefined; children: ReactNode }) {
  return (
    <section className="xp-sec">
      <h2>{title}</h2>
      <div className="xp-block">{children}</div>
      {note && <p className="xp-note">{note}</p>}
    </section>
  )
}

function Line({ label, hint, children }: { label: ReactNode; hint?: ReactNode | undefined; children?: ReactNode }) {
  return (
    <div className="xp-line">
      <div className="xp-line-text">
        <span>{label}</span>
        {hint ? <div className="xp-hint">{hint}</div> : null}
      </div>
      {children ? <div className="xp-line-act">{children}</div> : null}
    </div>
  )
}

function ClearFoot({ onClear }: { onClear: () => void }) {
  return (
    <div className="xp-errs-foot">
      <button className="tk-btn quiet" onClick={onClear}>
        {t('extpage.effacer')}
      </button>
    </div>
  )
}

/** "Erreurs et journal", folded until the person opens it: the count of lines in the summary, "Effacer" beside it. */
function JournalBox({ entries, names, onClear, className }: { entries: readonly JournalEntry[]; names?: ReadonlyMap<string, string>; onClear: () => void; className?: string }) {
  return (
    <details className={`xp-errs ${className ?? ''}`}>
      <summary>
        <Chip>{t('extpage.erreurs-et-journal')}</Chip>
        <span>{tp('extpage.count-lignes', journalRuns(entries).length)}</span>
      </summary>
      <JournalPanel entries={entries} {...(names ? { names } : {})} />
      <ClearFoot onClear={onClear} />
    </details>
  )
}

interface CardProps {
  row: ExtensionRow
  dev: boolean
  busy: boolean
  own: readonly JournalEntry[]
  act: (request: ExtensionsRequest) => Promise<ExtensionsReply>
  onDetails: () => void
  onClearJournal: () => void
  /** The settings of the profiles: who drives the proxy of the profile of this card. */
  profiles: ProfileOverrides
}

/** One card of the grid: who it is, then "Détails", "Supprimer", "Erreurs" and the switch. The id, the service worker, "Erreurs" and the
 *  reload are the developer's (behind "Mode développeur"). */
export function ExtensionCard({ row, dev, busy, own, act, onDetails, onClearJournal, profiles }: CardProps) {
  const { info, detail } = row
  const nameId = useId()
  const errorsId = useId()
  // The journal of a card is folded until the person asks for it: an error count is not an alarm.
  const [shown, setShown] = useState(false)
  const facts = detail?.facts ?? null
  const removal = removalOf(info)
  const description = detail?.failure ? <span className="xp-failed">{t('extpage.non-chargee-text', { text: detail.failure })}</span> : facts?.description
  // Said on the card itself, not only under "Détails": the person must not take a content blocker whose rules are skipped for one at work.
  const requestBlocking = requestBlockingLine(facts)
  const pilot = proxyPilotSwitch(facts, profiles, info.profileId, info.id)
  const proxyControl = proxyControlLine(facts, pilot.on)
  // The old format is said on the card for the same reason, and outside developer mode too: it is a warning about what the extension does, not a tool.
  const legacy = legacyManifestLine(facts)
  // Outside developer mode too once there is an error: the card counts it, so the person must be able to read it.
  const hasJournal = own.length > 0 && (dev || own.some((entry) => entry.level === 'error'))
  return (
    <article className={`xp-card ${info.enabled ? '' : 'off'}`} aria-labelledby={nameId}>
      <div className="xp-top">
        <Picture row={row} />
        <div className="xp-who">
          <NameLine row={row} nameId={nameId} />
          {description ? <p className="xp-desc">{description}</p> : null}
          {legacy !== null && <p className="xp-note">{legacy}</p>}
          {requestBlocking !== null && <p className="xp-note">{requestBlocking}</p>}
          {proxyControl !== null && (
            <>
              <p className="xp-note">{proxyControl}</p>
              {pilot.heldBy !== null ? (
                <p className="xp-note">{t('extpage.proxy-deja-pilote-par-name', { name: pilot.heldBy })}</p>
              ) : (
                <>
                  {/* The warning first: nothing is switched on that the person has not read next to the button. */}
                  <p className="xp-note">{t('extpage.tout-le-trafic-de-ce-profil-passera')}</p>
                  <button className="tk-btn" aria-describedby={nameId} disabled={busy} onClick={() => void act({ op: 'set-proxy-control', profileId: info.profileId, extensionId: info.id, allowed: true })}>
                    {t('permissions.autoriser')}
                  </button>
                </>
              )}
            </>
          )}
          {dev && (
            <div className="xp-facts">
              <span>
                <b>{t('extpage.id')}</b> {info.id}
              </span>
              {facts?.hasWorker && (
                <span>
                  <b>{t('extpage.service-worker')}</b> {detail?.workerRunning ? t('extpage.actif') : t('extpage.arrete')}
                  {detail && !detail.workerRunning && row.state === 'enabled' && (
                    <button className="tk-btn" aria-describedby={nameId} disabled={busy} onClick={() => void act({ op: 'start-worker', profileId: info.profileId, extensionId: info.id })}>
                      {t('extpage.demarrer')}
                    </button>
                  )}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="xp-acts">
        <button className="tk-btn" aria-describedby={nameId} onClick={onDetails}>
          {t('extpage.details')}
        </button>
        <button className="tk-btn quiet danger xp-remove" aria-describedby={nameId} disabled={busy} title={removal.title} onClick={() => void act(removal.request)}>
          {t('extpage.supprimer')}
        </button>
        {hasJournal && (
          <button className="tk-btn" aria-describedby={nameId} aria-expanded={shown} aria-controls={errorsId} onClick={() => setShown(!shown)}>
            {shown ? t('extpage.masquer-les-erreurs') : t('extpage.afficher-les-erreurs')}
          </button>
        )}
        <span className="xp-end">
          {dev && (
            <button className="tk-btn quiet xp-icon" aria-label={t('extpage.recharger')} aria-describedby={nameId} aria-description={t('extpage.decharge-l-extension-et-la-recharge-depuis-son-dossier')} disabled={busy || row.state === 'disabled'} title={t('extpage.recharger')} onClick={() => void act({ op: 'reload', profileId: info.profileId, extensionId: info.id })}>
              <ReloadGlyph />
            </button>
          )}
          <input
            type="checkbox"
            role="switch"
            aria-label={t('extpage.activer-name', { name: info.name })}
            checked={info.enabled}
            disabled={busy}
            onChange={(e) => void act({ op: 'set-enabled', profileId: info.profileId, extensionId: info.id, enabled: e.target.checked })}
          />
        </span>
      </div>
      {hasJournal && shown && (
        <div id={errorsId} className="xp-errs">
          <JournalPanel entries={own} />
          <ClearFoot onClear={onClearJournal} />
        </div>
      )}
    </article>
  )
}

interface DetailProps {
  row: ExtensionRow
  /** The copies of the extension in every profile, each with its switch. */
  copies: readonly ExtensionInfo[]
  settings: Settings
  dev: boolean
  busy: boolean
  act: (request: ExtensionsRequest) => Promise<ExtensionsReply>
  onCopy: (extensionId: string) => void
  onGone: () => void
}

/** The rows of the page "Détails", in a fixed order; what Lucium does not do (private windows, file:// pages) is said, not offered. */
export function DetailRows({ row, copies, settings, dev, busy, act, onCopy, onGone }: DetailProps) {
  const { info, detail } = row
  const nameId = useId()
  const facts = detail?.facts ?? null
  const removal = removalOf(info)
  const unpacked = info.source === 'unpacked'
  const unavailable = <span className="muted">{t('extpage.non-disponible')}</span>
  // A Manifest V2 folder is loaded, with a word of warning: under its description, where the person reads what the extension is.
  const legacy = legacyManifestLine(facts)
  // The switch of the capture of the sound of a tab (shared/tab-capture.ts): there for an extension that asks for it, off until the person allows it in this profile.
  const capture = captureSwitch(facts, settings.profiles, info.profileId, info.id)
  const captureOff = captureOffLine(settings.extensionTabCapture)
  const pilot = proxyPilotSwitch(facts, settings.profiles, info.profileId, info.id)
  // The switch of the user scripts (shared/extension-user-scripts.ts): code in the pages, off until the person allows it in this profile.
  const scripts = userScriptsSwitch(facts, settings.profiles, info.profileId, info.id)
  return (
    <section className="xp-sec">
      <div className="xp-block">
        <div className="xp-line xp-head">
          <Picture row={row} />
          <NameLine row={row} nameId={nameId} />
          <input
            type="checkbox"
            role="switch"
            aria-label={t('extpage.activer-name', { name: info.name })}
            checked={info.enabled}
            disabled={busy}
            onChange={(e) => void act({ op: 'set-enabled', profileId: info.profileId, extensionId: info.id, enabled: e.target.checked })}
          />
        </div>
        <Line
          label={t('extpage.description')}
          hint={
            <>
              {detail?.failure ? <span className="xp-failed">{t('extpage.non-chargee-text', { text: detail.failure })}</span> : facts === null ? t('extpage.le-manifeste-ne-peut-pas-etre-lu') : facts.description || '—'}
              {legacy !== null && <p className="xp-note">{legacy}</p>}
            </>
          }
        />
        <Line label={t('extpage.version')} hint={info.version} />
        {info.update && (
          <Line label={t('extension-settings.version-version-en-attente-elle-demande-de', { version: info.update.version })}>
            <button className="tk-btn" onClick={() => api().extensionUpdates({ profileId: info.profileId, extensionId: info.id })}>
              {t('extpage.examiner-la-mise-a-jour')}
            </button>
          </Line>
        )}
        <Line label={t('extpage.id')} hint={<code className="xp-code">{info.id}</code>}>
          <button className="tk-btn" onClick={() => onCopy(info.id)}>
            {t('extpage.copier')}
          </button>
        </Line>
        {dev && (
          <>
            <Line label={t('extpage.inspecter-les-vues')} hint={inspectDisabledReason()}>
              <button className="tk-btn" aria-disabled="true" title={inspectDisabledReason()}>
                {t('extpage.inspecter')}
              </button>
            </Line>
            {facts?.hasWorker && (
              <Line label={t('extpage.service-worker')}>
                <span className="muted">{detail?.workerRunning ? t('extpage.actif') : t('extpage.arrete-il-demarre-quand-l-extension-en-a-besoin')}</span>
                {detail && !detail.workerRunning && row.state === 'enabled' && (
                  <button className="tk-btn" disabled={busy} onClick={() => void act({ op: 'start-worker', profileId: info.profileId, extensionId: info.id })}>
                    {t('extpage.demarrer')}
                  </button>
                )}
              </Line>
            )}
            <Line label={t('extpage.recharger')} hint={t('extpage.decharge-l-extension-et-la-recharge-depuis-son-dossier')}>
              <button className="tk-btn" disabled={busy || row.state === 'disabled'} onClick={() => void act({ op: 'reload', profileId: info.profileId, extensionId: info.id })}>
                {t('extpage.recharger')}
              </button>
            </Line>
            {unpacked && (
              <Line label={t('extpage.empaqueter')} hint={t('extpage.fait-un-fichier-crx-et-une-cle-privee-gardee-a-cote')}>
                <button className="tk-btn" disabled={busy} onClick={() => void act({ op: 'pack', extensionId: info.id })}>
                  {t('extpage.empaqueter-points')}
                </button>
              </Line>
            )}
          </>
        )}
        {facts !== null && (
          <>
            <Line
              label={t('extpage.autorisations')}
              hint={
                <>
                  {facts.permissions.length === 0 ? (
                    t('extpage.aucune-autorisation-particuliere')
                  ) : (
                    <ul className="xp-list">
                      {facts.permissions.map((permission) => (
                        <li key={permission.id}>
                          {permission.label} <code className="xp-code">{permission.id}</code> {permission.level !== 'normal' && <Chip tone={permission.level === 'broad' ? 'danger' : 'warn'}>{permission.level === 'broad' ? t('extpage.etendue') : t('extpage.sensible')}</Chip>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {dataAccessLine(facts.dataApis, settings.extensionDataApis) !== null && <p>{dataAccessLine(facts.dataApis, settings.extensionDataApis)}</p>}
                  {facts.optionalCount > 0 && <p>{tp('extpage.count-autorisations-facultatives-accordees-a-la-demande', facts.optionalCount)}</p>}
                  {requestBlockingLine(facts) !== null && <p className="xp-note">{requestBlockingLine(facts)}</p>}
                </>
              }
            />
            {detail?.granted && (
              <Line
                label={t('extpage.autorisations-accordees-a-sa-demande')}
                hint={
                  <ul className="xp-list">
                    {detail.granted.permissions.map((permission) => (
                      <li key={`p:${permission.id}`}>
                        {permission.label} <code className="xp-code">{permission.id}</code> {permission.level !== 'normal' && <Chip tone={permission.level === 'broad' ? 'danger' : 'warn'}>{permission.level === 'broad' ? t('extpage.etendue') : t('extpage.sensible')}</Chip>}{' '}
                        <button className="tk-btn" disabled={busy} aria-label={t('extpage.retirer-l-autorisation-name', { name: permission.id })} onClick={() => void act({ op: 'revoke-granted', profileId: info.profileId, extensionId: info.id, name: permission.id })}>
                          {t('settings.retirer')}
                        </button>
                      </li>
                    ))}
                    {detail.granted.origins.map((origin) => (
                      <li key={`o:${origin}`}>
                        <code className="xp-code">{origin}</code>{' '}
                        <button className="tk-btn" disabled={busy} aria-label={t('extpage.retirer-l-autorisation-name', { name: origin })} onClick={() => void act({ op: 'revoke-granted', profileId: info.profileId, extensionId: info.id, name: origin })}>
                          {t('settings.retirer')}
                        </button>
                      </li>
                    ))}
                  </ul>
                }
              />
            )}
            <Line
              label={t('extpage.acces-au-site')}
              hint={
                <>
                  <span className={facts.sites.scope === 'all' ? 'xp-broad' : undefined}>{facts.sites.line}</span>
                  {facts.sites.patterns.length > 0 && <p className="xp-code">{facts.sites.patterns.join(' · ') + (facts.sites.count > facts.sites.patterns.length ? ` +${facts.sites.count - facts.sites.patterns.length}` : '')}</p>}
                  {facts.warning && <p>{facts.warning}</p>}
                </>
              }
            />
          </>
        )}
        {copies.map((copyOf) => (
          <Line key={copyOf.profileId} label={t('extpage.dans-le-profil-profile', { profile: profileLabel(settings, copyOf.profileId) })}>
            <input
              type="checkbox"
              role="switch"
              aria-label={t('extpage.activer-name-dans-le-profil-profile', { name: copyOf.name, profile: profileLabel(settings, copyOf.profileId) })}
              checked={copyOf.enabled}
              disabled={busy}
              onChange={(e) => void act({ op: 'set-enabled', profileId: copyOf.profileId, extensionId: copyOf.id, enabled: e.target.checked })}
            />
          </Line>
        ))}
        {capture.shown && (
          <Line
            label={t('extpage.peut-capter-le-son-d-un-onglet')}
            hint={
              <>
                {t('extpage.apres-un-clic-sur-son-icone-l-extension-peut-capter-le-son-de-l-onglet')}
                {captureOff !== null && <p className="xp-note">{captureOff}</p>}
              </>
            }
          >
            <input
              type="checkbox"
              role="switch"
              aria-label={t('extpage.autoriser-name-a-capter-le-son-d-un-onglet-dans-le-profil-profile', { name: info.name, profile: profileLabel(settings, info.profileId) })}
              checked={capture.on}
              onChange={(e) => void act({ op: 'set-tab-capture', profileId: info.profileId, extensionId: info.id, allowed: e.target.checked })}
            />
          </Line>
        )}
        {pilot.shown && (
          <Line
            label={t('extpage.laisser-piloter-le-proxy')}
            hint={
              <>
                {t('extpage.tout-le-trafic-de-ce-profil-passera')}
                {pilot.server !== null && <p className="xp-note">{t('extpage.proxy-en-cours-server', { server: pilot.server })}</p>}
                {pilot.heldBy !== null && <p className="xp-note">{t('extpage.proxy-deja-pilote-par-name', { name: pilot.heldBy })}</p>}
              </>
            }
          >
            <input
              type="checkbox"
              role="switch"
              aria-label={t('extpage.laisser-name-piloter-le-proxy-du-profil-profile', { name: info.name, profile: profileLabel(settings, info.profileId) })}
              checked={pilot.on}
              disabled={busy || pilot.heldBy !== null}
              onChange={(e) => void act({ op: 'set-proxy-control', profileId: info.profileId, extensionId: info.id, allowed: e.target.checked })}
            />
          </Line>
        )}
        {scripts.shown && (
          <Line label={t('extpage.autoriser-les-scripts-utilisateur')} hint={t('extpage.les-scripts-utilisateur-sont-du-code-dans-les-pages')}>
            <input
              type="checkbox"
              role="switch"
              aria-label={t('extpage.autoriser-name-a-executer-des-scripts-dans-le-profil-profile', { name: info.name, profile: profileLabel(settings, info.profileId) })}
              checked={scripts.on}
              disabled={busy}
              onChange={(e) => void act({ op: 'set-user-scripts', profileId: info.profileId, extensionId: info.id, allowed: e.target.checked })}
            />
          </Line>
        )}
        {facts?.newTabPage && (
          <Line label={t('extpage.page-des-nouveaux-onglets')} hint={t('extpage.un-nouvel-onglet-affiche-la-page-de-cette-extension')}>
            <input
              type="checkbox"
              role="switch"
              aria-label={t('extpage.laisser-name-remplacer-le-nouvel-onglet-dans-le-profil-profile', { name: info.name, profile: profileLabel(settings, info.profileId) })}
              checked={settings.profiles[info.profileId]?.newTabExtension === info.id}
              onChange={(e) => void act({ op: 'set-new-tab', profileId: info.profileId, extensionId: info.id, allowed: e.target.checked })}
            />
          </Line>
        )}
        {facts?.optionsPage !== undefined && (
          <button className="xp-line xp-row" disabled={busy || !info.enabled} onClick={() => void act({ op: 'open-options', profileId: info.profileId, extensionId: info.id })}>
            {t('extpage.options-de-l-extension')}
            <ForwardGlyph />
          </button>
        )}
        {/* The switches of private windows and file:// pages: Lucium never runs an extension in a private window, nor gives it file:// pages. Said, not offered. */}
        <Line label={t('extpage.autoriser-en-navigation-privee')} hint={t('browser.les-extensions-ne-fonctionnent-pas-dans-une')}>
          {unavailable}
        </Line>
        <Line label={t('extpage.autoriser-l-acces-aux-url-de-fichier')} hint={t('extpage.lucium-ne-donne-pas-aux-extensions-l-acces-aux-fichiers')}>
          {unavailable}
        </Line>
        <Line
          label={t('extpage.source')}
          hint={
            unpacked ? (
              <>
                {t('extpage.extension-non-empaquetee')}
                {detail && <p className="xp-code">{t('extpage.chargee-depuis-path', { path: detail.path })}</p>}
              </>
            ) : (
              t('extension-settings.chrome-web-store')
            )
          }
        />
        <button className="xp-line xp-row danger" disabled={busy} title={removal.title} onClick={() => void act(removal.request).then((reply) => reply.ok && reply.message && onGone())}>
          {t('extpage.supprimer-l-extension')}
          <ForwardGlyph />
        </button>
      </div>
    </section>
  )
}

export function ExtensionsPage() {
  const snapshot = useSnapshot()
  const [target, setTarget] = useState(() => parseExtensionsLocation(location.pathname, location.search))
  const [details, setDetails] = useState<ExtensionDetail[]>([])
  const [journal, setJournal] = useState<JournalEntry[]>([])
  const [chosen, setChosen] = useState<string | undefined>()
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const [dev, setDev] = useState(() => readDeveloperMode())
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const lastId = useRef(0)
  // The store drawn over the page: null while not asked or not answered yet, false when the main process cannot draw it.
  const [drawn, setDrawn] = useState<boolean | null>(null)
  const storeRoom = useRef<HTMLDivElement>(null)
  const [, setResized] = useState(0)
  const [added, setAdded] = useState(false)
  const storeBefore = useRef<Set<string> | null>(null)

  useEffect(() => {
    const resized = () => setResized((n) => n + 1)
    window.addEventListener('resize', resized)
    return () => window.removeEventListener('resize', resized)
  }, [])

  // Without dependencies on purpose: the room moves with anything the page draws, and the same answer sets nothing again.
  // At every render: where the room of the store is now, or that there is none (another tab of the page, another view, offline, switched off).
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the state set here does not change on the next run, so it does not loop
  useEffect(() => {
    const room = storeRoom.current
    if (!room) {
      void pageApi().storeView(null).catch((error: unknown) => console.warn('[extensions] the store could not be taken away:', error))
      if (target.view !== 'store') setDrawn(null)
      return
    }
    pageApi()
      .storeView(placeOf(room))
      .then(setDrawn, (error: unknown) => {
        console.warn('[extensions] the store could not be drawn in the page:', error)
        setDrawn(false)
      })
  })

  // « Extension ajoutée »: something from the store that was not there when the tab « Boutique » was opened.
  useEffect(() => {
    if (target.view !== 'store' || !snapshot) {
      storeBefore.current = null
      setAdded(false)
    } else if (storeBefore.current === null) storeBefore.current = new Set(snapshot.extensions.map((info) => `${info.profileId}:${info.id}`))
    else if (addedFromStore(storeBefore.current, snapshot.extensions).length > 0) setAdded(true)
  }, [target.view, snapshot])

  const readNetwork = useCallback(() => setOnline(navigator.onLine !== false), [])
  useEffect(() => watchNetwork(window, readNetwork), [readNetwork])

  useEffect(() => {
    const onPlace = () => setTarget(parseExtensionsLocation(location.pathname, location.search))
    window.addEventListener('popstate', onPlace)
    return () => window.removeEventListener('popstate', onPlace)
  }, [])

  // The name of the tab, in the language of the interface (the main process hears it as the title of the page).
  const language = snapshot?.state.settings.language
  const translated = snapshot?.state.settings.interfaceTranslated
  useEffect(() => {
    document.title = t('extpage.extensions')
  }, [language, translated])

  // `again`: the same request already failed the time before and was logged then (the journal is asked for every second and a half).
  const send = useCallback(async (request: ExtensionsRequest, again = false): Promise<ExtensionsReply> => {
    try {
      return await api().extensionsPage(request)
    } catch (error) {
      // The channel itself failed (the window is closing, the application is locked): the person is told, never left with a button that did nothing.
      // The sentence the main process wrote, without the name of the channel it came through; the whole error is kept for the log.
      if (!again) console.warn(`[extensions] the request ${request.op} failed:`, error)
      return { ok: false, message: t('extpage.l-action-a-echoue-message', { message: (ipcErrorText(error) || t('errors.erreur-inattendue')).slice(0, 200) }) }
    }
  }, [])

  const refreshDetails = useCallback(async () => {
    const reply = await send({ op: 'details' })
    if (reply.ok && reply.details) setDetails(reply.details)
    else if (reply.message) setNotice({ text: reply.message, failed: true })
  }, [send])

  // What the list says is in the snapshot; what the manifests say, in the details: read again when an extension comes, goes, is switched, or is granted or loses a permission.
  // The key of a list that has come is never the one of a list still awaited: with no extension at all the details are asked for once all the same.
  const listKey = snapshot ? `listed|${snapshot.extensions.map((e) => `${e.profileId}:${e.id}:${e.version}:${e.enabled}:${e.grantedCount ?? 0}`).join('|')}` : ''
  useEffect(() => {
    if (snapshot) void refreshDetails()
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey, refreshDetails])

  // The journal is read while the window is seen, from the last line it holds.
  useEffect(() => {
    let live = true
    // A journal that cannot be read is logged when it stops answering, not at every turn of the clock; and again if it fails after it came back.
    let failing = false
    const poll = async () => {
      if (document.hidden) return
      const reply = await send({ op: 'journal', since: lastId.current }, failing)
      failing = !reply.ok
      if (!live || !reply.ok || !reply.journal) return
      if (reply.lastId !== undefined) lastId.current = reply.lastId
      if (reply.journal.length > 0) setJournal((current) => [...current, ...reply.journal!].slice(-JOURNAL_MAX))
    }
    void poll()
    const timer = setInterval(() => void poll(), POLL_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [send])

  const act = async (request: ExtensionsRequest): Promise<ExtensionsReply> => {
    setBusy(true)
    const reply = await send(request)
    setBusy(false)
    setNotice(reply.message ? { text: reply.message, failed: !reply.ok, ...(reply.undo ? { undo: true } : {}) } : null)
    void refreshDetails()
    return reply
  }

  const clearJournal = async (filter: { extensionId?: string; profileId?: string }) => {
    const reply = await send({ op: 'clear-journal', ...filter })
    if (!reply.ok) return setNotice({ text: reply.message ?? t('extpage.l-action-a-echoue-message', { message: '' }), failed: true })
    setJournal((current) => current.filter((e) => (filter.extensionId !== undefined && e.extensionId !== filter.extensionId) || (filter.profileId !== undefined && e.profileId !== filter.profileId)))
  }

  // "Effacer" at the foot of the list forgets the lines shown there and no other: not the journal of the extensions of the cards, nor that of another profile.
  const clearShown = async (shown: readonly JournalEntry[]) => {
    const ids = shown.map((entry) => entry.id)
    if (ids.length === 0) return
    const reply = await send({ op: 'clear-journal', ids })
    if (!reply.ok) return setNotice({ text: reply.message ?? t('extpage.l-action-a-echoue-message', { message: '' }), failed: true })
    setJournal((current) => keptAfterClear(current, ids))
  }

  // The main process writes the clipboard: `navigator.clipboard` refuses a window that does not have the keyboard focus.
  const copy = async (extensionId: string) => {
    const reply = await send({ op: 'copy-id', extensionId })
    setNotice(reply.message ? { text: reply.message, failed: !reply.ok } : null)
  }

  const toggleDev = (on: boolean) => {
    setDev(on)
    writeDeveloperMode(on)
  }

  const installed = snapshot?.extensions
  const names = useMemo(() => new Map((installed ?? []).map((e) => [e.id, e.name])), [installed])
  const infos = installed ?? []
  if (!snapshot) return null
  const { settings } = snapshot.state
  const addressed = target.view === 'detail' ? copyToShow(infos, target.extensionId, target.profileId) : undefined
  const profile = profileToShow(infos, chosen, addressed?.profileId)
  const platform = platformOf(snapshot.platform ?? 'darwin')
  // The same rule as the menu Extensions, on the extensions that are on in the profile shown: a shortcut that is already taken has no key there.
  const takenShortcuts = takenExtensionShortcuts(
    infos.filter((e) => e.profileId === (addressed?.profileId ?? profile) && e.enabled).flatMap((e) => (e.commands ?? []).map((command) => ({ extensionId: e.id, name: command.name, accelerator: command.accelerator }))),
    settings.keyBindings,
    platform
  )
  // Off macOS the words of the keys ("Maj", "Shift") follow the language of the moment, not the one the extension was loaded in.
  const keysOf = (command: { accelerator: string | null; label: string }): string =>
    platform === 'darwin' || !command.accelerator ? command.label : formatAcceleratorFor(command.accelerator, platform)
  const goBack = () => navigate({ view: 'list' })
  const noise = noiseOf(settings.profiles)
  const tell = async (request: ExtensionsRequest) => {
    const reply = await send(request)
    setNotice(reply.message ? { text: reply.message, failed: !reply.ok } : null)
  }
  const journalActions = {
    noise,
    setNoise: (entryId: number, known: boolean) => void tell({ op: 'set-noise', entryId, known }),
    copy: (entryId: number) => void tell({ op: 'copy-entry', entryId })
  }
  const devSwitch = <DeveloperSwitch on={dev} onChange={toggleDev} />
  const menu = <MainMenu view={target.view} webStore={settings.webStoreInstall} />

  const noticeBar = notice && (
    <div className={`xp-notice ${notice.failed ? 'failed' : ''}`} role={notice.failed ? 'alert' : 'status'}>
      <span>{notice.text}</span>
      {notice.undo && (
        <button className="tk-btn" onClick={() => void act({ op: 'undo-remove' })}>
          {t('extpage.annuler')}
        </button>
      )}
      <button className="tk-btn quiet" onClick={() => setNotice(null)}>
        {t('extpage.fermer')}
      </button>
    </div>
  )

  // ---- one extension: the page "Détails" ----
  if (target.view === 'detail') {
    const info = addressed
    if (!info) {
      return (
        <Frame title={t('extpage.extensions')} menu={menu} back={goBack}>
          {noticeBar}
          <p className="xp-empty-line">{t('extpage.cette-extension-n-est-pas-installee')}</p>
        </Frame>
      )
    }
    const copies = infos.filter((e) => e.id === info.id)
    const detail = details.find((d) => d.profileId === info.profileId && d.id === info.id)
    const own = journalOf(journal, info)
    const row: ExtensionRow = { info, ...(detail ? { detail } : {}), state: extensionState(info, detail), ...journalCounts(own, noise) }
    return (
      <JournalActions.Provider value={journalActions}>
      <Frame title={info.name} menu={menu} back={goBack} tools={devSwitch}>
        {noticeBar}
        <DetailRows row={row} copies={copies} settings={settings} dev={dev} busy={busy} act={act} onCopy={(id) => void copy(id)} onGone={goBack} />

        <Section title={t('extpage.raccourcis-clavier')}>
          {(info.commands ?? []).length === 0 && <Line label={<span className="muted">{t('extpage.aucun-raccourci')}</span>} />}
          {(info.commands ?? []).map((command) => (
            <Line key={command.name} label={command.description || command.name} hint={takenShortcuts.has(`${info.id}:${command.name}`) ? t('extpage.raccourci-deja-pris') : command.description ? command.name : undefined}>
              {command.label ? <kbd className="tk-kbd">{keysOf(command)}</kbd> : <span className="muted">{t('extpage.non-attribue')}</span>}
            </Line>
          ))}
        </Section>

        <Section title={t('extpage.erreurs')} note={t('extpage.le-journal-se-remplit-tant-que-cette-fenetre-est-ouverte')}>
          {own.length === 0 ? (
            <Line label={<span className="muted">{t('extpage.rien-a-signaler')}</span>} />
          ) : (
            <JournalBox entries={own} onClear={() => void clearJournal({ extensionId: info.id, profileId: info.profileId })} className="flat" />
          )}
        </Section>
      </Frame>
      </JournalActions.Provider>
    )
  }

  // ---- every shortcut ----
  if (target.view === 'shortcuts') {
    const withCommands = sortRows(infos.filter((e) => (e.commands ?? []).length > 0 && e.profileId === profile).map((info) => ({ info })))
    return (
      <Frame title={t('extpage.raccourcis-clavier')} menu={menu} back={goBack}>
        {withCommands.length === 0 && <p className="xp-empty-line">{t('extpage.aucun-raccourci')}</p>}
        {withCommands.map(({ info }) => (
          <Section key={info.id} title={info.name}>
            {(info.commands ?? []).map((command) => (
              <Line key={command.name} label={command.description || command.name} hint={takenShortcuts.has(`${info.id}:${command.name}`) ? t('extpage.raccourci-deja-pris') : undefined}>
                {command.label ? <kbd className="tk-kbd">{keysOf(command)}</kbd> : <span className="muted">{t('extpage.non-attribue')}</span>}
              </Line>
            ))}
          </Section>
        ))}
      </Frame>
    )
  }

  // ---- the list, or the store: one frame for both, so that the focused tab stays where it is ----
  const view: ListView = target.view === 'store' ? 'store' : 'list'
  const profiles = listedProfiles(infos)
  const allRows: ExtensionRow[] = profile === undefined ? [] : sortRows(extensionRows(infos, details, journal, profile, noise))
  const rows = filterRows(allRows, query)
  const tabs = <ViewTabs view={view} installed={allRows.length} storeAllowed={settings.webStoreInstall} onShow={(next) => navigate({ view: next })} />
  const general = profile === undefined ? [] : unlistedJournal(journal, allRows.map((row) => row.info), profile)
  const folders = allRows.filter((row) => row.info.source === 'unpacked')
  const tools = (
    <>
      <div className="tk-search xp-search">
        <SearchGlyph />
        <input
          id="xp-search"
          className="tk-field"
          type="search"
          placeholder={t('extpage.rechercher-dans-les-extensions')}
          aria-label={t('extpage.rechercher-dans-les-extensions')}
          aria-keyshortcuts="Meta+F"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && query !== '') {
              e.preventDefault()
              setQuery('')
            }
          }}
        />
      </div>
      {devSwitch}
    </>
  )
  if (view === 'store') {
    return (
      <JournalActions.Provider value={journalActions}>
        <Frame title={t('extpage.extensions')} menu={menu} tabs={tabs} view={view}>
          {noticeBar}
          {added && (
            <div className="xp-notice" role="status">
              <span>{t('extpage.extension-ajoutee')}</span>
              <button className="tk-btn" onClick={() => navigate({ view: 'list' })}>
                {t('extpage.voir-dans-installees')}
              </button>
            </div>
          )}
          <StorePanel allowed={settings.webStoreInstall} online={online} onRetry={readNetwork} drawn={drawn} room={storeRoom} />
        </Frame>
      </JournalActions.Provider>
    )
  }
  return (
    <JournalActions.Provider value={journalActions}>
    <Frame title={t('extpage.extensions')} menu={menu} tools={tools} tabs={tabs} view={view}>
      {dev && (
        <div className="xp-devbar">
          <span className="xp-label">{t('extpage.developpeur')}</span>
          <button className="tk-btn" disabled={busy} onClick={() => void act({ op: 'load-unpacked' })}>
            {t('extpage.charger-l-extension-non-empaquetee')}
          </button>
          {/* Packing usually asks for a folder; here the folders are the ones already loaded, so the button lists them. */}
          <details className="xp-pack">
            <summary className="tk-btn">{t('extpage.empaqueter-l-extension-points')}</summary>
            <div className="xp-pop">
              {folders.length === 0 && <p className="xp-note">{t('extpage.seule-une-extension-chargee-depuis-un-dossier-peut-etre-empaquetee')}</p>}
              {folders.map(({ info }) => (
                <button
                  key={info.id}
                  className="xp-item"
                  disabled={busy}
                  onClick={(e) => {
                    e.currentTarget.closest('details')?.removeAttribute('open')
                    void act({ op: 'pack', extensionId: info.id })
                  }}
                >
                  {info.name}
                </button>
              ))}
            </div>
          </details>
          <button className="tk-btn" disabled={!settings.webStoreInstall} title={t('extpage.recherche-les-mises-a-jour-du-chrome-web-store')} onClick={() => api().extensionUpdates()}>
            {t('extpage.mettre-a-jour')}
          </button>
        </div>
      )}
      {noticeBar}
      {profiles.length > 1 && profile !== undefined && (
        <div className="xp-bar">
          <Select
            label={t('extpage.profil')}
            value={profile}
            onChange={setChosen}
            options={profiles.map((id) => ({ value: id, label: `${profileLabel(settings, id)} · ${tp('extpage.count-extensions', infos.filter((e) => e.profileId === id).length)}` }))}
          />
          <p className="xp-note">{t('extpage.les-extensions-sont-propres-a-chaque-profil', { profile: profileLabel(settings, profile) })}</p>
        </div>
      )}

      {rows.length === 0 && (
        <div className="tk-empty" role="status">
          <b>{infos.length === 0 ? t('extension-settings.aucune-extension-installee') : t('extpage.aucune-extension-ne-correspond')}</b>
          {infos.length > 0 && <p>{t('extpage.cherchez-par-nom-ou-effacez-la-recherche-avec-echap')}</p>}
          {/* Nothing installed yet: the way to get one, from here. */}
          {infos.length === 0 && settings.webStoreInstall && (
            <button className="tk-btn" onClick={() => api().openWebStore()}>
              {t('extpage.ouvrir-la-boutique-dans-un-onglet')}
            </button>
          )}
        </div>
      )}
      <div className="xp-grid">
        {rows.map((row) => (
          <ExtensionCard
            key={`${row.info.profileId}:${row.info.id}`}
            row={row}
            dev={dev}
            busy={busy}
            own={journalOf(journal, row.info)}
            act={act}
            onDetails={() => navigate({ view: 'detail', extensionId: row.info.id, profileId: row.info.profileId })}
            onClearJournal={() => void clearJournal({ extensionId: row.info.id, profileId: row.info.profileId })}
            profiles={settings.profiles}
          />
        ))}
      </div>

      {general.length > 0 && <JournalBox entries={general} names={names} onClear={() => void clearShown(general)} />}
    </Frame>
    </JournalActions.Provider>
  )
}
