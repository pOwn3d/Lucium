// Settings › Téléchargements et fichiers › Synchronisation (docs/synchronisation.md §13.1): the switch, whether this Mac is listening for its iPhone, what is synchronised,
// the devices, and the sheet that adds an iPhone (a QR, the address and a code to type, then the question « Autoriser / Refuser » when the iPhone asks).
//
// The synchronisation lives in the main process (src/main/sync/): this page holds no key and no secret of its own. It asks (`api().sync`), it draws the state it is
// given, and it asks again once a second while it is on screen (the countdowns). The Mac listens for as long as the switch is on, Lucium is unlocked and an iPhone is
// paired (§6.1): nothing here opens or closes it, and leaving the page only closes the sheet of a pairing. The state is asked for only while the page is drawn.

import type { ReactElement } from 'react'
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getLanguage, t, tp } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { formatComparisonCode } from '@shared/pairing-code-format'
import { encodeQr, qrPath } from '@shared/qr'
import { ANCHOR_PANE } from '@shared/settings-catalog'
import { syncSummary } from '@shared/settings-subpages'
import { NEEDS_STRUCTURE, SYNC_CATEGORIES, type FolderConflict, type FolderView, type SyncCategory, type SyncRequest, type SyncStatus } from '@shared/sync-ipc'
import { api } from './api'
import { SearchingContext } from './settings-context'
import { MacFolderSettings } from './MacFolderSettings'
import { Banner, Dialog } from './ui/surfaces'
import { Button } from './ui/controls'
import { Check, Group, Place, Row, Subpage, SubpageEntry } from './settings-parts'
import './sync-settings.css'

const POLL_MS = 1000
const MARGIN = 4

/** `8:40`: what is left of a window, a code or a question. */
export function countdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const when = (ms: number): string => new Date(ms).toLocaleString(getLanguage(), { dateStyle: 'medium', timeStyle: 'short' })

/** Getters: the texts are looked up when the page draws, in the language chosen then. */
// A category with no text here is not drawn.
const CATEGORY_TEXT: Partial<Record<SyncCategory, { label: () => string; hint: () => string; needs?: () => string }>> = {
  todayTabs: { label: () => t('sync.category-todaytabs'), hint: () => t('sync.category-todaytabs-hint'), needs: () => t('sync.category-todaytabs-needs') },
  structure: { label: () => t('sync.category-structure'), hint: () => t('sync.category-structure-hint') },
  settings: { label: () => t('sync.category-settings'), hint: () => t('sync.category-settings-hint') },
  archive: { label: () => t('sync.category-archive'), hint: () => t('sync.category-archive-hint'), needs: () => t('sync.category-archive-needs') }
}

/**
 * The lines of « Dernier échange » (§13.3, card 510): the Today tabs the last session took, the ones this Mac kept to itself because the shared set was full (§27.4), and the tab
 * the other device closed while it was the one shown (§27.5, [Q11]). Nothing when there is nothing to say, and nothing about the Today tabs while the category is unticked.
 */
function lastLines(status: SyncStatus): ReactElement[] {
  const last = status.lastExchange
  const lines: ReactElement[] = []
  if (status.categories.todayTabs && last !== null) {
    if (last.todayTabsReceived > 0) lines.push(<Row key="received" label={<span role="status">{tp('sync.last-received', last.todayTabsReceived)}</span>} />)
    if (last.todayTabsUnshared > 0) lines.push(<Row key="unshared" label={<span role="status">{t('sync.last-unshared', { count: last.todayTabsUnshared })}</span>} />)
  }
  if (status.closedShown !== null) lines.push(<Row key="closed" label={<span className="sync-notice" role="status">{t('sync.closed-shown')}</span>} />)
  return lines
}

/**
 * The state of the synchronisation and the way to change it. `ask` sends one request and keeps the state that comes back; a refusal keeps its sentence, which the page
 * shows. While `watch` is true the state is read again every second; leaving sends `leave`, which closes the window.
 */
