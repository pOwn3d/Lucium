import { Fragment, useEffect, useState } from 'react'
import { mountRoot } from './root'
import type { ProcessRow, TaskSnapshotResult } from '@shared/ipc'
import { PROCESS_KIND_LABEL, filterProcessRows, isOwnTask, memoryShare, processSummary, rowsBySpace, sleepTargetOf, sortProcessRows, sleepingLast, stepProcessRow, taskStateLabel, type ProcessSortKey } from '@shared/processes'
import type { ExtensionsRequest } from '@shared/extension-page'
import { ipcErrorText } from '@shared/ipc-error'
import { api, useSnapshot } from './api'
import './styles.css'
import './roles.css'
import './forced-colors.css'
import './settings.css'
import { lockDocumentDrops } from './surface'
import { installTips } from './tip-delegate'
import { t, tp } from '@shared/i18n'
import { revealLabel, type PlatformId } from '@shared/platform'
import { formatProcessor } from '@shared/resources'
import { useWindowTitle } from './window-title'
import { useActionNotice } from './notice-hold'
import { Icon } from './ui/Icon'
import { Segmented } from './ui/controls'

lockDocumentDrops()
installTips({ inPage: true })

const REFRESH_MS = 1000
/** By tab (the default) and by space: what the person can act on, Lucium's own tasks folded in one line. Processes: every one, with its type and id. */
type View = 'tabs' | 'spaces' | 'processes'
const VIEWS: Array<{ value: View; label: string }> = [
  { value: 'tabs', get label() { return t('taskmanager.par-onglet') } },
  { value: 'spaces', get label() { return t('taskmanager.par-espace') } },
  { value: 'processes', get label() { return t('taskmanager.processus') } }
]

interface Column { key: ProcessSortKey | 'state'; label: string; numeric?: boolean; narrow?: string; title?: string }
const NAME: Column = { key: 'name', get label() { return t('taskmanager.tache') } }
const SPACE: Column = { key: 'space', narrow: 'col-space', get label() { return t('taskmanager.espace') } }
const MEMORY: Column = { key: 'memoryMb', get label() { return t('taskmanager.memoire') }, numeric: true }
const CPU: Column = { key: 'cpu', get label() { return t('taskmanager.processeur') }, get title() { return t('taskmanager.processeur-du-total') }, numeric: true }
const BY_TAB: Column[] = [NAME, SPACE, MEMORY, CPU, { key: 'state', get label() { return t('taskmanager.etat') }, numeric: true }]
const BY_PROCESS: Column[] = [NAME, SPACE, { key: 'kind', get label() { return t('taskmanager.type') } }, MEMORY, CPU, { key: 'pid', get label() { return t('taskmanager.id-du-processus') }, numeric: true, narrow: 'col-pid' }]

