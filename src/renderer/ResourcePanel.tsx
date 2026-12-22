// The ring of the resources at the foot of the sidebar and the panel of glass that slides up from it (shared/resources.ts, the function
// `resource-gauge`). Off, nothing of it is mounted. Closed, the ring only draws what the snapshot carries: no timer,
// no listener, no request. Open, the main process sends its figures every 2 s (one measure for every panel open, in any window), and Escape, a
// press outside it or the window losing the focus closes it.

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { t, tp } from '@shared/i18n'
import { stepProcessRow } from '@shared/processes'
import {
  RELEASE_MEASURE_MS,
  RELEASE_UNDO_MS,
  formatMemory,
  formatProcessor,
  gaugeLevel,
  gaugeLevelName,
  gaugeTip,
  hasMoreTabs,
  heldReport,
  measuredGain,
  othersGpuLine, othersTabsLine,
  othersHint,
  releaseFigures,
  releaseLevelHint,
  releaseLevelName,
  releaseNotice,
  releaseSitesWarning,
  rowAddress,
  resourceActionDone,
  undoNotice,
  viewOf,
  type MemoryGauge,
  type ReleasePreview,
  type ResourceAction,
  type ResourceActionReply,
  type ResourceReport,
  type ResourceSort,
  type ResourceTab,
  type ResourceView
} from '@shared/resources'
import { RELEASE_LEVELS, type ReleaseLevel } from '@shared/sleep'
import { DEFAULT_SECTIONS, allFolded, setAllSections, toggleDetails, toggleSection, warningShown, type ResourceSection, type ResourceSections } from '@shared/resource-sections'
import { platformOf, revealLabel, type PlatformId } from '@shared/platform'
import { api, useSnapshot } from './api'
import { Button, IconButton, Segmented } from './ui/controls'
import { dismissRelease, patchRelease, releaseMemory, startRelease, subscribeRelease } from './resource-release-memory'
import { useSystemReducedMotion } from './reduced-motion'
import { sectionsMemory, subscribeSections, updateSections } from './resource-sections-memory'
import { Favicon } from './SidebarRows'
import { ChevronGlyph, CloseGlyph, MoonGlyph } from './sidebar-icons'
import './resource-panel.css'

/** How long the panel takes to go (`rp-out` in resource-panel.css): it leaves the page once it has. */
export const PANEL_CLOSE_MS = 140
const PANEL_ID = 'resource-panel'
/** The ranking the person chose last, kept while the window lives (a panel closed and opened again starts from it). */
let rememberedSort: ResourceSort = 'memory'
/** Whether the person opened the longer list (« Voir plus »), kept the same way. */
let rememberedMore = false
const ROWS_ID = 'resource-panel-rows'
const TABS_BODY_ID = 'rp-tabs-body'
const OTHERS_BODY_ID = 'rp-others-body'
const RELEASE_BODY_ID = 'rp-release-body'
const DETAILS_ID = 'rp-release-details'

export interface FooterResourcesProps {
  /** Setting `resourceGauge`. */
  enabled: boolean
  /** What the snapshot carries (absent before the first reading). */
  gauge: MemoryGauge | undefined
  /** The sidebar is on screen: the floating copy is not while it is slid away, and a panel left open there closes. */
  shown: boolean
  /** Setting `forceReduceMotion`, added to what the system asks for. */
  forceReduceMotion: boolean
}

/** The ring, and its panel while it is open. With the setting off, nothing. */
export function FooterResources(props: FooterResourcesProps) {
  if (!props.enabled) return null
  return <ResourceGauge gauge={props.gauge} shown={props.shown} forceReduceMotion={props.forceReduceMotion} />
}

type Phase = 'closed' | 'open' | 'closing'