function useSync(watch: boolean) {
  const [status, setStatus] = useState<SyncStatus | null>(null)
  const [folder, setFolder] = useState<FolderView | null>(null)
  const [message, setMessage] = useState('')
  // The refusal of a request of the folder is kept apart: the reading of the state every second must not wipe it before the person has read it.
  const [folderMessage, setFolderMessage] = useState('')
  const [conflicts, setConflicts] = useState<readonly FolderConflict[]>([])
  const live = useRef(true)
  // The request `message` speaks of, for « Réessayer ». A reading that failed is forgotten at the first one that is answered; the refusal of an action is not.
  const failed = useRef<SyncRequest | null>(null)

  const ask = useCallback(async (request: SyncRequest): Promise<string | null> => {
    try {
      const reply = await api().sync(request)
      if (!live.current) return null
      if (reply.status !== null) setStatus(reply.status)
      if (reply.folder !== undefined) setFolder(reply.folder)
      if (reply.ok && reply.conflicts !== undefined) setConflicts(reply.conflicts)
      // A line that is gone: the sheet closes, and the sentence on the page says why.
      else if (request.kind === 'folder-conflict-restore') setConflicts([])
      if (request.kind.startsWith('folder-')) setFolderMessage(reply.ok ? '' : reply.message)
      // The reading of every second must not wipe the refusal of an action before it has been read.
      else if (request.kind !== 'status' || !reply.ok || failed.current?.kind === 'status') {
        setMessage(reply.ok ? '' : reply.message)
        failed.current = reply.ok ? null : request
      }
      // The pairing code of the folder, for the requests that give it: handed to the one who asked, kept nowhere here.
      return reply.ok && reply.code !== undefined ? reply.code : null
    } catch (error) {
      // The main process did not answer (the window is closing, the channel refused): the sentence says so, and the log has the rest.
      console.warn('[sync] the request of the page failed:', error)
      if (!live.current) return null
      if (request.kind.startsWith('folder-')) setFolderMessage(t('sync.error.internal'))
      else {
        setMessage(t('sync.error.internal'))
        failed.current = request
      }
      return null
    }
  }, [])

  useEffect(() => {
    live.current = true
    void ask({ kind: 'status' })
    if (!watch) return () => void (live.current = false)
    const timer = setInterval(() => void ask({ kind: 'status' }), POLL_MS)
    return () => {
      live.current = false
      clearInterval(timer)
      // The page is left: the sheet of a pairing closes with it (the main process does the same when the Settings window itself closes).
      void api()
        .sync({ kind: 'leave' })
        .catch((error: unknown) => console.warn('[sync] leaving the page could not be told:', error))
    }
  }, [ask, watch])

  const retry = useCallback(() => void ask(failed.current ?? { kind: 'status' }), [ask])
  return { status, folder, message, folderMessage, conflicts, closeConflicts: () => setConflicts([]), ask, retry }
}

/** The QR as a drawing, from the encoder of the project: nothing is sent to a service. A white square whatever the theme: a reader needs a light margin. */
function QrDrawing({ text }: { text: string }) {
  const result = useMemo(() => encodeQr(text), [text])
  if ('error' in result) return <p className="sync-problem" role="alert">{result.error}</p>
  const side = result.size + MARGIN * 2
  return (
    <svg className="sync-qr" viewBox={`0 0 ${side} ${side}`} role="img" aria-label={t('sync.add-qr-label')} shapeRendering="crispEdges">
      <rect width={side} height={side} fill="#fff" />
      <path d={qrPath(result, MARGIN)} fill="#000" />
    </svg>
  )
}

/** The row of the page « Fichiers » that opens the subpage: its state, read once when the page is drawn (no polling, no window is opened for it). */
export function SyncEntry({ snapshot }: { snapshot: UiSnapshot }) {
  // Drawn at the top of the page only, so that the state is read once and not once per part of the page.
  return (
    <Place at="page">
      <SyncRows snapshot={snapshot} />
    </Place>
  )
}

/** The states of the folder the person has to act on. */
const FOLDER_ERRORS: ReadonlySet<FolderView['status']['state']> = new Set(['failed', 'identity-unreadable', 'clone', 'too-many-files'])

function SyncRows({ snapshot }: { snapshot: UiSnapshot }) {
  const { status, folder, message } = useSync(false)
  // Two ways to synchronise, each with its own state; both open the same subpage.
  // A state that could not be read, or a Mac that should listen for its iPhone and does not, is an error: an empty place said nothing.
  const failed = message !== '' ? t('settings.sync-erreur') : ''
  const iphone = status === null ? failed : status.enabled && status.devices.length > 0 && !status.listening ? t('settings.sync-erreur') : syncSummary({ enabled: status.enabled, devices: status.devices.length, listening: status.listening })
  const mac = folder === null ? failed : folder.enabled && FOLDER_ERRORS.has(folder.status.state) ? t('settings.sync-erreur') : t(folder.enabled ? 'settings.sync-activee' : 'sync.state-off')
  return (
    <Group title={t('settings.sub-sync-section')}>
      <SubpageEntry id="sync" snapshot={snapshot} label={t('settings.sync-iphone')} summary={iphone} />
      <SubpageEntry id="sync" snapshot={snapshot} label={t('settings.sync-folder')} summary={mac} />
    </Group>
  )
}

