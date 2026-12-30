import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { MenuButton } from './ui/MenuButton'
import { historyOwnerLine } from '@shared/history-scope'
import { HISTORY_RANGES, HISTORY_RANGE_TEXTS, isHistoryRange } from '@shared/history-range'
import { RANGE_UNDO, historyDays, historyList, historySites, visitTime, type HistoryFilter, type HistoryList as HistoryRows } from '@shared/history-days'
import type { HistoryEntry } from '@shared/model'
import { activeProfileId } from '@shared/profiles'
import type { PlusAnchor } from '@shared/plus-menu'
import { SPACE_UNDO_MS, archiveRefusal, archivedSpaces, asideSessionOf, canDeleteSpace, dropIndex, manageCounts, managedSpaces, stepIndex } from '@shared/space-manage'
import { hostOf } from '@shared/url'
import { api, useSnapshot } from './api'
import type { SpaceEditorFocus } from '@shared/ipc'
import { PageContentResults } from './PageContentResults'
import { radioGroupKeys } from './radio-keys'
import { Segmented } from './ui/controls'
import { Select } from './ui/Select'
import { indexSummary } from './page-text-summary'
import type { MessageKey } from '@shared/i18n'
import { SpaceMark } from './SpaceMark'
import { TabMark } from './TabPicture'
import { pictureNote } from '@shared/space-customize'
import { emojiOnlyChoice } from '@shared/space-icon'
import { IconPicker } from './IconPicker'
import { useActionNotice } from './notice-hold'
import { ListEmpty, ListGroup, ListPanel, ListRow, Sheet, SheetField, TabGlyph, TrashGlyph, activeSpaceHue, useSpaceHue, useUndoQueue } from './templates'
import { Icon as UiIcon } from './ui/Icon'
import './manage-panels.css'
import { effectiveAccelerator, formatAccelerator } from '@shared/keybindings'
import { platformOf } from '@shared/platform'
import './space-manage.css'
import { actionName } from './action-name'

// ---------- History (Historique › Afficher l'historique) ----------
// A list panel under the filter « Aujourd'hui · Tout » (SPEC § 9): the pages of today or every page found. ↑↓ go through the pages,
// ↩ opens the page (in a new tab, and the panel closes), ⌘↩ opens it in a new tab behind and keeps the panel, ⌫ forgets it with ten seconds to take it back.

const HISTORY_ROWS = 500
const SEARCH_DELAY_MS = 120

/**
 * The history search of the panel: only the answer to the last request reaches the panel, so a slow answer to an older query does not
 * overwrite the one for the query on screen. A failed request gives no answer (`undefined`).
 */
export function latestHistorySearch(search: (query: string) => Promise<HistoryEntry[]>, onFailure?: () => void): (query: string) => Promise<HistoryEntry[] | undefined> {
  let last = 0
  return async (query) => {
    const ticket = ++last
    try {
      const entries = await search(query)
      return ticket === last ? entries : undefined
    } catch (error) {
      // The list on screen stays as it is; the cause goes to the console.
      console.warn('[history] the search failed:', error)
      if (ticket === last) onFailure?.()
      return undefined
    }
  }
}

interface HistoryViewProps {
  list: HistoryRows
  query: string
  /** What « Aujourd’hui » and « Hier » are reckoned from. */
  now?: number
  onOpen: (entry: HistoryEntry) => void
  onForget: (entry: HistoryEntry, index: number) => void
}

