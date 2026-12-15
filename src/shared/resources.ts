// The memory and processor figures of the browser (the task manager reads them): the gauge ring and its panel are retired (card 1790), what stays
// is the pure measuring. The main process measures (shell/resource-watch.ts, Browser.resourceTabs).

import { hasDecimalComma, getLanguage, t } from './i18n'
import type { RawProcess } from './processes'
import { RELEASE_LEVELS, type ReleaseLevel, type ReleasePlan } from './sleep'

/** How often the figures of the panel are measured again: only while a panel is open, in any window (shell/resource-watch.ts). */
export const RESOURCE_REFRESH_MS = 2000
/** The most tabs the panel lists. */
export const RESOURCE_TABS_MAX = 5
/** The most tabs the panel lists once the person asked for more (« Voir plus »): the processor of the tabs below the first five stops hiding in « Autres processus ». */
export const RESOURCE_TABS_MORE_MAX = 10
/** From this share of the Mac's memory (in %) the ring turns amber. */
export const GAUGE_WARN_PERCENT = 50
/** `kern.memorystatus_vm_pressure_level` says 1 (normal), 2 (warning) or 4 (critical): from 2 the ring turns amber. */
export const PRESSURE_WARN_LEVEL = 2
/**
 * The longest « Libérer maintenant » waits for one step of one tab (the page's answer about what it holds, then, in a second pass, its close): after it the
 * tab is counted among the ones that were too slow, and the run goes on. Above what the engine itself gives a page (3 s to answer, 5 s to answer a close),
 * so that only a machine too busy to get to the page at all trips it: a busy Mac answers in seconds, not in three.
 */
export const RELEASE_TAB_MS = 9000
/** How many tabs « Libérer maintenant » asks (then closes) at once: the waits overlap, but a Mac that is already short of processor is not asked for dozens of pages together. */
export const RELEASE_PARALLEL = 4

/** What the ring at the foot of the sidebar shows. Rounded to what it says, so that a smaller change publishes nothing. */
export interface MemoryGauge {
  /** The memory every process of the browser holds, in MB, to the nearest 100 MB. */
  memoryMb: number
  /** The memory of the Mac (os.totalmem), in MB. */
  totalMb: number
  /** The share of the Mac's memory the browser holds, in whole percent (0 to 100). */
  percent: number
  /** macOS says memory is short (`kern.memorystatus_vm_pressure_level` at 2 or more). */
  pressure: boolean
  /** The ring is amber: past the threshold, or under pressure. */
  warn: boolean
}

/** One awake tab of the panel, with the figures of the process of its page. */
export interface ResourceTab {
  tabId: string
  name: string
  url: string
  faviconUrl?: string
  /** The emoji the user gave the tab, shown in place of its favicon as in its row. */
  icon?: string
  pinned?: true
  /** Resident memory of the process, in MB. */
  memoryMb: number
  /** In % of one core, as the task manager counts it. */
  cpu: number
  /** Where the tab is, said only when it is not in the space this window shows: the name of its window, or its space. */
  where?: string
  /** Another tab renders in the same process: the figures are the process's. */
  shared?: true
}

/** What one strength of « Libérer maintenant » would do right now, as the panel previews it (« jusqu'à »: a page may still refuse when it is asked). */
export interface ReleasePreview {
  level: ReleaseLevel
  /** The tabs it would put to sleep. */
  count: number
  /** The memory it would free, in MB: the processes whose tabs all go to sleep, counted once (a process another tab still renders stays). */
  memoryMb: number
  /** The processor those processes use, in % of one core. */
  cpu: number
  /** How many of the tabs are on a site kept awake: they stop notifying until they wake. Only the strongest strength takes any. */
  siteTabs: number
}

/** How the panel ranks its tabs: by memory (the default) or by processor. */
export type ResourceSort = 'memory' | 'cpu'

/**
 * Every process the listed tabs do not account for: the graphic process, the interface of each window, the extensions, the network, the tabs that
 * did not make the list. With the rows it adds up to the totals of the head. A process shared by a listed tab is that tab's, so it is not counted here.
 */
export interface OtherProcesses {
  /** How many processes. */
  count: number
  memoryMb: number
  /** In % of one core. */
  cpu: number
  /** The graphic process alone, which is part of the above: it is the one that decodes and composes the videos behind the spaces. */
  gpuMemoryMb: number
  gpuCpu: number
}

/** The rows of the panel for one ranking, and what the rows leave out. */
export interface ResourceView {
  tabs: ResourceTab[]
  others: OtherProcesses
}

/** What the panel draws, sent every 2 s while it is open. */
export interface ResourceReport extends ResourceView {
  /** The memory and the processor of every process of the browser (the summary of the task manager). */
  memoryMb: number
  cpu: number
  gauge: MemoryGauge
  /** `tabs` (the heaviest awake tabs by memory, at most `RESOURCE_TABS_MAX`) and `others` are the ranking by memory; this is the ranking by processor. */
  byCpu: ResourceView
  /** The same two rankings with `RESOURCE_TABS_MORE_MAX` rows (« Voir plus »), each with the remainder of its own list. */
  more: ResourceView
  byCpuMore: ResourceView
  /** The three strengths of « Libérer maintenant », weakest first. */
  levels: ReleasePreview[]
}