function ResourceGauge({ gauge, shown, forceReduceMotion }: Omit<FooterResourcesProps, 'enabled'>) {
  const [phase, setPhase] = useState<Phase>('closed')
  const group = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const reduced = useRef(false)
  reduced.current = useSystemReducedMotion() || forceReduceMotion
  /** The panel goes: with its animation, or at once when less motion is asked for. `refocus`: the focus comes back to the ring (Escape). */
  const close = (refocus = false): void => {
    setPhase((now) => (now !== 'open' ? now : reduced.current ? 'closed' : 'closing'))
    if (refocus) button.current?.focus()
  }
  useEffect(() => {
    if (phase !== 'closing') return
    const timer = setTimeout(() => setPhase('closed'), PANEL_CLOSE_MS)
    return () => clearTimeout(timer)
  }, [phase])
  useEffect(() => {
    if (!shown) setPhase('closed')
  }, [shown])
  // Only while it is open: a press outside it, or the window losing the focus (a click on the page, another window), closes it.
  useEffect(() => {
    if (phase !== 'open') return
    const outside = (event: PointerEvent): void => {
      if (!group.current?.contains(event.target as Node)) close()
    }
    const blur = (): void => close()
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('blur', blur)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('blur', blur)
    }
  }, [phase])
  const open = phase === 'open'
  const tip = gaugeTip(gauge)
  return (
    <div className="rg-group" ref={group}>
      <button
        ref={button}
        type="button"
        className={`footer-side rg-gauge ${gauge ? gaugeLevel(gauge) : ''} ${open ? 'open' : ''}`}
        data-tip={open ? undefined : tip}
        aria-label={tip}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={phase === 'closed' ? undefined : PANEL_ID}
        style={{ '--p': gauge?.percent ?? 0 } as CSSProperties}
        onClick={() => (open ? close() : setPhase('open'))}
      >
        <span className="rg-ring" aria-hidden="true" />
      </button>
      {phase !== 'closed' && <ResourcePanel closing={phase === 'closing'} onClose={close} />}
    </div>
  )
}

/** The button of a row that has the focus: the row itself (it shows the tab), ☾ or ✕. */
type Column = 0 | 1 | 2

/** Asks the main process; a request that fails is said in the console (the panel stays as it is, the next figures tell the truth). */
export function ask(action: ResourceAction): Promise<ResourceActionReply> {
  return api()
    .resourceAction(action)
    .catch((error: unknown) => {
      console.warn(`[resources] the action ${action.kind} of the panel failed:`, error instanceof Error ? error.message : String(error))
      return null
    })
}