/** The pages of the filter shown, as the panel draws them from what the search found. */
export function HistoryView({ list, query, now = Date.now(), onOpen, onForget }: HistoryViewProps) {
  const { alive, rows } = list
  // The sites opened among those gathered, by day.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  if (alive.length === 0) {
    return query ? <ListEmpty icon={<UiIcon name="search" size={20} />} title={t('manage-panels.aucun-resultat')} /> : <ListEmpty icon={<UiIcon name="history" size={20} />} title={t('empty.history.title')} hint={t('empty.history.text')} />
  }
  const row = (entry: HistoryEntry, index: number) => (
    <ListRow
      key={entry.url}
      icon={(hostOf(entry.url)[0] ?? '·').toUpperCase()}
      title={entry.title || entry.url}
      subtitle={hostOf(entry.url)}
      hint={entry.url}
      // Under a heading of its day the hour is enough; a search is ordered by match, so each line says its date.
      meta={visitTime(entry.lastVisitAt, query !== '')}
      onOpen={() => onOpen(entry)}
      actions={
        <button type="button" className="tk-btn quiet small" aria-label={actionName(t('manage-panels.oublier'), entry.title || entry.url)} onClick={() => onForget(entry, index)}>
          {t('manage-panels.oublier')}
        </button>
      }
    />
  )
  if (query !== '') {
    return (
      <div className="hist-pages">
        <ListGroup>{rows.map(row)}</ListGroup>
      </div>
    )
  }
  // The place of a page is its place among the lines drawn, the lines of the sites included: the focus goes back there when it is forgotten.
  let index = 0
  return (
    <div className="hist-pages">
      {historyDays(rows, now).map((day) => (
        <ListGroup key={day.key} title={day.label}>
          {historySites(day.rows, hostOf).flatMap((site) => {
            if (site.rows.length === 1) return [row(site.rows[0]!, index++)]
            const key = `${day.key}|${site.host}`
            const open = opened.has(key)
            index++
            const line = (
              <ListRow
                key={key}
                icon={<UiIcon name={open ? 'chevron' : 'chevron-right'} />}
                title={site.host}
                subtitle={tp('manage-panels.visites', site.rows.length)}
                meta={`${visitTime(site.first, false)} – ${visitTime(site.last, false)}`}
                hint={t(open ? 'manage-panels.replier-le-site' : 'manage-panels.deplier-le-site', { site: site.host })}
                onOpen={() => setOpened((current) => new Set(open ? [...current].filter((other) => other !== key) : [...current, key]))}
              />
            )
            return open ? [line, ...site.rows.map((entry) => row(entry, index++))] : [line]
          })}
        </ListGroup>
      ))}
    </div>
  )
}

/**
 * The history panel lists one profile: the one of the space on screen when it opens. When the space changes to one of another profile under the
 * open panel, the list is made again for that profile (the key), and what the old list still had to send (a page forgotten within its six
 * seconds) names the profile it was listed from: it never lands on the history of the new one.
 */
export function HistoryPanel({ clearRange = false, find }: { clearRange?: boolean; find?: string }) {
  const snapshot = useSnapshot()
  const profileId = snapshot ? activeProfileId(snapshot.state) : null
  return profileId === null ? null : <HistoryList key={profileId} profileId={profileId} clearRange={clearRange} find={find} />
}

/** « N’importe quand » narrowed: the visits since a time, or all of them. */
type Period = 'any' | 'today' | 'week' | 'month'
const PERIODS: ReadonlyArray<{ value: Period; label: MessageKey; days: number | null }> = [
  { value: 'any', label: 'page-text.n-importe-quand', days: null },
  { value: 'today', label: 'history-days.aujourd-hui', days: 0 },
  { value: 'week', label: 'page-text.sept-jours', days: 7 },
  { value: 'month', label: 'page-text.trente-jours', days: 30 }
]
const periodStart = (period: Period): number | undefined => {
  const days = PERIODS.find((one) => one.value === period)?.days
  return days === null || days === undefined ? undefined : new Date().setHours(0, 0, 0, 0) - days * 86_400_000
}