/** A request of the page that got no answer: what to do about it, in place of a red sentence alone. */
function SyncFailure({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { jump } = useContext(SearchingContext)
  return (
    <div role="alert">
      <Banner
        gravity="danger"
        actions={
          <>
            <Button onClick={onRetry}>{t('templates.reessayer')}</Button>
            <Button onClick={() => jump({ pane: ANCHOR_PANE.status, group: 'status' })}>{t('sync.voir-le-detail')}</Button>
          </>
        }
      >
        {message}
      </Banner>
    </div>
  )
}

function Panel() {
  const { status, folder, message, folderMessage, conflicts, closeConflicts, ask, retry } = useSync(true)
  // The box « Partager aussi les onglets d'Aujourd'hui » of the question (§27.8, [Q9]): unticked every time a question opens.
  const [shareToday, setShareToday] = useState(false)
  const questionOpen = status?.confirm != null
  useEffect(() => {
    if (!questionOpen) setShareToday(false)
  }, [questionOpen])
  if (status === null) return message ? <SyncFailure message={message} onRetry={retry} /> : null
  const on = status.enabled
  const { pairing } = status
  // One block says the failure: inside a sheet that still takes a code, on its own once the sheet is gone.
  const failedAlone = status.pairingFailure !== null && pairing === null
  const failure = <p className="sync-problem" role="alert">{t(status.pairingFailure === 'phone' ? 'sync.add-failed-phone' : 'sync.add-failed')}</p>
  const newCode = (
    <button type="button" className="button" onClick={() => void ask({ kind: 'pair-start' })}>
      {t('sync.add-new-code')}
    </button>
  )
  const copy = (kind: 'copy-address' | 'copy-code', label: string) => (
    <button type="button" className="link-button" aria-label={label} onClick={() => void ask({ kind })}>
      {t('sync.copy')}
    </button>
  )
  return (
    <>
      <Group title={t('sync.title')}>
        <Check label={t('sync.switch-label')} hint={t('sync.switch-hint')} checked={on} disabled={!status.available && !on} onChange={(enabled) => void ask({ kind: 'enable', on: enabled })} />
        {!status.available && <Row label={<span className="muted">{t('sync.unavailable')}</span>} />}
        {status.identityReplaced && <Row label={<span className="sync-notice" role="status">{t('sync.identity-replaced')}</span>} />}
        {message && message !== t('sync.error.internal') && <Row label={<span className="sync-problem" role="alert">{message}</span>} />}
      </Group>
      {message === t('sync.error.internal') && <SyncFailure message={message} onRetry={retry} />}
      {on && (
        <>
          <Group title={t('sync.listening-title')} footnote={t('sync.listening-hint')}>
            <Row label={<span className={status.listening ? 'sync-notice' : 'muted'} role="status">{t(status.listening ? 'sync.listening-on' : status.devices.length > 0 ? 'sync.listening-failed' : 'sync.listening-off')}</span>} />
            {status.firewall === 'windows-prompt' && <Row label={<span className="muted">{t('sync.firewall-windows')}</span>} />}
          </Group>
          <Group title={t('sync.categories-title')} footnote={t('sync.categories-never')}>
            {SYNC_CATEGORIES.flatMap((category) => {
              const text = CATEGORY_TEXT[category]
              if (text === undefined) return []
              // Without « Espaces et dossiers » the row (the archive, the Today tabs) is greyed and says why: unticking the structure unticks it (the service does it), so what the page shows is what goes.
              const blocked = NEEDS_STRUCTURE.includes(category) && !status.categories.structure
              return [<Check key={category} label={text.label()} hint={blocked && text.needs !== undefined ? text.needs() : text.hint()} checked={status.categories[category] && !blocked} disabled={blocked} onChange={(checked) => void ask({ kind: 'category', category, on: checked })} />]
            })}
          </Group>
          {lastLines(status).length > 0 && <Group title={t('sync.last-title')}>{lastLines(status)}</Group>}
          <Group title={t('sync.devices-title')}>
            {status.devices.length === 0 && <Row label={<span className="muted">{t('sync.devices-none')}</span>} />}
            {status.devices.map((device) => (
              <Row
                key={device.id}
                label={<span className="sync-device-name">{device.name}</span>}
                hint={`${device.platform === 'ios' ? t('sync.device-ios') : t('sync.device-mac')} · ${t('sync.device-paired', { date: when(device.pairedAt) })} · ${device.lastSessionAt === null ? t('sync.device-never') : t('sync.device-last', { date: when(device.lastSessionAt) })}`}
              >
                <button type="button" className="link-button" aria-label={t('sync.device-forget-label', { name: device.name })} onClick={() => void ask({ kind: 'forget', id: device.id })}>
                  {t('sync.device-forget')}
                </button>
              </Row>
            ))}
            {status.justPaired !== null && <Row label={<span className="sync-notice" role="status">{t('sync.paired', { name: status.justPaired })}</span>} />}
            <Row label={t('sync.add-title')}>
              <button type="button" className="button" onClick={() => void ask({ kind: 'pair-start' })}>
                {t('sync.add-button')}
              </button>
            </Row>
          </Group>
          {(pairing !== null || failedAlone) && (
            <Group title={t('sync.add-title')}>
              <div className="sync-sheet" role="group" aria-label={t('sync.add-title')}>
                {failedAlone ? (
                  failure
                ) : pairing !== null && pairing.expired ? (
                  <p className="sync-timer" role="status">{t('sync.add-expired')}</p>
                ) : pairing !== null ? (
                  <>
                    <p className="pref-hint">{t('sync.add-steps')}</p>
                    <QrDrawing text={pairing.qr} />
                    <dl className="sync-fields">
                      <dt>{t('sync.add-address')}</dt>
                      <dd>{pairing.address}</dd>
                      <dd className="sync-copy">{copy('copy-address', t('sync.copy-address-label'))}</dd>
                      <dt>{t('sync.add-code')}</dt>
                      <dd>{pairing.code}</dd>
                      <dd className="sync-copy">{copy('copy-code', t('sync.copy-code-label'))}</dd>
                    </dl>
                    <p className="sync-timer" role="timer">
                      {t('sync.add-expires', { time: countdown(pairing.remainingMs) })}
                    </p>
                    {status.pairingFailure !== null && failure}
                  </>
                ) : null}
                <div className="sync-buttons">
                  {newCode}
                  {pairing !== null && (
                    <button type="button" className="button" onClick={() => void ask({ kind: 'pair-close' })}>
                      {t('sync.add-close')}
                    </button>
                  )}
                </div>
              </div>
            </Group>
          )}
          {status.confirm !== null && (
            <Dialog
              name="sync-confirm"
              gravity="info"
              focus="cancel"
              title={t(status.confirm.waiting ? 'sync.confirm-waiting-title' : 'sync.confirm-title')}
              cancelLabel={status.confirm.waiting ? undefined : t('sync.confirm-refuse')}
              confirmLabel={status.confirm.waiting ? t('sync.confirm-cancel') : t('sync.confirm-allow')}
              onCancel={() => void ask({ kind: 'answer', allow: false })}
              onConfirm={() => void ask(status.confirm?.waiting ? { kind: 'answer', allow: false } : { kind: 'answer', allow: true, ...(shareToday && status.categories.structure ? { shareToday: true } : {}) })}
            >
              <div className="sync-confirm">
                <p className="sync-confirm-text">{t(status.confirm.waiting ? 'sync.confirm-waiting-body' : 'sync.confirm-body', { name: status.confirm.name })}</p>
                <p className="sync-confirm-code">
                  <span>{t('sync.confirm-code')}</span> <strong className="sync-code">{formatComparisonCode(status.confirm.code)}</strong>
                </p>
                {!status.confirm.waiting && (
                  <label className="sync-confirm-share">
                    <input type="checkbox" checked={shareToday && status.categories.structure} disabled={!status.categories.structure} onChange={(event) => setShareToday(event.target.checked)} />
                    <span>{t('sync.confirm-share-today')}</span>
                    <span className="pref-hint">{status.categories.structure ? t('sync.confirm-share-today-hint') : t('sync.category-todaytabs-needs')}</span>
                  </label>
                )}
                {status.confirm.address !== '' && <p className="pref-hint">{t('sync.confirm-address', { address: status.confirm.address })}</p>}
                <p className="pref-hint" role="timer">
                  {t(status.confirm.waiting ? 'sync.confirm-waiting-timer' : 'sync.confirm-timer', { time: countdown(status.confirm.remainingMs) })}
                </p>
              </div>
            </Dialog>
          )}
        </>
      )}
      {folder !== null && <MacFolderSettings folder={folder} ask={ask} message={folderMessage} conflicts={conflicts} onConflictsClosed={closeConflicts} />}
    </>
  )
}

/** The subpage: drawn (and the state asked for) only while it is the page on screen. */
export function SyncSettings() {
  return (
    <Subpage id="sync">
      <Panel />
    </Subpage>
  )
}