export function ResourcePanel({ closing, onClose }: { closing: boolean; onClose: (refocus?: boolean) => void }) {
  const [report, setReport] = useState<ResourceReport | null>(null)
  const [notice, setNotice] = useState('')
  const [sort, setSortState] = useState<ResourceSort>(rememberedSort)
  const setSort = (next: ResourceSort): void => {
    rememberedSort = next
    setSortState(next)
  }
  const [more, setMoreState] = useState(rememberedMore)
  const setMore = (next: boolean): void => {
    rememberedMore = next
    setMoreState(next)
  }
  // « Libérer maintenant »: the strength that runs (its buttons wait meanwhile), and the last run, which « Annuler » can still take back. Kept outside the
  // panel (resource-release-memory.ts): a run goes on when the panel is closed, and the sentence that says how it ended is there when it opens again.
  const { running, done, failed: runFailed } = useSyncExternalStore(subscribeRelease, releaseMemory)
  // Which blocks are folded: kept outside the panel too (resource-sections-memory.ts), so that it opens as it was left.
  const sections = useSyncExternalStore(subscribeSections, sectionsMemory)
  const latest = useRef<ResourceReport | null>(null)
  // Whether the last « Enregistrer un relevé » was written; said for as long as the panel is open.
  const [saved, setSaved] = useState<boolean | null>(null)
  const snapshot = useSnapshot()
  const save = (kind: 'save-state' | 'save-state-elsewhere'): void => {
    setSaved(null)
    void ask({ kind }).then((reply) => {
      if (reply && 'saved' in reply) setSaved(reply.saved)
    })
  }
  const panel = useRef<HTMLDivElement>(null)
  // A row that went (put to sleep, closed) gives the focus to the row that takes its place, once the figures without it come.
  const refocus = useRef<{ tabId: string; row: number; column: Column } | null>(null)
  // While the pointer is on the rows they keep their places (`heldReport`): the figures come every 2 s, sorted, and a row must not change under a press.
  const held = useRef(false)
  const acted = useRef(new Set<string>())
  const hold = (on: boolean): void => {
    held.current = on
    if (!on) acted.current.clear()
  }
  // A space that locks takes its tabs off the figures, but the rows held under the pointer would keep their names and addresses: the panel is emptied
  // and waits for the next figures.
  const lockedSpaces = snapshot?.lock?.lockedSpaces.join('\n') ?? ''
  useEffect(() => {
    if (panel.current?.contains(document.activeElement)) panel.current.focus()
    setReport(null)
  }, [lockedSpaces])
  useEffect(() => {
    const act = api()
    const off = act.onResources((next) => setReport((shown) => (held.current ? heldReport(shown, next, acted.current) : next)))
    act.resourcePanel(true)
    panel.current?.focus()
    return () => {
      off()
      act.resourcePanel(false)
    }
  }, [])
  const cell = (row: number, column: Column): HTMLElement | null | undefined => panel.current?.querySelector<HTMLElement>(`[data-row="${row}"] [data-col="${column}"]`)
  useEffect(() => {
    const wanted = refocus.current
    const shown = report ? viewOf(report, sort, more).tabs : []
    if (!wanted || !report || shown.some((tab) => tab.tabId === wanted.tabId)) return
    refocus.current = null
    const rows = shown.length
    ;(rows === 0 ? panel.current?.querySelector<HTMLElement>('.rp-level:not(:disabled), [data-action="resources-task-manager"]') : cell(Math.min(wanted.row, rows - 1), wanted.column))?.focus()
  }, [report, sort, more])

  latest.current = report
  // What the run really freed is measured a few seconds after it (the processes need a moment to go); « Annuler » is offered for a while. Both count from
  // the moment the run ended, so a panel opened later neither measures a figure that has nothing to do with the run nor offers « Annuler » for longer.
  const ran = done?.outcome
  const ranAt = done?.at ?? 0
  useEffect(() => {
    if (!ran || ran.slept === 0) return
    const elapsed = Math.max(0, Date.now() - ranAt)
    const timers: Array<ReturnType<typeof setTimeout>> = []
    const measure = (): void => {
      const before = releaseMemory().done?.before ?? null
      patchRelease(ran, { freedMb: before !== null && latest.current ? measuredGain(before, latest.current.memoryMb) : null })
    }
    if (elapsed < RELEASE_MEASURE_MS) timers.push(setTimeout(measure, RELEASE_MEASURE_MS - elapsed))
    if (elapsed >= RELEASE_UNDO_MS) patchRelease(ran, { undoable: false })
    else timers.push(setTimeout(() => patchRelease(ran, { undoable: false }), RELEASE_UNDO_MS - elapsed))
    return () => timers.forEach(clearTimeout)
  }, [ran, ranAt])
  const tabs = report ? viewOf(report, sort, more).tabs : []
  const keys = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    // The segmented control of the sort takes its own arrows.
    if (event.defaultPrevented) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      return onClose(true)
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
    const target = event.target as HTMLElement
    const at = target.closest<HTMLElement>('[data-row]')
    // Only the panel itself and its rows take these keys: on the other buttons they scroll, as in any list too long for its box.
    if (!at && target !== event.currentTarget) return
    const from = at ? Number(at.dataset['row']) : null
    const to = stepProcessRow(tabs.map((_, index) => index), from, event.key)
    // At an end of the list there is no row further: the key stays the browser's, which scrolls to what is above or below the rows.
    if (to === null || to === from) return
    event.preventDefault()
    cell(to, from === null ? 0 : (Number(target.dataset['col'] ?? 0) as Column))?.focus()
  }
  /**
   * ☾ and ✕ of a row. What was done is said once the main process answered that it was: said at the click, a screen reader heard « Onglet mis
   * en veille » for a tab that was refused or a request that was lost. A tab left as it is keeps its row, and nothing waits for it to go.
   */
  const actOn = (tab: ResourceTab, row: number, column: 1 | 2, kind: 'sleep' | 'close', said: string, refused: string): void => {
    refocus.current = { tabId: tab.tabId, row, column }
    acted.current.add(tab.tabId)
    setNotice('')
    dismissRelease()
    void ask({ kind, tabId: tab.tabId }).then((reply) => {
      if (resourceActionDone(reply)) return setNotice(said)
      if (refocus.current?.tabId === tab.tabId) refocus.current = null
      acted.current.delete(tab.tabId)
      setNotice(refused)
    })
  }
  const sleep = (tab: ResourceTab, row: number): void => actOn(tab, row, 1, 'sleep', t('taskmanager.onglet-mis-en-veille'), t('resources.veille-impossible'))
  // The rule of the sidebar's cross: an awake pinned tab is put back on its anchor and stays pinned.
  const close = (tab: ResourceTab, row: number): void => actOn(tab, row, 2, 'close', tab.pinned ? t('taskmanager.onglet-epingle-ferme') : t('taskmanager.onglet-ferme'), t('resources.fermeture-impossible'))
  /**
   * « Mettre en veille ces N onglets » (board B11): the tabs of the rows, one after the other, each through the request of its ☾, so the main
   * process refuses the same ones (a text not sent, a page that asks to stay). The sentence counts what it answered.
   */
  const [batch, setBatch] = useState(false)
  const sleepShown = async (shown: ResourceTab[]): Promise<void> => {
    if (batch) return
    setBatch(true)
    setNotice('')
    dismissRelease()
    let slept = 0
    for (const tab of shown) {
      acted.current.add(tab.tabId)
      if (resourceActionDone(await ask({ kind: 'sleep', tabId: tab.tabId }))) slept += 1
      else acted.current.delete(tab.tabId)
    }
    const awake = shown.length - slept
    setNotice([slept > 0 ? tp('resources.lot-en-veille', slept) : '', awake > 0 ? tp('resources.lot-eveilles', awake) : ''].filter(Boolean).join(' '))
    setBatch(false)
  }
  const show = (tab: ResourceTab): void => {
    void ask({ kind: 'show', tabId: tab.tabId })
    onClose()
  }
  /** One run at a time: the buttons wait, and a second click is ignored. Closing the panel does not stop the run (the main process finishes it). */
  const release = (preview: ReleasePreview): void => {
    if (running) return
    setNotice('')
    startRelease(preview, latest.current?.memoryMb ?? null, ask)
  }
  /** « Annuler »: the tabs of the last run load again from their address, in the background. */
  const undo = (): void => {
    dismissRelease()
    void ask({ kind: 'undo-level' }).then((reply) => setNotice(reply && 'woken' in reply ? undoNotice(reply.woken) : t('resources.annulation-impossible')))
  }
  return (
    <div id={PANEL_ID} ref={panel} className={`lu rp-panel ${closing ? 'closing' : ''}`} role="dialog" aria-label={t('resources.ressources')} tabIndex={-1} onKeyDown={keys}>
      <ResourcePanelBody
        report={report}
        sort={sort}
        onSort={setSort}
        more={more}
        onMore={setMore}
        sections={sections}
        onSections={updateSections}
        notice={done ? releaseNotice(done.outcome, done.freedMb) : running ? tp('resources.liberer-en-cours', running.count) : runFailed ? t('resources.liberer-impossible') : notice}
        onShow={show}
        onSleep={sleep}
        onClose={close}
        running={running}
        undoable={done?.undoable === true}
        onDismiss={done ? dismissRelease : undefined}
        onRelease={release}
        onUndo={undo}
        onHold={hold}
        batch={batch}
        onSleepShown={(shown) => void sleepShown(shown)}
        onSaveState={() => save('save-state')}
        saved={saved}
        platform={platformOf(snapshot?.platform ?? 'darwin')}
        onSaveElsewhere={() => save('save-state-elsewhere')}
        onRevealState={() => void ask({ kind: 'reveal-state' })}
        onTaskManager={() => {
          void ask({ kind: 'task-manager' })
          onClose()
        }}
      />
    </div>
  )
}