function HistoryList({ profileId, clearRange, find }: { profileId: string; clearRange: boolean; find?: string }) {
  const [query, setQuery] = useState(find ?? '')
  // « Titres et adresses » or « Texte des pages »: the second is offered while the index is on.
  const [mode, setMode] = useState<'titles' | 'text'>(find === undefined ? 'titles' : 'text')
  const [spaceId, setSpaceId] = useState('')
  const spaceRef = useRef('')
  const [period, setPeriod] = useState<Period>('any')
  const [stats, setStats] = useState<{ pages: number; bytes: number } | null>(null)
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null)
  const [chosen, setChosen] = useState<HistoryFilter | null>(null)
  const [rangeFailed, setRangeFailed] = useState(false)
  const [readFailed, setReadFailed] = useState(false)
  const [forgetFailed, setForgetFailed] = useState(false)
  const refocus = useRef<number | null>(null)
  const act = api()
  const [latest] = useState(() => latestHistorySearch((text) => (spaceRef.current ? api().searchHistory(text, HISTORY_ROWS, profileId, spaceRef.current) : api().searchHistory(text, HISTORY_ROWS, profileId)), () => setReadFailed(true)))
  const snapshot = useSnapshot()
  const undo = useUndoQueue()
  // The panel lists the history of the profile of the space shown; with several profiles it says whose.
  const owner = snapshot ? historyOwnerLine(snapshot.state, profileId) : null

  useEffect(() => {
    // An answer that is no longer the last one, or a failed search, leaves the list as it is.
    const timer = setTimeout(() => void latest(query).then((found) => { if (found) { setReadFailed(false); setEntries(found) } }), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [query, latest, spaceId])

  const searchesText = mode === 'text' && snapshot?.state.settings.pageContentIndex === true
  useEffect(() => {
    if (!searchesText) return
    api().pageIndexStats().then(setStats, (error: unknown) => console.warn('[page-index] the size of the index could not be read:', error))
  }, [searchesText])

  // A page that was forgotten gives the focus to the one that took its place.
  useEffect(() => {
    if (refocus.current === null) return
    const buttons = document.querySelectorAll<HTMLElement>('.hist-pages .lp-main')
    buttons[Math.min(refocus.current, buttons.length - 1)]?.focus()
    refocus.current = null
  })

  const list = historyList(entries ?? [], undo.hidden, chosen, query !== '', Date.now())
  const { alive, filter, rows } = list

  const open = (url: string, behind = false) => {
    void act.dispatch({ type: 'tab/open', url, ...(behind ? { background: true } : {}) })
    if (!behind) act.closeOverlay()
  }
  // What the main process still holds, asked again after a deletion that failed or went further than the rows on screen: the list never shows a
  // page that is gone, nor hides one that stayed.
  const show = (found: HistoryEntry[]) => {
    setReadFailed(false)
    setEntries(found)
  }
  const reload = () => void latest(query).then((found) => { if (found) show(found) })
  const forgetPage = (entry: HistoryEntry, index: number) => {
    refocus.current = index
    setForgetFailed(false)
    undo.remove(entry.url, t('history-days.page-oubliee', { name: entry.title || hostOf(entry.url) }), () =>
      void act.forgetHistory(entry.url, profileId).then(() => setEntries((current) => current && current.filter((other) => other.url !== entry.url)), (error: unknown) => {
        console.warn('[history] the page could not be forgotten:', error)
        setForgetFailed(true)
        reload()
      })
    )
  }
  // « Effacer une période… »: every page of the span goes at once (the main process works the span out and forgets it over the whole history of the
  // profile, searched or not), and comes back together within the ten seconds. A failure says so and the list is read again.
  const forgetRange = (range: string) => {
    if (!isHistoryRange(range)) return
    setRangeFailed(false)
    undo.remove(RANGE_UNDO + range, t(HISTORY_RANGE_TEXTS[range].done), () => {
      void act.forgetHistoryRange(range, profileId).then(reload, (error: unknown) => {
        console.warn('[history] the period could not be forgotten:', error)
        setRangeFailed(true)
        reload()
      })
    })
  }

  // The keys of a page: ⌘↩ opens it behind, ⌫ forgets it.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    const item = target.closest('li.lp-row')
    if (!item || !target.classList.contains('lp-main')) return
    // The page of a line is told by its address (the hint of the line): the line of a site has none.
    const index = Array.from(event.currentTarget.querySelectorAll('.hist-pages li.lp-row')).indexOf(item)
    const entry = rows.find((one) => one.url === target.getAttribute('title'))
    if (!entry) return
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      open(entry.url, true)
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault()
      forgetPage(entry, index)
    }
  }

  const spaces = snapshot ? snapshot.state.spaces.filter((space) => space.profileId === profileId) : []
  const chooseSpace = (id: string) => {
    spaceRef.current = id
    setSpaceId(id)
  }

  return (
    <ListPanel
      className="hist-panel"
      icon="history"
      title={t('manage-panels.historique')}
      count={entries === null ? undefined : alive.length}
      hue={snapshot ? activeSpaceHue(snapshot.state.spaces, snapshot.state.activeSpaceId) : undefined}
      search={{
        value: query,
        onChange: (text) => {
          setQuery(text)
          setChosen(null)
        },
        label: t('manage-panels.rechercher-dans-l-historique'),
        onSubmit: (behind) => !searchesText && rows[0] && open(rows[0].url, behind)
      }}
      state={entries !== null ? 'ready' : readFailed ? 'error' : 'loading'}
      statusText={entries === null && readFailed ? t('history-days.lecture-echec') : undefined}
      onRetry={() => {
        setReadFailed(false)
        reload()
      }}
      // The space filter serves both searches; under « Titres et adresses » one day filter at a time (SPEC § 9), under « Texte des pages » a period.
      filtersLabel={t('page-text.filtres')}
      filters={
        <>
          {/* Under the header (SPEC § 4.6): beside the title, it left no room to a search field of 220 px (§ 20.5). */}
          {snapshot?.state.settings.pageContentIndex && (
            <Segmented<'titles' | 'text'>
              label={t('page-text.chercher-dans')}
              options={[
                { value: 'titles', label: t('page-text.titres-et-adresses') },
                { value: 'text', label: t('page-text.texte-des-pages') }
              ]}
              value={mode}
              onChange={setMode}
            />
          )}
          {spaces.length > 1 && (
            <Select<string>
              label={t('page-text.espace')}
              value={spaceId}
              onChange={chooseSpace}
              options={[{ value: '', label: t('page-text.tous-les-espaces') }, ...spaces.map((space) => ({ value: space.id, label: space.name }))]}
            />
          )}
          {searchesText ? (
            <Select<Period> label={t('page-text.periode')} value={period} onChange={setPeriod} options={PERIODS.map((one) => ({ value: one.value, label: t(one.label) }))} />
          ) : (
            <div className="hist-range" role="radiogroup" aria-label={t('history-days.jour')} onKeyDown={radioGroupKeys}>
              {(['today', 'all'] as const).map((id) => (
                <button key={id} type="button" role="radio" className="tk-chip" aria-checked={filter === id} tabIndex={filter === id ? 0 : -1} onClick={() => setChosen(id)}>
                  {t(id === 'today' ? 'history-days.aujourd-hui' : 'history-days.tout')}
                </button>
              ))}
            </div>
          )}
        </>
      }
      footStart={
        <MenuButton variant="text-danger" above openAtStart={clearRange} entries={HISTORY_RANGES.map((range) => ({ id: range, label: t(HISTORY_RANGE_TEXTS[range].label) }))} onChoose={forgetRange}>
          {t('history-days.effacer-une-periode')}
        </MenuButton>
      }
      onDone={() => act.closeOverlay()}
      undo={undo.panel}
    >
      <>
      <div onKeyDown={onKeyDown}>
        {owner && <p className="tk-status">{owner}</p>}
        {rangeFailed && <p className="tk-status" role="alert">{t('history-days.periode-echec')}</p>}
        {forgetFailed && <p className="tk-status error" role="alert">{t('history-days.oubli-echec')}</p>}
        {/* The list is cut at its limit (always far more than one page): said, so that an old day does not pass for complete. */}
        {!searchesText && query === '' && entries !== null && entries.length >= HISTORY_ROWS && <p className="tk-status">{t('history-days.liste-coupee', { count: HISTORY_ROWS })}</p>}
        {!searchesText && <HistoryView list={list} query={query} onOpen={(entry) => open(entry.url)} onForget={forgetPage} />}
      </div>
      {searchesText && (
        <>
          <PageContentResults
            enabled
            query={query}
            profileId={profileId}
            spaces={spaces}
            filters={{ ...(spaceId ? { spaceId } : {}), ...(periodStart(period) === undefined ? {} : { since: periodStart(period) }) }}
            onOpen={(url) => open(url)}
          />
          <div className="pt-foot">
            <p className="tk-status">{stats ? t('page-text.pied', { index: indexSummary(stats) }) : ''}</p>
            <button type="button" className="tk-btn quiet small" onClick={() => act.openOverlay({ panel: 'settings', pane: 'protection', anchor: 'pageindex' })}>
              {t('page-text.reglages-de-l-index')}
            </button>
          </div>
        </>
      )}
      </>
    </ListPanel>
  )
}