/** The rows and the remainder of the ranking the person chose, with five rows or (`more`) up to ten. */
export function viewOf(report: ResourceReport, sort: ResourceSort, more = false): ResourceView {
  if (more) return sort === 'cpu' ? report.byCpuMore : report.more
  return sort === 'cpu' ? report.byCpu : { tabs: report.tabs, others: report.others }
}

/** A button of the panel, as the sidebar asks for it. */
export type ResourceAction = { kind: 'sleep' | 'close' | 'show'; tabId: string } | { kind: 'sleep-level'; level: ReleaseLevel } | { kind: 'undo-level' } | { kind: 'task-manager' }

/** How a run of « Libérer maintenant » ended: how many tabs went to sleep, and why the others stayed awake (by reason, never by title or address). */
export interface ReleaseOutcome {
  level: ReleaseLevel
  slept: number
  refused: {
    /** A field of the page holds text not sent. */
    unsent: number
    /** The page asked to confirm leaving. */
    confirm: number
    /** Anything else: a video in Picture in Picture, a page that did not answer, a tab shown or protected since the preview. */
    other: number
    /** The page (or its close) did not answer within `RELEASE_TAB_MS`: the tab was left as it was, and a close already asked may still go through (« Annuler » takes it too). */
    slow: number
  }
  /** Another run is going on: this request did nothing. */
  busy?: true
}

/**
 * The answer to an action: how a run of « Libérer maintenant » ended; how many tabs « Annuler » is waking; whether ☾ or ✕ of a row did what it asks
 * (a tab a lock hides, or one that is gone meanwhile, is refused: the panel must not say it was done); null for the others and for a request that
 * is refused whole.
 */
export type ResourceActionReply = { released: ReleaseOutcome } | { woken: number } | { done: boolean } | null

const TAB_ID_MAX = 256

/** The action the sidebar asked for, or null for anything else (the interface is not trusted: the main process reads it again here). */
export function parseResourceAction(raw: unknown): ResourceAction | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { kind, tabId } = raw as { kind?: unknown; tabId?: unknown }
  if (kind === 'undo-level' || kind === 'task-manager') return { kind }
  const { level } = raw as { level?: unknown }
  if (kind === 'sleep-level') return typeof level === 'string' && (RELEASE_LEVELS as readonly string[]).includes(level) ? { kind, level: level as ReleaseLevel } : null
  if ((kind === 'sleep' || kind === 'close' || kind === 'show') && typeof tabId === 'string' && tabId.length > 0 && tabId.length <= TAB_ID_MAX) return { kind, tabId }
  return null
}

/** The memory every process holds, in MB. */
export function memoryOf(raw: readonly Pick<RawProcess, 'memoryKb'>[]): number {
  return raw.reduce((sum, p) => sum + (Number.isFinite(p.memoryKb) && p.memoryKb > 0 ? p.memoryKb : 0), 0) / 1024
}

/** The processor every process uses together, in % of one core, to a tenth. */
export function cpuOf(raw: readonly Pick<RawProcess, 'cpu'>[]): number {
  return Math.round(raw.reduce((sum, p) => sum + (Number.isFinite(p.cpu) && p.cpu > 0 ? p.cpu : 0), 0) * 10) / 10
}

/** The ring for this memory (MB), this Mac (MB) and the pressure macOS gives (null: not read, or not macOS). */
export function memoryGauge(memoryMb: number, totalMb: number, pressureLevel: number | null): MemoryGauge {
  const held = Number.isFinite(memoryMb) && memoryMb > 0 ? memoryMb : 0
  const total = Number.isFinite(totalMb) && totalMb > 0 ? Math.round(totalMb) : 0
  const percent = total > 0 ? Math.min(100, Math.round((held / total) * 100)) : 0
  const pressure = pressureLevel !== null && Number.isFinite(pressureLevel) && pressureLevel >= PRESSURE_WARN_LEVEL
  return { memoryMb: Math.round(held / 100) * 100, totalMb: total, percent, pressure, warn: pressure || percent >= GAUGE_WARN_PERCENT }
}

/** Whether two rings show the same thing: only a change publishes the snapshot again. */
export function sameGauge(a: MemoryGauge | null, b: MemoryGauge | null): boolean {
  if (a === null || b === null) return a === b
  return a.memoryMb === b.memoryMb && a.totalMb === b.totalMb && a.percent === b.percent && a.pressure === b.pressure && a.warn === b.warn
}