export interface ResourcePanelBodyProps {
  /** Null until the first figures come. */
  report: ResourceReport | null
  /** The ranking of the rows, and the way to change it. */
  sort?: ResourceSort
  onSort?(sort: ResourceSort): void
  /** The longer list (up to ten rows) is shown, and the way to change it. */
  more?: boolean
  onMore?(more: boolean): void
  /** Which blocks are folded away, and the way to change it (absent: every block is open and nothing can be folded). */
  sections?: ResourceSections
  onSections?(change: (now: ResourceSections) => ResourceSections): void
  /** What the last button did. */
  notice: string
  onShow(tab: ResourceTab): void
  onSleep(tab: ResourceTab, row: number): void
  onClose(tab: ResourceTab, row: number): void
  /** The strength that runs, or null: its buttons wait. */
  running?: { level: ReleaseLevel; count: number } | null
  /** « Annuler » is offered (the last run freed tabs a short while ago). */
  undoable?: boolean
  /** The run's sentence can be closed (it stays until it is, or until a new run replaces it). */
  onDismiss?(): void
  onRelease(preview: ReleasePreview): void
  onUndo?(): void
  onTaskManager(): void
  /** « Enregistrer un relevé » (absent: no button). */
  onSaveState?(): void
  /** How the last save ended, or null. */
  saved?: boolean | null
  onSaveElsewhere?(): void
  onRevealState?(): void
  platform?: PlatformId
  /** Puts the tabs of the rows to sleep, all of them; `batch` while it runs. */
  onSleepShown?(tabs: ResourceTab[]): void
  batch?: boolean
  /** The pointer comes on the rows, or leaves them: while it is there, the rows keep their places. */
  onHold?(held: boolean): void
}