// ---------- Manage Spaces (Onglets › Espaces › Gérer les espaces…) ----------
// A list panel (templates): one row per space with its icon, profile and tabs; drag a row (or ⌥↑↓) to change the order of the sidebar; ↩ personalizes, ⌫ deletes.
// Deleting waits ten seconds with an "Annuler" (and ⌘Z), archiving is the space put aside and "Restaurer" gives it back at its place: nothing is lost by a click.

/** `remove`: the space « Supprimer l'espace… » was chosen for, elsewhere: taken away as the panel opens, with the same « Annuler ». */
export function SpacesPanel({ remove: asked }: { remove?: string | undefined } = {}) {
  const snapshot = useSnapshot()
  const undo = useUndoQueue(SPACE_UNDO_MS)
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [reopen, setReopen] = useState<{ message: string; sessionId: string } | null>(null)
  // An archive the main process could not make, in words (until the next action of the panel).
  const [failure, setFailure] = useState('')
  const refocus = useRef<string | null>(null)
  const act = api()

  // A row that moved keeps the focus (React moves the node, the browser drops its focus).
  useEffect(() => {
    if (refocus.current === null) return
    document.querySelector<HTMLElement>(`.sm-row[data-id="${CSS.escape(refocus.current)}"] .lp-main`)?.focus()
    refocus.current = null
  })

  // Once, when the state is there: the panel is made again for each request. On the next tick, not at once: a panel that React unmounts and mounts
  // again (its strict mode, in development) commits what it had pending, and the space would be deleted with no « Annuler ».
  const taken = useRef(false)
  useEffect(() => {
    if (asked === undefined || taken.current || !snapshot) return
    const timer = setTimeout(() => {
      taken.current = true
      const space = managedSpaces(snapshot.state, snapshot.spaceTabs).find(({ id }) => id === asked)
      if (space && canDeleteSpace(snapshot.state, undo.hidden, space.id)) undo.remove(space.id, tp('space-manage.espace-supprime', space.tabs, { name: space.name }), () => void act.dispatch({ type: 'space/delete', id: space.id }))
    })
    return () => clearTimeout(timer)
  }, [asked, snapshot, undo, act])

  // The notice of an archive ends after the same ten seconds as the deletion's, and waits as it does while the pointer or the focus is on it.
  const reopening = useActionNotice(reopen, () => setReopen(null))

  if (!snapshot) return null
  const state = snapshot.state
  const hidden = undo.hidden
  // With windows of their own, the tabs of the other windows count too: deleting a space or putting it aside takes them all.
  const spaces = managedSpaces(state, snapshot.spaceTabs).filter((space) => !hidden.has(space.id))
  const archived = archivedSpaces(state).filter((space) => !hidden.has(`session:${space.sessionId}`))
  const counts = manageCounts(state, hidden, snapshot.spaceTabs)

  const platform = platformOf(snapshot.platform)
  const personalize = (id: string, focus?: SpaceEditorFocus) => act.openOverlay({ panel: 'space', spaceId: id, ...(focus ? { focus } : {}) })
  const move = (id: string, toIndex: number | null, keepFocus = true) => {
    if (toIndex === null) return
    if (keepFocus) refocus.current = id
    void act.dispatch({ type: 'space/move', id, toIndex })
  }
  const remove = (id: string, name: string, tabs: number) => {
    if (!canDeleteSpace(state, hidden, id)) return
    setReopen(null)
    undo.remove(id, tp('space-manage.espace-supprime', tabs, { name }), () => void act.dispatch({ type: 'space/delete', id }))
  }
  const archive = (id: string, name: string) => {
    if (archiveRefusal(state, hidden, id) !== null) return
    // The window of an earlier deletion closes: the notice below is for this action alone.
    undo.flush()
    setFailure('')
    act
      .dispatch({ type: 'space/aside', id })
      .then(async () => {
        const sessionId = asideSessionOf((await act.getSnapshot()).state, id)
        if (sessionId) setReopen({ message: t('space-manage.espace-mis-de-cote', { name }), sessionId })
      })
      .catch((error: unknown) => {
        console.warn('[spaces] the space could not be archived:', error)
        setFailure(t('space-manage.l-espace-n-a-pas-pu-etre-mis-de-cote', { name }))
      })
  }
  const restore = (sessionId: string) => {
    setReopen(null)
    void act.dispatch({ type: 'space/reopen', id: sessionId })
  }
  const forget = (sessionId: string, name: string) => {
    setReopen(null)
    undo.remove(`session:${sessionId}`, t('space-manage.espace-mis-de-cote-supprime', { name }), () => void act.dispatch({ type: 'session/delete', id: sessionId }))
  }

  const onRowKey = (event: ReactKeyboardEvent<HTMLLIElement>, id: string, name: string, tabs: number) => {
    if (event.target !== event.currentTarget.querySelector('.lp-main')) return
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault()
      // The panel's own arrows (row to row) must not also run.
      event.stopPropagation()
      move(id, stepIndex(state.spaces, id, event.key === 'ArrowUp' ? -1 : 1))
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault()
      remove(id, name, tabs)
    }
  }

  const summary = [tp('space-manage.espaces', counts.spaces), tp('space-manage.onglets', counts.tabs), ...(counts.archived > 0 ? [tp('space-manage.mis-de-cote', counts.archived)] : [])].join(' · ')
  const notice = reopen ? { message: reopen.message, onUndo: () => restore(reopen.sessionId), onHold: reopening.hold } : undo.panel

  return (
    <ListPanel
      className="sm-panel"
      icon="space"
      title={t('manage-panels.gerer-les-espaces')}
      count={summary}
      // The secondary action of the sheet (handoff § 9): « Nouvel espace… » in the foot, as a text button.
      footStart={
        <button type="button" className="tk-btn quiet" onClick={() => act.openOverlay({ panel: 'spacecreate' })}>
          {t('space-manage.nouvel-espace')}
        </button>
      }
      onDone={() => act.closeOverlay()}
      doneLabel={t('space-manage.termine')}
      undo={notice}
    >
      <p className="tk-status">{t('space-manage.glissez-une-ligne')}</p>
      {failure && (
        <p className="tk-status error" role="alert">
          {failure}
        </p>
      )}
      <ListGroup>
        {spaces.map((space, index) => (
          <li
            key={space.id}
            className={`lp-row sm-row${dragging === space.id ? ' dragging' : ''}${over === space.id && dragging !== space.id ? ' over' : ''}`}
            data-id={space.id}
            draggable
            onDragStart={(event) => {
              setDragging(space.id)
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('text/plain', space.id)
            }}
            onDragOver={(event) => {
              if (dragging === null) return
              event.preventDefault()
              setOver(space.id)
            }}
            onDrop={(event) => {
              event.preventDefault()
              if (dragging !== null) move(dragging, dropIndex(state.spaces, dragging, space.id), false)
              setDragging(null)
              setOver(null)
            }}
            onDragEnd={() => {
              setDragging(null)
              setOver(null)
            }}
            onKeyDown={(event) => onRowKey(event, space.id, space.name, space.tabs)}
          >
            <span className="sm-grip" aria-hidden="true">
              <GripGlyph />
            </span>
            <button type="button" className="lp-main" aria-label={t('space-manage.personnaliser-name', { name: space.name })} title={t('space-manage.personnaliser-aide')} onClick={() => personalize(space.id)}>
              <span className="lp-ico sm-ico" aria-hidden="true">
                <SpaceMark space={space.space} className="manage" />
              </span>
              <span className="lp-text">
                <span className="lp-title">{space.name}</span>
                <span className="lp-sub sm-sub">
                  {space.current && <span className="sm-chip current">{t('space-manage.actuel')}</span>}
                  <span className="sm-chip">{space.profile}</span>
                  {tp('space-manage.onglets', space.tabs)}
                </span>
              </span>
            </button>
            {(() => {
              // The keys that show this space (⌃1 to ⌃9 follow the order of the list).
              const keys = index < 9 ? effectiveAccelerator(`space${index + 1}`, state.settings.keyBindings, platform) : undefined
              return keys ? <kbd className="sm-keys">{formatAccelerator(keys, platform)}</kbd> : null
            })()}
            <MenuButton
              className="sm-more"
              variant="secondary"
              end
              buttonLabel={t('space-manage.actions-de-name', { name: space.name })}
              entries={[
                { id: 'personalize', label: t('space-manage.menu-personnaliser'), shortcut: '↩' },
                { id: 'name', label: t('space-manage.menu-renommer') },
                { id: 'icon', label: t('space-manage.menu-changer-l-icone') },
                { id: 'color', label: t('space-manage.menu-couleur-et-theme') },
                { id: 'profiles', label: t('space-manage.menu-profil') },
                { id: 'duplicate', label: t('space-manage.menu-dupliquer') },
                { id: 'up', label: t('space-manage.menu-monter'), shortcut: formatAccelerator(SPACE_ROW_KEYS.up, platform), disabled: index === 0 },
                { id: 'down', label: t('space-manage.menu-descendre'), shortcut: formatAccelerator(SPACE_ROW_KEYS.down, platform), disabled: index === spaces.length - 1 },
                { id: 'aside', label: t('space-manage.menu-mettre-de-cote'), disabled: archiveRefusal(state, hidden, space.id) !== null },
                { id: 'separator', type: 'separator' },
                { id: 'delete', label: t('space-manage.menu-supprimer'), danger: true, shortcut: formatAccelerator(SPACE_ROW_KEYS.delete, platform), disabled: !canDeleteSpace(state, hidden, space.id) }
              ]}
              onChoose={(entry) => {
                if (entry === 'personalize') personalize(space.id)
                else if (entry === 'name' || entry === 'icon' || entry === 'color' || entry === 'profiles') personalize(space.id, entry)
                else if (entry === 'duplicate') void act.dispatch({ type: 'space/duplicate', id: space.id })
                else if (entry === 'up') move(space.id, stepIndex(state.spaces, space.id, -1), false)
                else if (entry === 'down') move(space.id, stepIndex(state.spaces, space.id, 1), false)
                else if (entry === 'aside') archive(space.id, space.name)
                else if (entry === 'delete') remove(space.id, space.name, space.tabs)
              }}
            >
              ⋯
            </MenuButton>
          </li>
        ))}
      </ListGroup>
      {archived.length > 0 && (
        <ListGroup title={t('space-manage.mis-de-cote-titre')}>
          {archived.map((space) => (
            <li key={space.sessionId} className="lp-row sm-row archived" data-id={space.sessionId}>
              <span className="sm-grip" aria-hidden="true" />
              <button type="button" className="lp-main" aria-label={t('space-manage.rouvrir-name', { name: space.name })} title={t('space-manage.rouvrir-aide')} onClick={() => restore(space.sessionId)}>
                <span className="lp-ico sm-ico" aria-hidden="true">
                  <SpaceMark space={space.space} className="manage" />
                </span>
                <span className="lp-text">
                  <span className="lp-title">{space.name}</span>
                  <span className="lp-sub sm-sub">
                    <span className="sm-chip">{space.profile}</span>
                    {tp('space-manage.onglets', space.tabs)}
                  </span>
                </span>
              </button>
              <span className="sm-restore">
                <button type="button" className="tk-btn" onClick={() => restore(space.sessionId)}>
                  <RestoreGlyph />
                  {t('space-manage.rouvrir')}
                </button>
                <button type="button" className="tk-btn quiet icon danger" aria-label={t('space-manage.supprimer-name', { name: space.name })} title={t('space-manage.supprimer-name', { name: space.name })} onClick={() => forget(space.sessionId, space.name)}>
                  <TrashGlyph />
                </button>
              </span>
            </li>
          ))}
        </ListGroup>
      )}
    </ListPanel>
  )
}