/** The heaviest tabs first: by memory then the processor to break a tie, or by processor then memory; the name last; at most `max`. */
export function heaviestTabs(tabs: readonly ResourceTab[], max = RESOURCE_TABS_MAX, by: ResourceSort = 'memory'): ResourceTab[] {
  const first = (a: ResourceTab, b: ResourceTab): number => (by === 'cpu' ? b.cpu - a.cpu || b.memoryMb - a.memoryMb : b.memoryMb - a.memoryMb || b.cpu - a.cpu)
  return [...tabs].sort((a, b) => first(a, b) || a.name.localeCompare(b.name, getLanguage(), { sensitivity: 'base' })).slice(0, max)
}

/**
 * What the rows leave out: every process but those of the listed tabs (`listed`: their pids). Without it the head says 5,4 Go and the five rows
 * add up to 1,5 Go, and the graphic process, the first load of a window with a video behind it, is nowhere to be seen.
 */
export function otherProcesses(raw: readonly RawProcess[], listed: ReadonlySet<number>): OtherProcesses {
  const rest = raw.filter((process) => !listed.has(process.pid))
  const gpu = rest.filter((process) => process.type === 'GPU')
  return { count: rest.length, memoryMb: Math.round(memoryOf(rest)), cpu: cpuOf(rest), gpuMemoryMb: Math.round(memoryOf(gpu)), gpuCpu: cpuOf(gpu) }
}

/**
 * What each strength of « Libérer maintenant » would free: the memory and the processor of the processes whose tabs all go to sleep, each counted
 * once. `pages` is every live page of the group (a tab that stays awake, frozen or shown keeps its process alive, so it is listed too).
 */
export function releasePreviews(plans: Record<ReleaseLevel, ReleasePlan>, pages: ReadonlyArray<{ id: string; pid: number }>, raw: readonly RawProcess[]): ReleasePreview[] {
  const byPid = new Map(raw.filter((p) => p.type === 'Tab').map((p) => [p.pid, p]))
  const tabsOf = new Map<number, string[]>()
  for (const { id, pid } of pages) if (pid > 0) tabsOf.set(pid, [...(tabsOf.get(pid) ?? []), id])
  return RELEASE_LEVELS.map((level) => {
    const going = new Set(plans[level].ids)
    let memoryKb = 0
    let cpu = 0
    for (const [pid, ids] of tabsOf) {
      const process = byPid.get(pid)
      if (!process || !ids.every((id) => going.has(id))) continue
      memoryKb += Number.isFinite(process.memoryKb) && process.memoryKb > 0 ? process.memoryKb : 0
      cpu += Number.isFinite(process.cpu) && process.cpu > 0 ? process.cpu : 0
    }
    return { level, count: plans[level].ids.length, memoryMb: Math.round(memoryKb / 1024), cpu: Math.round(cpu * 10) / 10, siteTabs: plans[level].siteTabs }
  })
}

/**
 * What the panel is sent: the figures of every process, the ring, the heaviest of these awake tabs by memory and by processor (each with what its rows
 * leave out), and what each strength would free. `pids`: the process of each tab (a tab it does not name leaves its process among the others).
 */
export function resourceReport(raw: readonly RawProcess[], tabs: readonly ResourceTab[], levels: ReleasePreview[], gauge: MemoryGauge, pids: ReadonlyMap<string, number> = new Map()): ResourceReport {
  const view = (by: ResourceSort, max: number): ResourceView => {
    const listed = heaviestTabs(tabs, max, by)
    return { tabs: listed, others: otherProcesses(raw, new Set(listed.flatMap((tab) => pids.get(tab.tabId) ?? []))) }
  }
  return { memoryMb: Math.round(memoryOf(raw)), cpu: cpuOf(raw), gauge, ...view('memory', RESOURCE_TABS_MAX), byCpu: view('cpu', RESOURCE_TABS_MAX), more: view('memory', RESOURCE_TABS_MORE_MAX), byCpuMore: view('cpu', RESOURCE_TABS_MORE_MAX), levels }
}

/** A number with the decimal mark of the language of the interface; `whole` drops a decimal that is nought ("16" rather than "16,0"). */
function decimal(value: number, digits: number, whole = false): string {
  const fixed = value.toFixed(digits)
  const text = whole ? fixed.replace(/\.0+$/, '') : fixed
  return hasDecimalComma() ? text.replace('.', ',') : text
}

/** "584 Mo", "8,3 Go", "16 Go" (in English "584 MB", "8.3 GB", "16 GB"). */
export function formatMemory(memoryMb: number): string {
  const mb = Number.isFinite(memoryMb) && memoryMb > 0 ? memoryMb : 0
  return mb >= 1024 ? t('resources.go', { n: decimal(mb / 1024, 1, true) }) : t('taskmanager.mb-mo', { mb: Math.round(mb) })
}

/** "7,4 %" under 10, "33 %" from 10, "0 %" for nothing (in English "7.4%", "33%", "0%"). */
export function formatPercent(value: number): string {
  const n = Number.isFinite(value) && value > 0 ? value : 0
  return t('resources.pourcent', { n: n > 0 && n < 10 ? decimal(n, 1) : String(Math.round(n)) })
}