export function TaskManager({ platform = 'darwin' }: { platform?: string } = {}) {
  const [rows, setRows] = useState<ProcessRow[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>('tabs')
  // Lucium's own tasks, folded into one line in the views by tab and by space until it is opened.
  const [unfolded, setUnfolded] = useState(false)
  // What the footer can undo for ACTION_NOTICE_MS (while the pointer or the focus is on it, it waits) after a tab was put to sleep or closed: the label, and what brings the tab back.
  const [undo, setUndo] = useState<{ label: string; run: () => void } | null>(null)
  const undoNotice = useActionNotice(undo, () => setUndo(null))
  const [sort, setSort] = useState<{ key: ProcessSortKey | null; direction: 'asc' | 'desc' }>({ key: 'memoryMb', direction: 'desc' })
  // The statement lives here: an « undo » at the foot takes its place for a moment and must not forget it was saved.
  const [statement, setStatement] = useState<TaskSnapshotResult | null>(null)
  // Why the list could not be read: said above the list, which else stays empty or out of date with no word.
  const [failure, setFailure] = useState<string | null>(null)
  // An action that failed: said at the foot until the next one (the list, read every second, would take a word above it away at once).
  const [wrong, setWrong] = useState<string | null>(null)
  // The process that was not ended because a form of it is being filled: said at the foot, with the way to do it all the same.
  const [unsaved, setUnsaved] = useState<number | null>(null)
  // The tab that stayed awake although it was asked to sleep (on screen, or its page asked to stay).
  const [refused, setRefused] = useState<string | null>(null)
  const sleep = (tabId: string): void => {
    setWrong(null)
    setRefused(null)
    setUndo(null)
    const asked = (done: boolean): void => {
      if (done) setUndo({ label: t('taskmanager.onglet-mis-en-veille'), run: () => void api().dispatch({ type: 'tab/select', id: tabId }) })
      else setRefused(tabId)
    }
    void api()
      .sleepTab(tabId)
      .then(asked, (error: unknown) => {
        console.error('[task manager] the tab could not be put to sleep:', error)
        setRefused(tabId)
      })
  }
  // An extension is acted on by its own page's request: its service worker or its page ended alone would start again, or leave it half gone.
  const onExtension = (request: ExtensionsRequest, done?: () => void): void => {
    setWrong(null)
    setRefused(null)
    setUndo(null)
    const failed = (error: string): void => setWrong(t('taskmanager.extension-impossible', { error }))
    void api()
      .extensionsPage(request)
      .then(
        (reply) => (reply.ok ? done?.() : failed(reply.message ?? '')),
        (error: unknown) => {
          console.error('[task manager] the extension could not be changed:', error)
          failed(ipcErrorText(error))
        }
      )
  }
  const switchOff = ({ id: extensionId, profileId }: { id: string; profileId: string }): void =>
    onExtension({ op: 'set-enabled', profileId, extensionId, enabled: false }, () =>
      setUndo({ label: t('taskmanager.extension-desactivee'), run: () => onExtension({ op: 'set-enabled', profileId, extensionId, enabled: true }) })
    )
  const saveStatement = (choose: boolean): void =>
    void api()
      .saveTaskSnapshot(choose)
      .then(
        // Giving the dialog up changes nothing on screen.
        (answer) => answer && answer.status !== 'cancelled' && setStatement(answer),
        (error: unknown) => {
          console.error('[task manager] the statement could not be saved:', error)
          setStatement({ status: 'failed', reason: ipcErrorText(error) })
        }
      )
  const kill = (pid: number, confirmed?: boolean): void => {
    setUnsaved(null)
    setWrong(null)
    void api()
      .killProcess(pid, confirmed)
      .then(
        (answer) => (answer === 'unsaved' ? setUnsaved(pid) : setSelected(null)),
        (error: unknown) => {
          console.error(`[task manager] the process ${pid} could not be ended:`, error)
          setWrong(t('taskmanager.arret-impossible', { error: ipcErrorText(error) }))
        }
      )
  }
  useEffect(() => {
    let live = true
    const refresh = () =>
      void api()
        .listProcesses()
        .then(
          (next) => {
            if (!live) return
            setRows(next)
            setFailure(null)
          },
          (error: unknown) => {
            console.error('[task manager] the processes could not be listed:', error)
            if (live) setFailure(t('taskmanager.liste-illisible', { error: ipcErrorText(error) }))
          }
        )
    refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [])
  const summary = processSummary(rows)
  // Nothing was read yet (or the reading failed): « 0 Mo » would be a figure nobody measured.
  const measured = rows.length > 0
  // Sleeping tabs hold no process: at the bottom, whatever the column.
  const sorted = sleepingLast(sortProcessRows(filterProcessRows(rows, query), sort.key, sort.direction))
  const byProcess = view === 'processes'
  const grouped = view === 'spaces'
  const columns = byProcess ? BY_PROCESS : BY_TAB
  const own = byProcess ? [] : sorted.filter(isOwnTask)
  const listed = byProcess ? sorted : sorted.filter((row) => !isOwnTask(row))
  // A filter shows what it matches, folded or not.
  const open = unfolded || query.trim() !== ''
  // Grouped by space: a stable sort, so the order of the column stays inside each space.
  const main = grouped ? rowsBySpace(listed) : listed
  const shown = open ? [...main, ...own] : main
  // The grid is one stop of Tab, as a grid is: the selected row, or the first while none is (or the selected one is no longer listed); the arrows do the rest.
  const tabbable = shown.some((r) => r.pid === selected) ? selected : (shown[0]?.pid ?? null)
  // Only a row on screen is acted on.
  const picked = shown.find((r) => r.pid === selected)
  const sleepTarget = sleepTargetOf(picked)
  const sortBy = (key: ProcessSortKey) => setSort((s) => ({ key, direction: s.key === key && s.direction === 'asc' ? 'desc' : 'asc' }))
  const rowOf = (row: ProcessRow) => (
    <tr
      data-kind={row.kind}
      data-pid={row.pid}
      tabIndex={row.pid === tabbable ? 0 : -1}
      aria-selected={row.pid === selected}
      className={[row.pid === selected ? 'selected' : '', row.asleep ? 'asleep' : ''].filter(Boolean).join(' ')}
      onClick={() => setSelected(row.pid)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') setSelected(row.pid)
        else {
          const target = stepProcessRow(shown.map((r) => r.pid), row.pid, e.key)
          if (target === null) return
          setSelected(target)
          e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-pid="${target}"]`)?.focus()
        }
        e.preventDefault()
      }}
    >
      <td className="name" title={row.name}>
        <span className="task-kind" aria-hidden="true">
          <Icon name={row.kind === 'tab' ? 'tab' : row.kind === 'extension' ? 'puzzle' : 'app-window'} />
        </span>
        {row.name}
      </td>
      <td className="task-space col-space">{row.space ?? '—'}</td>
      {byProcess && <td>{PROCESS_KIND_LABEL[row.kind]}</td>}
      <td className="num task-mem" style={{ '--share': memoryShare(row, rows) } as React.CSSProperties}>
        {row.asleep ? (byProcess ? t('taskmanager.en-veille') : '—') : t('taskmanager.mb-mo', { mb: row.memoryMb })}
      </td>
      <td className="num">{row.asleep ? '—' : formatProcessor(row.cpu)}</td>
      {byProcess ? (
        // A sleeping tab holds no process: its id is made up to tell the rows apart, and is not shown.
        <td className="num col-pid">{row.pid > 0 ? row.pid : '—'}</td>
      ) : (
        <td className="num task-state">
          {row.asleep ? (
            <span className="lu-tag">
              <Icon name="sleep" /> {taskStateLabel(row)}
            </span>
          ) : (
            taskStateLabel(row)
          )}
        </td>
      )}
    </tr>
  )

  return (
    <div className="task-manager fluid-panel">
      <h1 className="task-title">
        <Icon name="activity" size={20} />
        {t('app.gestionnaire-de-taches')}
      </h1>
      {/* The views, what the browser uses in all, and a filter on the list. */}
      <div className="task-summary" aria-live="polite">
        <Segmented label={t('taskmanager.vue')} options={VIEWS} value={view} onChange={(next) => setView(next as View)} />
        <span className="lu-tag task-pill">
          {t('taskmanager.memoire')} <b>{measured ? t('taskmanager.mb-mo', { mb: summary.memoryMb }) : '—'}</b>
        </span>
        <span className="lu-tag task-pill">
          {t('taskmanager.processeur')} <b>{measured ? formatProcessor(summary.cpu) : '—'}</b>
        </span>
        <input className="task-filter" type="search" value={query} placeholder={t('taskmanager.filtrer')} aria-label={t('taskmanager.filtrer-les-processus')} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {failure && (
        <p className="task-empty" role="alert">
          {failure}
        </p>
      )}
      <div className="rows">
        <table role="grid" aria-label={t('taskmanager.processus')}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} title={column.title} className={[column.numeric ? 'num' : '', column.narrow ?? ''].filter(Boolean).join(' ') || undefined} aria-sort={column.key === 'state' ? undefined : sort.key === column.key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  {column.key === 'state' ? (
                    <span className="task-sort">{column.label}</span>
                  ) : (
                    <button className="task-sort" onClick={() => sortBy(column.key as ProcessSortKey)}>
                      {column.label}
                      {sort.key === column.key && <span aria-hidden="true">{sort.direction === 'asc' ? '\u00a0▲' : '\u00a0▼'}</span>}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {main.map((row, index) => (
              <Fragment key={row.pid}>
                {grouped && row.space !== main[index - 1]?.space && (
                  <tr className="task-group">
                    <td colSpan={columns.length}>{row.space ?? t('taskmanager.sans-espace')}</td>
                  </tr>
                )}
                {rowOf(row)}
              </Fragment>
            ))}
            {own.length > 0 && (
              <tr className="task-own">
                <td colSpan={columns.length}>
                  <button type="button" aria-expanded={open} onClick={() => setUnfolded(!open)}>
                    <Icon name={open ? 'chevron' : 'chevron-right'} />
                    {tp('taskmanager.lucium-taches', own.length, { memory: t('taskmanager.mb-mo', { mb: processSummary(own).memoryMb }) })}
                  </button>
                </td>
              </tr>
            )}
            {open && own.map((row) => <Fragment key={row.pid}>{rowOf(row)}</Fragment>)}
          </tbody>
        </table>
        {rows.length === 0 && failure === null && <p className="task-empty" role="status">{t('taskmanager.lecture')}</p>}
        {shown.length === 0 && own.length === 0 && rows.length > 0 && <p className="task-empty">{t('taskmanager.aucun-processus-ne-correspond-query', { query })}</p>}
      </div>
      <div className="task-total">
        {/* What is said has a line of its own, the whole width of the window: nothing of it is cut, whatever the buttons take under it. */}
        <div className="task-message">
          {unsaved !== null && unsaved === selected ? (
            <span role="alert">
              {t('taskmanager.saisie-en-cours')}{' '}
              <button className="link-button" onClick={() => kill(unsaved, true)}>
                {t('taskmanager.arreter-quand-meme')}
              </button>{' '}
              <button className="link-button" onClick={() => setUnsaved(null)}>
                {t('menu.annuler')}
              </button>
            </span>
          ) : wrong !== null ? (
            <span className="task-note task-failure" role="alert">{wrong}</span>
          ) : refused !== null && refused === sleepTarget ? (
            <span className="task-note task-failure" role="alert">{t('taskmanager.mise-en-veille-refusee')}</span>
          ) : undo ? (
            <span role="status" {...undoNotice.props}>
              {undo.label} ·{' '}
              <button className="link-button" onClick={() => { undo.run(); setUndo(null) }}>
                {t('menu.annuler')}
              </button>
            </span>
          ) : (
            <StatementMessage platform={platform} result={statement} onChoose={() => saveStatement(true)} />
          )}
          {/* What the buttons act on. */}
          {picked && <span className="task-picked">{t('taskmanager.selection', { name: picked.name })}</span>}
        </div>
        {statement === null && (
          <button className="button task-record" onClick={() => saveStatement(false)}>
            {t('taskmanager.enregistrer-un-releve')}
          </button>
        )}
        <span className="task-actions">
          {picked?.extension ? (
            <>
              <button className="button" onClick={() => picked.extension && onExtension({ op: 'reload', profileId: picked.extension.profileId, extensionId: picked.extension.id })}>
                {t('taskmanager.recharger-l-extension')}
              </button>
              <button className="button" onClick={() => picked.extension && switchOff(picked.extension)}>
                {t('taskmanager.desactiver-l-extension')}
              </button>
            </>
          ) : (
            <>
              {/* The tab of a page, or the one the frames of another site of the row are in. */}
              <button className="button" disabled={sleepTarget === null} onClick={() => sleepTarget && sleep(sleepTarget)}>
                {t('taskmanager.mettre-en-veille')}
              </button>
              <button
                className="button"
                disabled={picked?.kind !== 'tab' || picked.tabId === undefined}
                onClick={() => {
                  const tabId = picked?.tabId
                  if (!tabId) return
                  // The rule of the sidebar's cross (shared/tab-close.ts): an open pinned tab is only put to sleep, and stays pinned.
                  const action = picked?.closeAction ?? 'tab/archive'
                  setWrong(null)
                  setRefused(null)
                  void api().dispatch({ type: action, id: tabId })
                  setUndo(
                    action === 'tab/close'
                      ? { label: t('taskmanager.onglet-epingle-ferme'), run: () => void api().dispatch({ type: 'tab/select', id: tabId }) }
                      : { label: t('taskmanager.onglet-ferme'), run: () => void api().dispatch({ type: 'archive/restore', id: tabId, back: true }) }
                  )
                }}
              >
                {t('taskmanager.fermer-l-onglet')}
              </button>
            </>
          )}
          {/* Ending a process is offered in the view of the processes only: it loses what the page held. */}
          {byProcess && (
            <button
              className="button danger"
              disabled={picked?.kind !== 'tab' || picked.asleep === true}
              title={picked && picked.kind !== 'tab' ? t('taskmanager.seuls-les-processus-d-onglets-peuvent-etre') : undefined}
              onClick={() => picked && kill(picked.pid)}
            >
              {t('taskmanager.mettre-fin-au-processus')}
            </button>
          )}
        </span>
      </div>
    </div>
  )
}

/** What the foot says of the statement (planche TG01): what it holds; after the click, the file and where to find it; after a failure, why. */
function StatementMessage({ platform, result, onChoose }: { platform: string; result: TaskSnapshotResult | null; onChoose: () => void }) {
  if (result?.status === 'saved') {
    return (
      <>
        <span className="task-saved" role="status">
          <Icon name="check" />
          {t('taskmanager.releve-enregistre')}
        </span>
        <button className="link-button" onClick={() => api().revealTaskSnapshot()}>
          {revealLabel(platform as PlatformId)}
        </button>
        <span className="task-note">{result.inDownloads ? t('taskmanager.releve-dans-telechargements', { file: result.file }) : t('taskmanager.releve-dans-dossier', { file: result.file, folder: result.folder ?? '' })}</span>
      </>
    )
  }
  if (result?.status === 'failed') {
    const why = result.reason
      ? t('taskmanager.releve-echec', { reason: result.reason })
      : result.inDownloads
        ? t('taskmanager.releve-telechargements-inaccessible')
        : t('taskmanager.releve-dossier-inaccessible', { folder: result.folder ?? '' })
    return (
      <>
        <span className="task-note task-failure" role="alert">{why}</span>
        <button className="link-button" onClick={onChoose}>
          {t('taskmanager.choisir-un-dossier')}
        </button>
      </>
    )
  }
  return <span className="task-note">{t('taskmanager.releve-explication')}</span>
}

/** The window once the snapshot has set the language of the interface (as the Settings window does): before it, every text would be read in French. */
function TaskManagerPage() {
  const snapshot = useSnapshot()
  useWindowTitle(snapshot ? t('app.gestionnaire-de-taches') : null)
  if (!snapshot) return null
  return <TaskManager platform={snapshot.platform} />
}

mountRoot(<TaskManagerPage />)