function GripGlyph() {
  return <UiIcon name="grip" />
}
function RestoreGlyph() {
  return <UiIcon name="reload" />
}

// ---------- Tab name and icon (tab menu › Renommer… / Changer l'icône…) ----------

/** The 24 emoji the editor shows (design handoff § 9); « Tous les émojis… » opens the rest. */
export const TAB_EMOJIS = ['🏠', '💼', '📚', '🛠️', '🎧', '💬', '📧', '📅', '📝', '💡', '🎨', '🎬', '🎮', '🛒', '💰', '✈️', '🍳', '🏋️', '🧪', '🚀', '⭐', '🔥', '❤️', '🔒']

/**
 * The name and the icon of a tab: the sheet of the small editors, hung from the row that was right-clicked when it knows it (`anchor`).
 * Nothing is kept before "Enregistrer": Escape, "Annuler" and a click outside leave the tab as it was. The address is not edited here (§ 9):
 * the address bar does it.
 */
export function TabEditor({ tabId, focus = 'name', anchor }: { tabId: string; focus?: 'name' | 'icon'; anchor?: PlusAnchor }) {
  const snapshot = useSnapshot()
  const tab = snapshot?.state.tabs.find((t) => t.id === tabId)
  const [name, setName] = useState<string | null>(null)
  // '' is "the icon of the site"; null is "not touched".
  const [icon, setIcon] = useState<string | null>(null)
  // « Choisir une image… »: the dialog of the main process is open; what went wrong, in words.
  const [picking, setPicking] = useState(false)
  const [pictureMessage, setPictureMessage] = useState('')
  // « Tous les émojis… »: the whole catalogue in place of the 24 proposed.
  const [allEmojis, setAllEmojis] = useState(false)
  const hue = useSpaceHue()
  const act = api()
  if (!snapshot || !tab) return null

  // The tab's picture stands for it while no emoji and not the site's icon has been chosen here; an emoji under it is not the one shown.
  const pictured = icon === null && tab.image !== undefined
  const shownIcon = icon ?? (pictured ? '' : (tab.icon ?? ''))
  // Opened on the icon (the menu's "Changer l’icône…"), the focus starts on the icon in use, or the first one.
  const iconFocus = focus === 'icon' ? (TAB_EMOJIS.includes(shownIcon) ? shownIcon : TAB_EMOJIS[0]) : null
  // The picture is taken at once, as a space's is: the dialog belongs to the main process, which gives the tab the stored copy (`tab/image`).
  const pickPicture = () => {
    setPicking(true)
    setPictureMessage('')
    void pictureNote(act.spaceImage({ op: 'pick-tab', tabId: tab.id }), t('space-image-picker.l-image-n-a-pas-pu-etre-importee'))
      .then((message) => {
        setPictureMessage(message)
        // The picture now stands for the tab: an emoji clicked before it is not saved over it.
        if (!message) setIcon(null)
      })
      .finally(() => setPicking(false))
  }
  /** The name and the icon, as chosen here. */
  const keep = () => {
    if (name !== null) void act.dispatch({ type: 'tab/rename', id: tab.id, title: name })
    // An emoji, or the site's icon taken back, also takes the picture away (`tab/icon`).
    if (icon !== null && (icon !== (tab.icon ?? '') || tab.image !== undefined)) void act.dispatch({ type: 'tab/icon', id: tab.id, icon })
  }
  const save = () => {
    keep()
    act.closeOverlay()
  }

  return (
    <Sheet
      className="tab-editor"
      title={t('manage-panels.modifier-l-onglet')}
      context={tab.title}
      glyph={<TabGlyph />}
      hue={hue}
      anchor={anchor}
      side="right"
      onCancel={() => act.closeOverlay()}
      primary={{ label: t('templates.enregistrer') }}
      onSubmit={save}
      // Offered only when there is something to take back: a greyed link read as a faded one.
      footStart={
        shownIcon || pictured ? (
          <button type="button" className="tk-btn quiet tab-editor-reset" onClick={() => setIcon('')}>
            {t('manage-panels.reprendre-l-icone-du-site')}
          </button>
        ) : undefined
      }
    >
      <SheetField label={t('templates.nom')} help={t('manage-panels.laissez-vide-pour-reprendre-le-titre-de-la-page')}>
        {(field) => <input className="tk-field" {...field} value={name ?? tab.customTitle ?? ''} placeholder={tab.title} data-autofocus={focus === 'name' ? '' : undefined} onChange={(e) => setName(e.target.value)} />}
      </SheetField>
      {/* The name and the icon only (design handoff § 9): the address is changed in the address bar, and « Nommer la fenêtre », « Code QR », « Traduire » and
          « Dossier en direct » are no longer buttons of this editor; each has its own entry (the menu of the window, the web tools, the translation popover,
          the live folders). */}
      <div className="sh-field" role="radiogroup" onKeyDown={radioGroupKeys} aria-label={t('manage-panels.icone-de-l-onglet')}>
        <span className="tab-editor-icon-head">
          {t('settings.pane-icon')}
          <button type="button" className="tk-btn quiet small" aria-expanded={allEmojis} onClick={() => setAllEmojis(!allEmojis)}>
            {t('space-create.tous-les-emojis')}
          </button>
        </span>
        {allEmojis ? (
          // The whole catalogue, with its search and the recent ones: the picker of the icon of a folder, which takes an emoji and nothing else.
          <IconPicker emojiOnly choice={emojiOnlyChoice(shownIcon)} onChange={(next) => setIcon(next.emoji)} />
        ) : (
          <div className="emoji-grid">
            {TAB_EMOJIS.map((emoji) => (
              <button key={emoji} type="button" role="radio" aria-checked={emoji === shownIcon} data-autofocus={emoji === iconFocus ? '' : undefined} className={`emoji ${emoji === shownIcon ? 'current' : ''}`} onClick={() => setIcon(emoji)}>
                {emoji}
              </button>
            ))}
          </div>
        )}
        {/* A picture of the user's own, in place of an emoji: shown here while it stands for the tab. A private tab is written nowhere, so it keeps none. */}
        <div className="tab-editor-picture">
          {pictured && (
            <span className="tab-editor-picture-shown" role="img" aria-label={t('manage-panels.image-choisie')}>
              <TabMark tab={tab} />
            </span>
          )}
          <button type="button" className="tk-btn quiet" disabled={picking || tab.private === true} onClick={pickPicture}>
            {t('manage-panels.choisir-une-image')}
          </button>
        </div>
        {pictureMessage && (
          <p className="sh-error" role="alert">
            {pictureMessage}
          </p>
        )}
      </div>
    </Sheet>
  )
}

import { t, tp } from '@shared/i18n'
import { SPACE_ROW_KEYS } from '@shared/keybindings'