/** What the panel draws from its figures: the totals, the share of the Mac's memory, the heaviest tabs, the notice and the two buttons of the foot. */
export function ResourcePanelBody({ report, sort = 'memory', onSort, more = false, onMore, sections = DEFAULT_SECTIONS, onSections, notice, running = null, undoable = false, onDismiss, onShow, onSleep, onClose, onRelease, onUndo, onTaskManager, onSaveState, saved = null, onSaveElsewhere, onRevealState, platform = 'darwin', onSleepShown, batch = false, onHold }: ResourcePanelBodyProps) {
  const view = report ? viewOf(report, sort, more) : null
  const tabs = view?.tabs ?? []
  return (
    <>
      {/* The share of the computer's memory as a ring, then in words with its level: the colour is never the only signal (board B11). */}
      {report ? (
        <div className="rp-head">
          <span className={`rp-gauge-ring ${gaugeLevel(report.gauge)}`} role="meter" aria-label={t('resources.part-de-la-memoire-du-mac')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={report.gauge.percent} style={{ '--p': report.gauge.percent } as CSSProperties} />
          <span className="rp-head-text">
            <b>{t('resources.utilise', { percent: report.gauge.percent })}</b>
            <span>
              {t('resources.sur-total', { memory: formatMemory(report.memoryMb), total: formatMemory(report.gauge.totalMb) })} · {gaugeLevelName(gaugeLevel(report.gauge))}
            </span>
            <span>{t('resources.du-processeur', { cpu: formatProcessor(report.cpu) })}</span>
          </span>
        </div>
      ) : (
        <div className="rp-head">
          <b>{t('resources.ressources')}</b>
        </div>
      )}
      {report && onSort && (
        <div className="rp-sortbar">
          <SortToggle sort={sort} onSort={onSort} />
          {onSections && (
            <FoldAllButton folded={allFolded(sections)} onClick={() => onSections((now) => setAllSections(now, allFolded(now)))} />
          )}
        </div>
      )}
      {!report ? (
        <p className="rp-empty">{t('resources.mesure')}</p>
      ) : (
        <section className="rp-section">
          <SectionTitle
            section="tabs"
            bodyId={TABS_BODY_ID}
            title={t('resources.onglets-titre')}
            open={sections.open.tabs}
            onToggle={onSections}
            aside={sections.open.tabs ? undefined : tp('resources.onglets-resume', tabs.length, { memory: formatMemory(tabs.reduce((total, tab) => total + tab.memoryMb, 0)) })}
          />
          <div id={TABS_BODY_ID} hidden={!sections.open.tabs}>
            {sections.open.tabs && (
              <>
                {tabs.length === 0 ? (
                  <p className="rp-empty">{t('resources.aucun-onglet-eveille')}</p>
                ) : (
                  <ul id={ROWS_ID} className="rp-rows" aria-label={sort === 'cpu' ? t('resources.onglets-qui-utilisent-le-plus-le-processeur') : t('resources.onglets-qui-consomment-le-plus')} onPointerEnter={() => onHold?.(true)} onPointerLeave={() => onHold?.(false)}>
                    {tabs.map((tab, row) => (
                      <ResourceRow key={tab.tabId} tab={tab} row={row} onShow={() => onShow(tab)} onSleep={() => onSleep(tab, row)} onClose={() => onClose(tab, row)} />
                    ))}
                  </ul>
                )}
                {onMore && (more || hasMoreTabs(report)) && <MoreToggle more={more} hidden={view ? Math.max(0, report.more.tabs.length - report.tabs.length) : 0} onMore={onMore} />}
                {onSleepShown && tabs.length > 0 && (
                  <Button dataAction="resources-sleep-shown" disabled={batch} onClick={() => onSleepShown(tabs)}>
                    {tp('resources.veille-de-ces', tabs.length)}
                  </Button>
                )}
              </>
            )}
          </div>
        </section>
      )}
      {view && <OtherRow others={view.others} open={sections.open.others} onToggle={onSections ? () => onSections((now) => toggleSection(now, 'others')) : undefined} />}
      <ReleaseLevels
        levels={report?.levels ?? null}
        running={running}
        onRelease={onRelease}
        open={sections.open.release}
        details={sections.details}
        onToggle={onSections ? () => onSections((now) => toggleSection(now, 'release')) : undefined}
        onDetails={onSections ? () => onSections(toggleDetails) : undefined}
      />
      <div className="rp-result">
        <p className="rp-notice" role="status" aria-live="polite">
          {notice}
        </p>
        {undoable && (
          <Button dataAction="resources-undo" title={t('resources.annuler-hint')} onClick={onUndo}>
            {t('resources.annuler')}
          </Button>
        )}
        {onDismiss && <IconButton icon="close" dataAction="resources-dismiss" label={t('resources.masquer-resultat')} onClick={onDismiss} />}
      </div>
      {onSaveState && (
        <div className="rp-saved" role="status" aria-live="polite">
          {saved === true && (
            <>
              <span>{t('resources.releve-enregistre')}</span>
              <Button variant="text" dataAction="resources-reveal-state" onClick={onRevealState}>
                {revealLabel(platform)}
              </Button>
            </>
          )}
          {saved === false && (
            <>
              <span>{t('resources.releve-impossible')}</span>
              <Button variant="text" dataAction="resources-save-elsewhere" onClick={onSaveElsewhere}>
                {t('resources.releve-autre-dossier')}
              </Button>
            </>
          )}
        </div>
      )}
      <div className="rp-foot">
        {onSaveState && (
          <Button variant="text" dataAction="resources-save-state" disabled={!report} onClick={onSaveState}>
            {t('resources.enregistrer-etat')}
          </Button>
        )}
        {onSaveState && <p className="rp-state-note">{t('resources.enregistrer-etat-detail')}</p>}
        <Button variant="text" dataAction="resources-task-manager" onClick={onTaskManager}>
          {t('resources.gestionnaire-complet')}
        </Button>
      </div>
    </>
  )
}

/** The title of a block that can be folded: a button with a chevron, so that the keyboard (Enter, Space) and a screen reader get the state from `aria-expanded`. */
function SectionTitle({ section, bodyId, title, open, onToggle, aside }: { section: ResourceSection; bodyId: string; title: string; open: boolean; onToggle: ResourcePanelBodyProps['onSections']; aside?: string | undefined }) {
  return (
    <h3 className="rp-section-title">
      <button type="button" className="rp-fold" data-section={section} aria-expanded={open} aria-controls={bodyId} disabled={!onToggle} onClick={() => onToggle?.((now) => toggleSection(now, section))}>
        <ChevronGlyph folded={!open} />
        <span className="rp-fold-name">{title}</span>
        {aside && <span className="rp-fold-aside">{aside}</span>}
      </button>
    </h3>
  )
}

/** « Trier par: Mémoire | Processeur »: two buttons, the one pressed is the ranking of the rows. */
export function SortToggle({ sort, onSort }: { sort: ResourceSort; onSort(sort: ResourceSort): void }) {
  return (
    <div className="rp-sort">
      <Segmented
        label={t('resources.trier-par')}
        value={sort}
        onChange={onSort}
        options={[{ value: 'memory', label: t('resources.tri-memoire') }, { value: 'cpu', label: t('resources.tri-processeur') }]}
      />
    </div>
  )
}

/** « Voir plus / Voir moins »: the list goes from five rows to ten, so that the tabs that use the processor below the first five are named. */
export function MoreToggle({ more, hidden, onMore }: { more: boolean; hidden: number; onMore(more: boolean): void }) {
  return (
    <button type="button" className="rp-more" aria-expanded={more} aria-controls={ROWS_ID} onClick={() => onMore(!more)}>
      {more ? t('resources.voir-moins') : tp('resources.voir-plus', hidden)}
    </button>
  )
}

/**
 * What the rows leave out: the graphic process, the interface of the windows, the extensions and the tabs that are not listed, so that the rows add up to the
 * figures of the head. The graphic process, which decodes the video behind a space, is named on its own line.
 */
export function OtherRow({ others, open = true, onToggle }: { others: ResourceView['others']; open?: boolean; onToggle?: (() => void) | undefined }) {
  const gpu = othersGpuLine(others)
  const tabs = othersTabsLine(others)
  return (
    <div className="rp-others" data-testid="rp-others">
      <span className="rp-icon" aria-hidden="true" />
      <span className="rp-text">
        <button type="button" className="rp-fold" data-section="others" aria-expanded={open} aria-controls={OTHERS_BODY_ID} disabled={!onToggle} onClick={onToggle}>
          <ChevronGlyph folded={!open} />
          <span className="rp-name">{t('resources.autres-processus')}</span>
        </button>
        <span id={OTHERS_BODY_ID} className="rp-sub-group" hidden={!open}>
          <span className="rp-sub">{othersHint(others)}</span>
          {tabs && <span className="rp-sub">{tabs}</span>}
          {gpu && <span className="rp-sub">{gpu}</span>}
        </span>
      </span>
      <span className="rp-num">
        <span>{formatMemory(others.memoryMb)}</span>
        <span>{formatProcessor(others.cpu)}</span>
      </span>
    </div>
  )
}

const WARN_ID = 'rp-release-warn'

/**
 * « Libérer maintenant »: the three strengths one under the other, each with what it takes (the tabs, and the memory of the processes that would go),
 * as the panel measured it; the warning of the strongest one stays on screen, not only on a hover. A strength with nothing to take is greyed; while a
 * run goes the buttons are `aria-disabled` rather than `disabled`, so that the one that was pressed keeps the keyboard focus.
 */
export function ReleaseLevels({ levels, running, onRelease, open = true, details = false, onToggle, onDetails }: { levels: readonly ReleasePreview[] | null; running: { level: ReleaseLevel } | null; onRelease(preview: ReleasePreview): void; open?: boolean; details?: boolean; onToggle?: (() => void) | undefined; onDetails?: (() => void) | undefined }) {
  // The pointer or the focus is on « Fort »: its warning shows then, even with « Détails » closed (it is about what the click is going to do). The two
  // are kept apart, so that leaving with the pointer does not hide the warning of a button that still has the keyboard focus (and the reverse).
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const engaged = hovered || focused
  const high = levels?.find((preview) => preview.level === 'high')
  const warning = high ? releaseSitesWarning(high) : null
  const nothing = levels !== null && levels.every((preview) => preview.count === 0)
  // The strong button goes away with the body when the section folds, and a button that unmounts sends no blur nor leave: forget both here.
  useEffect(() => {
    if (!open) {
      setHovered(false)
      setFocused(false)
    }
  }, [open])
  const warnVisible = warningShown({ details, engaged, running: running?.level === 'high' })
  return (
    <section className="rp-release" aria-labelledby="rp-release-title" aria-busy={running !== null}>
      <h3 id="rp-release-title" className="rp-release-title">
        <button type="button" className="rp-fold" data-section="release" aria-expanded={open} aria-controls={RELEASE_BODY_ID} disabled={!onToggle} onClick={onToggle}>
          <ChevronGlyph folded={!open} />
          <span className="rp-fold-name">{t('resources.liberer-titre')}</span>
        </button>
      </h3>
      <div id={RELEASE_BODY_ID} hidden={!open}>
        {open && (
          <>
            <div className="rp-levels" role="group" aria-labelledby="rp-release-title">
              {RELEASE_LEVELS.map((level) => {
                const preview = levels?.find((one) => one.level === level)
                const empty = preview === undefined || preview.count === 0
                const strong = level === 'high'
                return (
                  <button
                    key={level}
                    type="button"
                    className={`rp-level ${running?.level === level ? 'running' : ''}`}
                    data-level={level}
                    disabled={empty}
                    aria-disabled={running !== null || undefined}
                    aria-describedby={strong && warning ? WARN_ID : undefined}
                    onPointerEnter={strong ? () => setHovered(true) : undefined}
                    // A finger has no hover: its « leave » comes right after the lift and before the click, which would hide the warning at the moment of acting.
                    onPointerLeave={strong ? (event) => event.pointerType !== 'touch' && setHovered(false) : undefined}
                    onFocus={strong ? () => setFocused(true) : undefined}
                    onBlur={strong ? () => setFocused(false) : undefined}
                    onClick={() => preview && !running && onRelease(preview)}
                  >
                    <span className="rp-level-text">
                      <b>{releaseLevelName(level)}</b>
                      <span>{releaseLevelHint(level)}</span>
                    </span>
                    <span className="rp-level-figures">{preview ? releaseFigures(preview) : t('resources.mesure')}</span>
                  </button>
                )
              })}
            </div>
            {warning && (
              <p id={WARN_ID} className="rp-warn" hidden={!warnVisible}>
                {warning}
              </p>
            )}
            {nothing && <p className="rp-empty">{t('resources.rien-a-endormir')}</p>}
            <button type="button" className="rp-details" aria-expanded={details} aria-controls={DETAILS_ID} disabled={!onDetails} onClick={onDetails}>
              {t('resources.details')}
            </button>
            <p id={DETAILS_ID} className="rp-protected" hidden={!details}>
              {t('resources.liberer-protege')}
            </p>
          </>
        )}
      </div>
    </section>
  )
}

/** The quiet button of the sort line: two chevrons that close in (fold all) or open out (unfold all); the words are its name and its tooltip. */
function FoldAllButton({ folded, onClick }: { folded: boolean; onClick(): void }) {
  const label = folded ? t('resources.tout-deplier') : t('resources.tout-replier')
  return (
    <button type="button" className="rp-foldall" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {folded ? <path d="m4 3.5 4 3.5 4-3.5M4 9l4 3.5L12 9" /> : <path d="m4 7 4-3.5L12 7M4 12.5 8 9l4 3.5" />}
      </svg>
    </button>
  )
}

/** One tab: its icon, its name, its host under it (and where it is, when it is elsewhere), its figures, then ☾ and ✕ that show on hover or focus. */
export function ResourceRow({ tab, row, onShow, onSleep, onClose }: { tab: ResourceTab; row: number; onShow(): void; onSleep(): void; onClose(): void }) {
  const memory = formatMemory(tab.memoryMb)
  const cpu = formatProcessor(tab.cpu)
  const address = rowAddress(tab.url)
  // The host alone under the name; the whole address (site and path, never the query) is in the tooltip.
  const host = address.split('/')[0]
  const named = [t('resources.afficher-name', { name: tab.name }), memory, cpu, ...(tab.where ? [tab.where] : []), ...(address ? [address] : [])].join(' · ')
  return (
    <li className="rp-row" data-row={row}>
      <button type="button" className="rp-show" data-col={0} aria-label={named} title={tab.shared ? t('resources.processus-partage') : undefined} onClick={onShow}>
        <span className="rp-icon">{tab.icon ? <span className="favicon emoji-icon">{tab.icon}</span> : <Favicon tab={{ url: tab.url, title: tab.name, ...(tab.faviconUrl ? { faviconUrl: tab.faviconUrl } : {}) }} />}</span>
        <span className="rp-text">
          <span className="rp-line">
            <span className="rp-name">{tab.name}</span>
            {tab.where && <span className="rp-where">{tab.where}</span>}
          </span>
          {host && (
            <span className="rp-address" title={address}>
              {host}
            </span>
          )}
        </span>
        <span className="rp-num" aria-hidden="true">
          <span>{memory}</span>
          <span>{cpu}</span>
        </span>
      </button>
      <button type="button" className="rp-act" data-col={1} aria-label={t('resources.mettre-en-veille-name', { name: tab.name })} title={t('resources.mettre-en-veille-name', { name: tab.name })} onClick={onSleep}>
        <MoonGlyph />
      </button>
      <button type="button" className="rp-act" data-col={2} aria-label={tab.pinned ? t('resources.fermer-garder-epingle-name', { name: tab.name }) : t('resources.archiver-name', { name: tab.name })} title={tab.pinned ? t('resources.fermer-garder-epingle-name', { name: tab.name }) : t('resources.archiver-name', { name: tab.name })} onClick={onClose}>
        <CloseGlyph />
      </button>
    </li>
  )
}
