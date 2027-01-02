// What every engine check (src/main/smoke*.ts) waits with: a pause, and a condition looked at again and again until it holds or the time is
// up (each suite used to have its own copy). Only the suites import it, so it lands in a smoke*.js chunk that the package leaves out
// (electron-builder.yml, test-code-split.test.ts). No Electron here.

import { execFileSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { win32 } from 'node:path'
import type { SidebarState } from '@shared/model'
import type { ElectronPage } from './engine/electron-page'
import { spacedWindowTitle } from '@shared/window-names'
import { defaultAcceleratorFor, PLATFORM_FACTS, platformOf, type PlatformFacts, type PlatformId } from '@shared/platform'

/** The part of the window a check needs to look at the card of a hovered tab, which is drawn in a view of its own beside the sidebar (renderer/tab-card.tsx). */
interface CardOwner {
  tabCard: { isOpen(): boolean } | null
  tabCardView: { current(): { webContents: { executeJavaScript(script: string): Promise<unknown> }; getBounds(): { x: number; y: number } } | null } | null
}

/** Looks at the card of a hovered tab: null while there is none. Its box is in the coordinates of the window; `text` is all it says, the bubble of its line and the names of its buttons included. */
export function tabCardProbe(browser: CardOwner) {
  const view = () => (browser.tabCard?.isOpen() ? (browser.tabCardView?.current() ?? null) : null)
  const evaluate = async <T>(script: string): Promise<T | null> => {
    const live = view()
    return live ? ((await live.webContents.executeJavaScript(script)) as T) : null
  }
  const box = async (): Promise<{ x: number; y: number; w: number; h: number; text: string } | null> => {
    const found = await evaluate<{ x: number; y: number; w: number; h: number; text: string } | null>(
      `(() => { const el = document.querySelector('.hover-card'); if (!el) return null; const r = el.getBoundingClientRect(); const said = [el.innerText, el.querySelector('.hover-card-line')?.title ?? '', ...[...el.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))]; return { x: r.x, y: r.y, w: r.width, h: r.height, text: said.filter(Boolean).join('\\n') } })()`
    )
    const at = view()?.getBounds()
    return found && at ? { ...found, x: found.x + at.x, y: found.y + at.y } : null
  }
  return { view, evaluate, box, text: async (): Promise<string> => (await box())?.text ?? '' }
}

/**
 * Starts a download as « Enregistrer… » of the menu of a page does. A bare `downloadURL` carries no click, and from the second one of a site the engine
 * asks the person first (shared/download-burst.ts): nobody answers here, and the file would wait in the temporary folder for good.
 */
export function downloadAsClicked(browser: { pageFor(id: string): unknown }, tabId: string, url: string): void {
  const page = browser.pageFor(tabId) as ElectronPage
  page.downloadFromMenu(page.webContents, url)
}

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** True as soon as `condition` holds, looked at every `stepMs`; after `timeoutMs`, the answer of one last look. */
export async function pollUntil(condition: () => boolean | Promise<boolean>, timeoutMs: number, stepMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await condition()) return true
    await sleep(stepMs)
  }
  return condition()
}

/**
 * Waits for one given bubble: on screen AND saying `expected`, never for whichever bubble shows. `shown` answers the text of the bubble on screen,
 * null while none is. The bound is the one a suite gives the window of the bubble to come up the first time: on a loaded runner its page has
 * taken 2.5 s to draw, on top of the 1.5 s the interface waits before asking (Smoke run 53009572634). `seen` and `ms` go in the detail of a check.
 */
export async function waitForBubble(shown: () => Promise<string | null>, expected: string, timeoutMs = 10_000, stepMs = 40): Promise<{ ok: boolean; seen: string | null; ms: number }> {
  const from = Date.now()
  let seen: string | null = null
  const ok = await pollUntil(async () => (seen = await shown()) === expected, timeoutMs, stepMs)
  return { ok, seen, ms: Date.now() - from }
}

/**
 * What `read` answers once it has answered the same, and not null, twice `stepMs` apart: where a row is once its list has stopped moving.
 * After `timeoutMs`, the last answer, so that the check still says what it saw.
 */
export async function steadyValue<T>(read: () => Promise<T | null>, timeoutMs: number, stepMs: number): Promise<T | null> {
  let last: T | null = null
  await pollUntil(async () => {
    const next = await read()
    const steady = next !== null && JSON.stringify(next) === JSON.stringify(last)
    last = next
    return steady
  }, timeoutMs, stepMs)
  return last
}

/**
 * What a page shows once it has come to rest. `read` answers what is there and whether something is still moving (a transition running or about
 * to): it is settled when two looks `stepMs` apart found nothing moving and the same thing. After `timeoutMs` it answers `settled: false` with the
 * last look, so that a move that never ends fails its check instead of being measured half way.
 */
export async function settledValue<T>(read: () => Promise<{ moving: boolean; value: T }>, timeoutMs: number, stepMs: number): Promise<{ settled: boolean; value: T }> {
  let last: string | null = null
  let value!: T
  const settled = await pollUntil(async () => {
    const next = await read()
    value = next.value
    const seen = next.moving ? null : JSON.stringify(next.value)
    const same = seen !== null && seen === last
    last = seen
    return same
  }, timeoutMs, stepMs)
  return { settled, value }
}

// An extension probe of the run (compat/api-probe) makes blank tabs of its own and removes them at once, each time its worker starts: in a suite run
// alone that is during its first checks. No page of a suite opens a blank tab of its own through these two.

/** The first tab with an address that was not there before. */
export function openedSince<T extends { id: string; url: string }>(tabs: readonly T[], known: ReadonlySet<string>): T | undefined {
  return tabs.find((tab) => !known.has(tab.id) && tab.url !== 'about:blank')
}

/** Whether no blank tab is left: what to wait for before a check that reads the order of the tabs. */
export const noBlankTab = (tabs: ReadonlyArray<{ url: string }>): boolean => tabs.every((tab) => tab.url !== 'about:blank')

/**
 * Presses the key that goes down a list until `highlighted` answers `target`, at most `presses` times: where a line is cannot be counted once and
 * trusted, since lines may still come in above it. Answers whether the highlight is on it.
 */
export async function arrowTo(highlighted: () => Promise<string>, down: () => Promise<void>, target: string, presses: number): Promise<boolean> {
  for (let i = 0; i < presses; i++) {
    if ((await highlighted()) === target) return true
    await down()
  }
  return (await highlighted()) === target
}

/**
 * Whether the request of every page of `pages` (its name at the server, its tab) has reached the server since a mark and its load is over. A suite waits
 * for this before it marks the server again: a request of the run before that was still on its way would count for the next one.
 */
export function reloadsLanded(pages: ReadonlyArray<readonly [name: string, tabId: string]>, since: (name: string) => number, loaded: (tabId: string) => boolean): boolean {
  return pages.every(([name, tabId]) => since(name) >= 1 && loaded(tabId))
}

/**
 * The window that shows the page `page` of the interface (`taskmanager`, `settings`…), found by what it loaded and not by its title. A small window
 * is named twice: with the title it is created with, then (the page's own <title> is only « Lucium ») with the page's name until the first snapshot
 * has set the language, then with the name in that language. A search by title finds it at once, loses it while the page loads, and finds it again
 * later: a check that looks it up again after a pause fails for a window that is there.
 */
export function windowOfPage<W extends { isDestroyed(): boolean; webContents: { getURL(): string } }>(windows: readonly W[], page: string): W | undefined {
  return windows.find((w) => {
    if (w.isDestroyed()) return false
    const url = w.webContents.getURL().split(/[?#]/)[0] ?? ''
    return url.endsWith(`/${page}.html`)
  })
}

/**
 * Whether the keyboard is where a check is about to send its keys, seen from the page (`where` says it: `bar` for the bar of the Markdown picker).
 * A picker that says it is up has not always given the keyboard to its bar yet, above all in a window that has only just been opened: the keys sent
 * in between go to the page and press another button (or none), and the export ends without what the check looked for.
 */
export function keyboardIn(where: () => Promise<string>, target: string, waitFor: Waiter, timeoutMs = 4000): Promise<boolean> {
  return waitFor(async () => (await where()) === target, timeoutMs)
}

/** The `waitFor` of a suite: `pollUntil` with the time it gives a condition by default and how often it looks (each suite keeps its own). */
export function waiterOf(defaultTimeoutMs: number, stepMs: number): (condition: () => boolean | Promise<boolean>, timeoutMs?: number) => Promise<boolean> {
  return (condition, timeoutMs = defaultTimeoutMs) => pollUntil(condition, timeoutMs, stepMs)
}

/**
 * What a question put to a page came back with, or `{ answered: false }` when nothing came within `timeoutMs`. A page that never answers (a full screen
 * that never ends, on a runner whose window does not leave it) must not hold the suite until its own time limit, and the checks after the question must
 * still be made. A rejection of the question is not an absence of answer: it goes on to the caller.
 */
export async function answerWithin<T>(pending: Promise<T>, timeoutMs: number): Promise<{ answered: true; value: T } | { answered: false }> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      pending.then((value) => ({ answered: true as const, value })),
      new Promise<{ answered: false }>((resolve) => {
        timer = setTimeout(() => resolve({ answered: false }), timeoutMs)
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Clicks an element of a window that the click closes (a popover that goes with the choice made in it); `element` is the expression that finds it there.
 * The script answers first and clicks after: clicked at once, the window can be gone before the answer is on its way back, and the call is rejected
 * ("Render frame was disposed"), which ends the suite.
 */
export function clickThatCloses(contents: { executeJavaScript(script: string): Promise<unknown> }, element: string): Promise<unknown> {
  return contents.executeJavaScript(`((target) => { if (!target) throw new Error('nothing to click'); setTimeout(() => target.click(), 0); return 0 })(${element})`)
}

/**
 * A script for a page of the interface that unfolds every folded section of the site panel (the site control center keeps its sections folded until a
 * person opens one, and the rows the checks look for are inside them). Answers how many sections the panel has.
 */
const OPEN_SITE_SECTIONS = `(() => { for (const head of document.querySelectorAll('.scc-section-head[aria-expanded="false"]')) head.click(); return document.querySelectorAll('.scc-section-head').length })()`

/** Whether every section of the site panel is open. */
const SITE_SECTIONS_OPEN = `(() => { const heads = [...document.querySelectorAll('.scc-section-head')]; return heads.length > 0 && heads.every((head) => head.getAttribute('aria-expanded') === 'true') })()`

/**
 * Opens every section of the site panel and makes sure they stay open: the overlay mounts its panel again when it is asked for, and a section opened before that
 * is folded again with the new panel, so the sections are opened again until they are all open. `run` evaluates a script in the page of the overlay.
 */
export async function openSiteSections(run: (script: string) => Promise<unknown>): Promise<boolean> {
  for (let attempt = 0; attempt < 6; attempt++) {
    await run(OPEN_SITE_SECTIONS)
    await sleep(250)
    if ((await run(SITE_SECTIONS_OPEN)) === true) return true
  }
  return false
}

/** A leftover panel as the log names it: the panel, and the host (and realm) of the question it asks, so that the suite that left it can be found. */
function leftoverName(panel: string, overlay: unknown): string {
  const request = (overlay as { request?: { host?: unknown; realm?: unknown } } | null | undefined)?.request
  if (request?.host === undefined) return panel
  return `${panel} ${String(request.host)} ${String(request.realm ?? '')}`.trimEnd()
}

/**
 * Closes what an earlier suite left over the window: an open panel, and the questions queued behind it, each of which shows as the one before it
 * closes (a sign-in asked by a tab left on a 401, a list left open). A suite that reads `currentPanel()` or asks a question of its own starts from a
 * window with nothing over it; a question closed this way is a refusal. Answers the panels it closed, for the log (at most `most`), each with the host
 * of its question when the window tells it (`currentOverlay`).
 */
export function closeLeftoverPanels(browser: { currentPanel(): string | null; closeOverlay(): void; currentOverlay?(): unknown }, most = 20): string[] {
  const closed: string[] = []
  for (let panel = browser.currentPanel(); panel !== null && closed.length < most; panel = browser.currentPanel()) {
    closed.push(leftoverName(panel, browser.currentOverlay?.()))
    browser.closeOverlay()
  }
  return closed
}

// ---------------------------------------------------------------- the checks of a suite ----------------------------------------------------------------

/** One check as the report of a suite keeps it. `skipped` marks a check that was not made, with the reason in `detail`: it is neither a pass nor a failure. */
export interface CheckRecord {
  name: string
  ok: boolean
  detail?: string | undefined
  skipped?: true
}

export type CheckFn = (name: string, ok: boolean, detail?: string) => void

/** What a suite counted: every check, those that failed, those that were not made. */
export interface Tally {
  checks: number
  failed: number
  skipped: number
}

const SKIP_MARK = 'skipped: '

/**
 * The detail of a check that was not made: `check(name, true, skippedBecause('no system voice'))`. The check is then counted as skipped, written as such
 * to the log and to the report, and is no pass: a suite all of whose checks are skipped has verified nothing, and the summary of the run says so.
 */
export const skippedBecause = (reason: string): string => `${SKIP_MARK}${reason}`

/**
 * The entry of this label in a menu template, its submenus included: « Plus › » holds what is beyond twelve entries (MENUS.md § 1). A plain entry comes
 * before a submenu of the same name (« Mettre en veille › » holds « Mettre en veille »), and the first level before what is under it.
 */
export function findMenuEntry<T extends { label?: string; submenu?: unknown }>(items: readonly T[], label: string): T | undefined {
  const all: T[] = []
  for (let level: readonly T[] = items; level.length > 0; level = level.flatMap((item) => (Array.isArray(item.submenu) ? (item.submenu as T[]) : []))) all.push(...level)
  return all.find((item) => item.label === label && !item.submenu) ?? all.find((item) => item.label === label)
}

/** The labels of the submenu of an entry, separators written « —— »; empty when there is no such submenu. */
export function submenuLabels<T extends { label?: string; submenu?: unknown }>(items: readonly T[], label: string): string[] {
  const submenu = items.find((item) => item.label === label)?.submenu
  return Array.isArray(submenu) ? (submenu as T[]).map((item) => item.label ?? '——') : []
}

/** An overlay request without `page`, which the main process adds to centre a panel on the page area (OverlayRequest): what a check compares is what was asked. */
export function requestOf(overlay: object | null | undefined): string {
  if (!overlay) return 'null'
  const { page: _page, ...asked } = overlay as Record<string, unknown>
  return JSON.stringify(asked)
}

/** What a suite leaves to the run: its count, its checks in the order they were made, and the facts it measured without judging them. */
export interface Ledger {
  tally: Tally
  records: CheckRecord[]
  facts: Record<string, unknown>
}

const newLedger = (): Ledger => ({ tally: { checks: 0, failed: 0, skipped: 0 }, records: [], facts: {} })

let currentLedger: Ledger = newLedger()

/** Starts the ledger of a new suite and answers it. The recorders made from now on write there; those of an earlier suite keep writing in theirs. */
export function beginLedger(): Ledger {
  currentLedger = newLedger()
  return currentLedger
}

/**
 * A fact a suite measured and does not judge (which chrome.* APIs the probe found, whether a request rule was applied): it goes to the report of
 * the run, where `pnpm compat:compare` sets it against the reference of the engine.
 */
export function reportFact(key: string, value: unknown): void {
  currentLedger.facts[key] = value
}

/** Where the lines of the log go. The engine run writes them as they come, so that a suite that never returns leaves its last check to read. */
type Write = (line: string) => void

/** Keeps a check in `checks`, counts it and writes it to the log at once. */
export function noteCheck(checks: CheckRecord[], name: string, ok: boolean, detail?: string, write: Write = console.log, ledger: Ledger = currentLedger): void {
  const skipped = ok && detail !== undefined && detail.startsWith(SKIP_MARK)
  const { tally } = ledger
  tally.checks++
  if (!ok) tally.failed++
  if (skipped) tally.skipped++
  const kept: CheckRecord = skipped ? { name, ok, detail, skipped: true } : { name, ok, detail }
  checks.push(kept)
  ledger.records.push(kept)
  write(`[smoke] ${skipped ? 'skip' : ok ? 'ok  ' : 'FAIL'} ${name}${(ok && !skipped) || detail === undefined ? '' : ` -- ${detail}`}`)
}

/** The `check` of a suite: every check goes to `checks`, to the count of the suite that is running and to the log, as it is made. */
export function recorderOf(checks: CheckRecord[], write: Write = console.log): CheckFn {
  const ledger = currentLedger
  return (name, ok, detail) => noteCheck(checks, name, ok, detail, write, ledger)
}

/**
 * The probe extensions a suite cannot do without, by the name of their manifest: one check for each, failed when it is not loaded. A suite that
 * returned without a word when its probe was missing passed with nothing verified (a manifest the engine refuses after an upgrade, a LUCIUM_EXTENSIONS
 * of one's own). Answers whether they are all there.
 */
export function requireProbes(loaded: ReadonlyArray<{ name: string }>, names: readonly string[], check: CheckFn): boolean {
  let all = true
  for (const name of names) {
    const found = loaded.some((extension) => extension.name === name)
    check(`the probe extension "${name}" is loaded`, found, found ? undefined : `loaded: ${loaded.map((extension) => extension.name).join(', ') || 'none'} (LUCIUM_EXTENSIONS must name its folder of compat/)`)
    all &&= found
  }
  return all
}

/**
 * One check for a folder of LUCIUM_EXTENSIONS: the extension its manifest names is among the loaded ones. The folder is looked for by that name,
 * since the check it replaces passed for every folder as soon as any one extension was loaded. A manifest that cannot be read is a failed check.
 */
export function checkExtensionFolder(path: string, loaded: ReadonlyArray<{ name: string; version?: string }>, check: CheckFn, read: (file: string) => string): void {
  const folder = path.split(/[\\/]/).filter(Boolean).pop() ?? path
  let name: unknown
  try {
    name = (JSON.parse(read(`${path.replace(/\/+$/, '')}/manifest.json`)) as { name?: unknown }).name
  } catch (error) {
    check(`extension loaded: ${folder}`, false, `its manifest cannot be read: ${String((error as Error)?.message ?? error)}`)
    return
  }
  check(`extension loaded: ${folder}`, typeof name === 'string' && loaded.some((extension) => extension.name === name), `"${String(name)}" among ${loaded.map((extension) => `${extension.name}@${extension.version ?? '?'}`).join(', ') || 'none'}`)
}

// ---------------------------------------------------------------- the run of the suites ----------------------------------------------------------------

/** What LUCIUM_SMOKE_ONLY asks for: the whole chain, one suite, or a name that no suite has. */
export type SuiteChoice = { kind: 'chain' } | { kind: 'only'; name: string } | { kind: 'unknown'; message: string }

/**
 * Reads LUCIUM_SMOKE_ONLY against the names of the table of suites. A name that no suite has is refused: it used to start the whole chain without a
 * word (a typing mistake, or the name of a part of the principal suite, which goes through LUCIUM_SMOKE_ONLY=parts).
 */
export function chooseSuite(only: string | undefined, names: readonly string[]): SuiteChoice {
  if (only === undefined || only === '') return { kind: 'chain' }
  if (names.includes(only)) return { kind: 'only', name: only }
  return { kind: 'unknown', message: `LUCIUM_SMOKE_ONLY="${only}" names no suite. Suites: ${[...names].sort().join(', ')}. A part of the principal suite is run with LUCIUM_SMOKE_ONLY=parts LUCIUM_SMOKE_PARTS=<part>.` }
}

/** What `LUCIUM_SMOKE_SKIP` leaves out of a run. */
export interface SkipChoice {
  /** The suites of the chain that are not run. */
  suites: ReadonlySet<string>
  /** The parts of the principal suite that are not run (`main:<part>`). */
  parts: ReadonlySet<string>
  /** The names that are no suite of the table: a typing mistake must not run what it was meant to leave out. */
  unknown: string[]
}

/**
 * Reads LUCIUM_SMOKE_SKIP, a comma-separated list of suites to leave out of the chain (`fullscreen,sitedata`), where `main:<part>` leaves out one part of the
 * principal suite. The Smoke (macOS) workflow sets it from compat/runner-limits.json, for what a GitHub runner cannot pass and what its failures would leave
 * open for the suites after them; on the Mac it is not set, and the whole chain runs. A part is checked where the parts are (smoke.ts), a suite here.
 */
export function readSkips(value: string | undefined, names: readonly string[]): SkipChoice {
  const suites = new Set<string>()
  const parts = new Set<string>()
  const unknown: string[] = []
  for (const entry of (value ?? '').split(',').map((item) => item.trim()).filter((item) => item !== '')) {
    if (entry.startsWith('main:') && entry.length > 'main:'.length) parts.add(entry.slice('main:'.length))
    else if (names.includes(entry)) suites.add(entry)
    else unknown.push(entry)
  }
  return { suites, parts, unknown }
}

/** How one suite of a run ended. */
export interface SuiteOutcome {
  name: string
  /** 0 when the suite passed, anything else when it failed. */
  code: number
  tally: Tally
  /** Its checks, in the order they were made, and the facts it reported. */
  records: readonly CheckRecord[]
  facts: Readonly<Record<string, unknown>>
  ms: number
  /** Why the suite failed although its own code said 0, or how it ended otherwise: a line for the summary. */
  note?: string
  timedOut?: true
  /** The run was stopped while this suite ran (`RunStop`): it was cut short there. */
  cutShort?: true
}

/**
 * What ends a run before its last suite. The suites drive real windows with real input and read what is drawn: a Mac whose displays sleep, whose
 * screen is locked or that goes to sleep fails every check from then on for a reason that is not the application's (in the run of 12 November the
 * screen was locked during the seventh suite and the Mac slept six minutes later: the 34 suites that failed after it said nothing of the application,
 * two of them "did not return" only because the timer of their limit cannot fire while the Mac sleeps). The first reason is kept: the suite under way
 * is cut short at once, no other suite starts, the run fails and its summary says why.
 */
export class RunStop {
  private why: string | null = null
  private settle: (reason: string) => void = () => {}
  /** Settles with the reason the first time the run is stopped: the suite under way is raced against it. */
  readonly stopped: Promise<string> = new Promise<string>((resolve) => {
    this.settle = resolve
  })

  /** Null while the run may go on. */
  reason(): string | null {
    return this.why
  }

  stop(reason: string): void {
    if (this.why !== null) return
    this.why = reason
    this.settle(reason)
  }
}

/** How often the main process looks at its own clock during a run, and the longest it may go without running before the run is stopped. */
export const STALL_TICK_MS = 5000
export const STALL_LIMIT_MS = 60_000

/**
 * The watch of the main process's own clock: called by a timer every STALL_TICK_MS, it answers why the run must stop when a call comes far later
 * than the one before. Timers do not fire while the Mac sleeps, nor while the process is stopped or its main thread is blocked.
 */
export function stallWatch(startedAt: number, limitMs: number = STALL_LIMIT_MS): (now: number) => string | null {
  let last = startedAt
  return (now) => {
    const gap = now - last
    last = now
    return gap > limitMs ? `the main process did not run for ${Math.round(gap / 1000)} s: the Mac slept, or the process was stopped or blocked` : null
  }
}

/** What `watchRun` needs of Electron (`systemPreferences`, `app`) and of the clock: stand-ins in the unit tests. */
export interface RunWatchPorts {
  platform: string
  preferences: {
    subscribeWorkspaceNotification(event: string, callback: () => void): number
    unsubscribeWorkspaceNotification(id: number): void
    subscribeNotification(event: string, callback: () => void): number
    unsubscribeNotification(id: number): void
  }
  app: { on(event: 'before-quit', listener: (event: { preventDefault(): void }) => void): unknown; off(event: 'before-quit', listener: (event: { preventDefault(): void }) => void): unknown }
  now(): number
  /** Calls `tick` every `ms` until the answered function is called. */
  every(ms: number, tick: () => void): () => void
}

/** What the suites cannot do on a Mac in that state, said after the reason. */
const KEEP_AWAKE = 'the checks need the screen on and unlocked (`caffeinate -d` keeps the displays on, not a screen locked by hand)'

/**
 * Stops the run when the Mac can no longer give the suites what they read: its displays go to sleep, its screen is locked, it goes to sleep, or the
 * main process did not run for a while. These are notifications of macOS, which no suite can send (security2 emits the events of `powerMonitor`
 * itself to drive the lock of the application). A quit asked of the application during the run is held and stops the run too: a run of 12 November
 * ended during mv2-blocking with code 0 and no report, quit by another application. Answers what lets go of all of it.
 */
export function watchRun(stop: RunStop, ports: RunWatchPorts): () => void {
  const workspace: number[] = []
  const distributed: number[] = []
  if (ports.platform === 'darwin') {
    workspace.push(ports.preferences.subscribeWorkspaceNotification('NSWorkspaceScreensDidSleepNotification', () => stop.stop(`the displays of the Mac went to sleep: ${KEEP_AWAKE}`)))
    workspace.push(ports.preferences.subscribeWorkspaceNotification('NSWorkspaceWillSleepNotification', () => stop.stop(`the Mac went to sleep: ${KEEP_AWAKE}`)))
    distributed.push(ports.preferences.subscribeNotification('com.apple.screenIsLocked', () => stop.stop(`the screen of the Mac was locked: ${KEEP_AWAKE}`)))
  }
  const stalled = stallWatch(ports.now())
  const cancel = ports.every(STALL_TICK_MS, () => {
    const why = stalled(ports.now())
    if (why) stop.stop(why)
  })
  const onQuit = (event: { preventDefault(): void }): void => {
    // Held: the run ends itself, with its report and a code that says it failed.
    event.preventDefault()
    stop.stop(`the application was asked to quit (${quitCallerOf(new Error().stack, /onQuit|watchRun/)})`)
  }
  ports.app.on('before-quit', onQuit)
  return () => {
    cancel()
    for (const id of workspace) ports.preferences.unsubscribeWorkspaceNotification(id)
    for (const id of distributed) ports.preferences.unsubscribeNotification(id)
    ports.app.off('before-quit', onQuit)
  }
}

/** Runs the suites in their order with `runOne`, and starts none once the run is stopped. */
export async function runChain<E>(entries: readonly E[], runOne: (entry: E) => Promise<SuiteOutcome>, stop: RunStop): Promise<SuiteOutcome[]> {
  const outcomes: SuiteOutcome[] = []
  for (const entry of entries) {
    if (stop.reason() !== null) break
    outcomes.push(await runOne(entry))
  }
  return outcomes
}

/**
 * Who asked the application to quit, read from the stack of the `before-quit` it emitted (Electron emits it at once from `app.quit()`): the frames of
 * the scripts that called, or the words that say none did (the system, the Dock, ⌘Q in a menu, another application: the run of 12 November was
 * ended by the Quit Apple Event of a utility that quits the applications left unused). `own` names the frames of the listener itself.
 */
export function quitCallerOf(stack: string | undefined, own: RegExp): string {
  const frames = (stack ?? '')
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('at ') && !own.test(line) && !/\(node:|^at node:|\(<anonymous>\)|^at <anonymous>/.test(line))
  return frames.length > 0 ? `asked by ${frames.slice(0, 3).join(' < ')}` : 'asked from outside the scripts: the system, the Dock, ⌘Q or another application (a Quit Apple Event)'
}

/** The longest a suite may take when its entry of the table says nothing. */
export const DEFAULT_SUITE_TIMEOUT_MS = 10 * 60_000

/** The time given to a suite: LUCIUM_SMOKE_SUITE_TIMEOUT_MS (a slow machine, a debugger) before the time of its entry, before the default. */
export function suiteTimeoutMs(own: number | undefined, fromEnv: string | undefined): number {
  const asked = Number(fromEnv)
  if (fromEnv !== undefined && fromEnv !== '' && Number.isFinite(asked) && asked > 0) return asked
  return own ?? DEFAULT_SUITE_TIMEOUT_MS
}

/**
 * Runs one suite and answers how it ended, never throwing and never waiting longer than `timeoutMs`:
 * - a suite that throws is one failed suite, and the suites after it still run;
 * - a suite that does not return in time is one failed suite, named in the log (a run once stayed blocked for 23 minutes without saying where). Its
 *   promise cannot be stopped: what it still does may disturb the suites that follow, and the summary says which suite it was;
 * - a suite that says 0 without one check has verified nothing and is a failed suite;
 * - a suite under way when the run is stopped (`stop`) is cut short at once, as a failed suite that says why.
 */
export async function runSuite(name: string, run: () => Promise<number>, timeoutMs: number, write: Write = console.log, stop?: RunStop): Promise<SuiteOutcome> {
  const { tally, records, facts } = beginLedger()
  const startedAt = Date.now()
  write(`[smoke] == suite: ${name} (at most ${Math.round(timeoutMs / 1000)} s)`)
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), timeoutMs)
  })
  const stopped = stop ? stop.stopped.then((reason) => ({ reason })) : new Promise<never>(() => {})
  let outcome: SuiteOutcome
  try {
    const code = await Promise.race([run(), late, stopped])
    const ms = Date.now() - startedAt
    if (typeof code === 'object') outcome = { name, code: 1, tally, records, facts, ms, cutShort: true, note: `cut short: ${code.reason} (${tally.checks} checks made)` }
    else if (code === 'late') outcome = { name, code: 1, tally, records, facts, ms, timedOut: true, note: `the suite "${name}" did not return within ${Math.round(timeoutMs / 1000)} s (${tally.checks} checks made; what it still does may disturb the suites after it)` }
    else if (code === 0 && tally.checks === 0) outcome = { name, code: 1, tally, records, facts, ms, note: 'ended without a single check: nothing was verified' }
    else if (code === 0 && tally.failed > 0) outcome = { name, code: 1, tally, records, facts, ms, note: 'answered 0 with failed checks' }
    else outcome = { name, code, tally, records, facts, ms }
  } catch (error) {
    outcome = { name, code: 1, tally, records, facts, ms: Date.now() - startedAt, note: `threw: ${String((error as Error)?.stack ?? error)}` }
  } finally {
    clearTimeout(timer)
  }
  write(`[smoke] == ${outcomeWord(outcome)}: ${name} -- ${countsOf(outcome)}${outcome.note ? ` -- ${outcome.note}` : ''}`)
  return outcome
}

/** PASS, FAIL, or SKIP for a suite that passed without making one of its checks. */
function outcomeWord(outcome: SuiteOutcome): 'PASS' | 'FAIL' | 'SKIP' {
  if (outcome.code !== 0) return 'FAIL'
  return outcome.tally.checks === outcome.tally.skipped ? 'SKIP' : 'PASS'
}

const countsOf = ({ tally, ms }: SuiteOutcome): string => `${tally.checks} checks, ${tally.failed} failed, ${tally.skipped} skipped, ${Math.round(ms / 1000)} s`

/**
 * The summary of a run, written last: one line per suite, then the totals and the names of the suites that failed or verified nothing, and, for a run
 * that was stopped, why and how many suites of the run were not made.
 */
export function summaryOf(outcomes: readonly SuiteOutcome[], stop?: { reason: string; suites: number }): string[] {
  const lines = outcomes.map((outcome) => `[smoke] ${outcomeWord(outcome)} ${outcome.name} -- ${countsOf(outcome)}${outcome.note ? ` -- ${outcome.note.split('\n')[0]}` : ''}`)
  const sum = (pick: (tally: Tally) => number): number => outcomes.reduce((total, outcome) => total + pick(outcome.tally), 0)
  const named = (word: string): string => outcomes.filter((outcome) => outcomeWord(outcome) === word).map((outcome) => outcome.name).join(', ') || 'none'
  lines.push(`[smoke] total: ${outcomes.length} suites, ${sum((t) => t.checks)} checks, ${sum((t) => t.failed)} failed, ${sum((t) => t.skipped)} skipped`)
  lines.push(`[smoke] failed suites: ${named('FAIL')}`)
  lines.push(`[smoke] suites that verified nothing (every check skipped): ${named('SKIP')}`)
  if (stop) lines.push(`[smoke] the run was stopped after ${outcomes.length} of its ${stop.suites} suites, the others were not made: ${stop.reason}`)
  return lines
}

/**
 * The report of a run, as `pnpm compat:compare` reads it (shared/compat-report.ts): the engine, every suite with its checks (name and result, without
 * the details, which change from run to run), and the facts the suites reported.
 */
export function runReportOf(engine: { name: string; version: string; chromium: string }, outcomes: readonly SuiteOutcome[], stopped: string | null = null): Record<string, unknown> {
  const facts: Record<string, unknown> = Object.assign({}, ...outcomes.map((outcome) => outcome.facts))
  const suites = Object.fromEntries(
    outcomes.map((outcome) => [outcome.name, { code: outcome.code, checks: outcome.records.map(({ name, ok, skipped }) => (skipped ? { name, ok, skipped } : { name, ok })) }])
  )
  // `stopped`: the run did not reach its end. The engine run of a release runs nothing again then (release-gate.ts `readChainReport`).
  return { engine, suites, ...facts, ...(stopped === null ? {} : { stopped }) }
}

/**
 * Writes the report of a run to `file` (nothing to do when no file is asked for). Answers false, with the reason in the log, when it could not be
 * written: the run then fails, since the comparison would read the report of an earlier run.
 */
export function saveReport(file: string | undefined, report: Record<string, unknown>, write: (file: string, text: string) => void, log: Write = console.error): boolean {
  if (file === undefined || file === '') return true
  try {
    write(file, `${JSON.stringify(report, null, 2)}\n`)
    return true
  } catch (error) {
    log(`[smoke] the report of the run could not be written to ${file}: ${String((error as Error)?.message ?? error)}`)
    return false
  }
}

/** The clipboard of the machine as a run needs it: every entry with the forms it holds, written back as records of forms, or emptied. */
export interface ClipboardPort<Form> {
  read(): Promise<Array<{ types: string[]; getType(type: string): Promise<Form> }>>
  write(entries: Array<Record<string, Form>>): Promise<void>
  clear(): void
}

/**
 * Reads what the clipboard holds and answers the function that puts it back. The suites write to the real clipboard (a copied address, a theme code),
 * and a run used to leave the last of those in place of what the person had copied. A clipboard that cannot be read or written back is said in
 * the log, with the consequence: it never stops the run.
 */
export async function keepClipboard<Form>(port: ClipboardPort<Form>, log: Write = console.error): Promise<() => Promise<void>> {
  // Every form of every entry is read now: an entry names what the clipboard holds at the time it is asked.
  const kept: Array<Record<string, Form>> = []
  let readable = true
  try {
    for (const item of await port.read()) {
      const forms: Record<string, Form> = {}
      for (const type of item.types) forms[type] = await item.getType(type)
      if (Object.keys(forms).length > 0) kept.push(forms)
    }
  } catch (error) {
    readable = false
    log(`[smoke] the clipboard could not be read before the run, so it is left as the suites leave it: ${String((error as Error)?.message ?? error)}`)
  }
  return async () => {
    if (!readable) return
    try {
      if (kept.length === 0) port.clear()
      else await port.write(kept)
    } catch (error) {
      log(`[smoke] the clipboard could not be put back as it was before the run: ${String((error as Error)?.message ?? error)}`)
    }
  }
}

/** The exit code of a run: 1 as soon as one suite failed, or when the run was stopped before its end. */
export const exitCodeOf = (outcomes: readonly SuiteOutcome[], stopped = false): number => (stopped || outcomes.some((outcome) => outcome.code !== 0) ? 1 : 0)

/**
 * What the checks assume of the settings, whatever the Mac they run on (the size of the panels, which depends on the screens, is pinned by the run):
 * - the interface is in French: the checks read the menus, the titles of the windows and the texts of the panels in French, and the default, « auto »,
 *   follows the language of the system, so a Mac or a CI runner in English showed « Settings » where the checks look for « Réglages »;
 * - the appearance is dark: the colours the checks expect are those of the dark appearance, and « Automatique » would follow the Mac;
 * - the warning before a file that can run is off: it is on by default, and the files the suites download are `.bin` (a type that counts as a program), so
 *   each of them would wait for a box nobody answers (« progressing », 0 bytes). The suite that checks the warning (smoke-downloads2.ts) turns it on and answers the box.
 * The rows of a page of the Settings that wait in its fold « Plus de réglages » are reached by opening it (`OPEN_MORE_SETTINGS`).
 */
export const PINNED_SETTINGS = { interfaceTranslated: true, language: 'fr', interfaceAppearance: 'dark', warnExecutableDownload: false } as const

/**
 * The script that opens « Plus de réglages » on the page of the Settings shown, so that every row of the page can be reached and clicked (the window keeps
 * a page's fold open while it stays open). True once the page is drawn and its fold is open, or it has none. False while the page is not drawn yet: the
 * window has its title from its creation, before its page draws anything, and a document with no fold yet is not a page whose fold is open (a row read
 * then is drawn hidden in the closed fold, and a click aimed at it lands on nothing).
 */
export const OPEN_MORE_SETTINGS = `(() => { if (!document.querySelector('.settings-content .pref-section')) return false; const b = document.querySelector('.settings-content .more-settings-toggle[aria-expanded="false"]'); if (b) b.click(); return document.querySelector('.settings-content .more-settings-toggle[aria-expanded="false"]') === null })()`

/**
 * The drop-downs of the interface (renderer/ui/Select.tsx) are no `<select>`: a button of role combobox that carries its value in `data-value` (and
 * `aria-disabled="true"` when it is off), and the list it names with `aria-controls`, whose options (`role="option"`, their own `data-value`) take a click
 * even while the list is closed. These two build the scripts a suite runs in the page to read and to drive one; `selector` is the CSS selector of the
 * button, such as `[role="combobox"][aria-label="Mode de veille"]`. smoke-kit-select.test.ts holds them to the markup of the component.
 *
 * `dropDownValueOf`: the script that answers the value the drop-down shows (the `value` of its option), or null when the page has no such drop-down.
 */
export const dropDownValueOf = (selector: string): string => `document.querySelector(${JSON.stringify(selector)})?.dataset.value ?? null`

/**
 * The script that chooses the option of `value` as a click on it does, and answers 'ok' once the click is made. It answers what stopped it otherwise, so that a
 * check fails with the reason: 'missing' (no such drop-down), 'disabled' (a drop-down that is off refuses what a person cannot do: its list never opens),
 * 'no such option', 'option disabled'.
 */
export function chooseInDropDown(selector: string, value: string): string {
  return `(() => {
    const button = document.querySelector(${JSON.stringify(selector)})
    if (!button) return 'missing'
    if (button.getAttribute('aria-disabled') === 'true') return 'disabled'
    const list = document.getElementById(button.getAttribute('aria-controls') ?? '')
    const option = [...(list?.querySelectorAll('[role="option"]') ?? [])].find((o) => o.dataset.value === ${JSON.stringify(value)})
    if (!option) return 'no such option'
    if (option.getAttribute('aria-disabled') === 'true') return 'option disabled'
    option.click()
    return 'ok'
  })()`
}

/**
 * A pattern written with ordinary spaces that also matches the non-breaking ones: the French texts of the interface get theirs when they are
 * read (shared/french-typography.ts), and a check is written the way one types. A space inside a character class is left as it is.
 */
export function anySpace(pattern: RegExp): RegExp {
  let inClass = false
  let source = ''
  for (let i = 0; i < pattern.source.length; i++) {
    const char = pattern.source[i]!
    if (char === '\\') {
      source += char + (pattern.source[++i] ?? '')
      continue
    }
    if (char === '[') inClass = true
    else if (char === ']') inClass = false
    source += char === ' ' && !inClass ? '[ \\u00a0\\u202f]' : char
  }
  return new RegExp(source, pattern.flags)
}

/**
 * Whether the requests for the page that takes 2 s, reloaded every 5 s, tell a countdown that starts once the page has loaded: two or three
 * reloads, each about 7 s after the one before. A gap under 6.5 s is a countdown started with the load; from 10 s (two intervals) on, a reload was
 * missed or the countdown is not the one asked for.
 */
export function slowPageReloadedOnTime(times: readonly number[]): boolean {
  return times.length >= 2 && times.length <= 3 && times.slice(1).every((time, i) => time - times[i]! >= 6500 && time - times[i]! < 10_000)
}

type Waiter = ReturnType<typeof waiterOf>

/**
 * The veil of a dragged tab, ready to be played with: opened by the shell AND drawn by the layer. The shell says it is open as soon as it has asked
 * for it; a drag event sent to the layer before it has drawn the veil reaches nothing, and the drop that follows finds no zone armed.
 */
export function veilReady(panel: () => string | null, drawn: () => Promise<boolean>, waitFor: Waiter, timeoutMs = 4000): Promise<boolean> {
  return waitFor(async () => panel() === 'splitdrop' && (await drawn()), timeoutMs)
}

/**
 * Whether the request a click started has been answered: first taken (`asked`: the main process got it, so the button is already busy), then the
 * button free again. A fixed wait is not enough for an answer that starts a process of its own, and a button read before the click is taken is free too.
 */
export function requestAnswered(asked: () => boolean, busy: () => Promise<boolean>, waitFor: Waiter, timeoutMs = 8000): Promise<boolean> {
  return waitFor(async () => asked() && !(await busy()), timeoutMs)
}

/** Asked of a document: whether it has painted anything yet. Said in the detail of a click that had to be sent again. */
export const HAS_PAINTED = `performance.getEntriesByName('first-contentful-paint').length > 0`

/**
 * A click that the document is seen to have got. Chromium throws away a press sent to a document whose rendering it still holds back
 * (blink, `WidgetInputHandlerManager::DispatchEvent`: nobody clicks what they cannot see), and neither the title nor `readyState` says when
 * that ends. So the click is sent again, but only while `received` says the document has had nothing of it: once it has, what follows is the
 * product's answer, and a second click would hide it.
 */
export async function clickUntilReceived(click: () => Promise<unknown>, received: () => Promise<boolean>, waitFor: Waiter, tries = 4, timeoutMs = 2000): Promise<{ received: boolean; sent: number }> {
  let sent = 0
  while (sent < tries) {
    await click()
    sent++
    if (await waitFor(received, timeoutMs)) return { received: true, sent }
  }
  return { received: false, sent }
}

/** Asked of a document before it is clicked: counts the clicks it gets from now on. */
export const COUNT_CLICKS = `window.__clicks = 0; addEventListener('click', () => window.__clicks++, true); 0`

/**
 * `clickUntilReceived` for a click that a page must get: the page counts it itself, so a click it threw away is sent again, and a check that
 * fails afterwards is about what the browser did with a click the page had. `painted`: whether the document had painted before the first one.
 */
export async function clickThePageGets(evaluate: (script: string) => Promise<unknown>, click: () => Promise<unknown>, waitFor: Waiter, tries?: number, timeoutMs?: number): Promise<{ received: boolean; sent: number; painted: boolean }> {
  await evaluate(COUNT_CLICKS)
  const painted = (await evaluate(HAS_PAINTED)) === true
  const done = await clickUntilReceived(click, async () => ((await evaluate('window.__clicks')) as number) > 0, waitFor, tries, timeoutMs)
  return { ...done, painted }
}

/**
 * The openssl the suites make their throw-away certificates with. Windows has none on its PATH as a rule, and Git, which the project needs there
 * anyway, carries one: it is taken when it is where Git installs it. Everywhere else, and as a last resort, the one of the PATH.
 */
export function opensslCommand(platform: string = process.platform, env: Readonly<Record<string, string | undefined>> = process.env, exists: (path: string) => boolean = existsSync): string {
  return ofGitOnWindows('openssl', platform, env, exists)
}

/** What the title of a window, or its line in the list of windows, reads: `title` after the name of the space on screen there. */
export function inSpace(record: { store: { get(): Pick<SidebarState, 'spaces' | 'activeSpaceId'> } }, title: string): string {
  const { spaces, activeSpaceId } = record.store.get()
  return spacedWindowTitle(spaces.find((space) => space.id === activeSpaceId)?.name, title)
}

/** Runs a program and answers what it wrote; throws when it ends with an error. */
type RunCommand = (command: string, args: string[]) => Buffer

const runCommand: RunCommand = (command, args) => execFileSync(command, args, { maxBuffer: 64 * 1024 * 1024 })

/** The reader of Windows: its own bsdtar, which reads a zip and ends with an error on an entry whose CRC is wrong. */
const windowsTar = (env: Readonly<Record<string, string | undefined>>): string => win32.join(env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'tar.exe')

/**
 * The names held by an archive, every entry read back whole by a program that is not Lucium: `unzip` on macOS and Linux; on Windows, which has none (and
 * the Git of a runner carries none), its own `tar.exe`. Throws when an entry cannot be read.
 */
export function testArchive(zip: string, run: RunCommand = runCommand, platform: string = process.platform, env: Readonly<Record<string, string | undefined>> = process.env): string {
  if (platform !== 'win32') {
    const report = run('unzip', ['-t', zip]).toString()
    if (!/No errors detected/.test(report)) throw new Error(report)
    return report
  }
  run(windowsTar(env), ['-xOf', zip])
  return run(windowsTar(env), ['-tf', zip]).toString()
}

/** The text of one entry, read by the same programs. */
export function readArchiveEntry(zip: string, name: string, run: RunCommand = runCommand, platform: string = process.platform, env: Readonly<Record<string, string | undefined>> = process.env): string {
  return (platform === 'win32' ? run(windowsTar(env), ['-xOf', zip, name]) : run('unzip', ['-p', zip, name])).toString()
}

function ofGitOnWindows(name: string, platform: string, env: Readonly<Record<string, string | undefined>>, exists: (path: string) => boolean): string {
  if (platform !== 'win32') return name
  const ofGit = win32.join(env['ProgramFiles'] ?? 'C:\\Program Files', 'Git', 'usr', 'bin', `${name}.exe`)
  return exists(ofGit) ? ofGit : name
}

/** The key that is ⌘ on a Mac in a synthesized click or key press: Control everywhere else. */
export function primaryModifier(platform: string = process.platform): 'meta' | 'control' {
  return platform === 'darwin' ? 'meta' : 'control'
}

/** What the menu entry of Back shows with no shortcut of the user's: ⌘[ on a Mac, the key of the browsers elsewhere (`NON_MAC_DEFAULTS`). */
export function backAccelerator(platform: string = process.platform): string {
  return defaultAcceleratorFor(platformOf(platform), 'back', 'CmdOrCtrl+[')
}

/**
 * Gives `win` the focus before a menu entry that acts on the focused window is clicked, and answers whether it is safe to click. Under X11 the focus moves
 * later than the call: « Close Window » clicked at once closed the main window, which quits the application outside macOS and ended the whole run.
 * No focused window at all is safe: the menu then acts on the window it was last built for.
 */
export async function focusForMenu<W extends { focus(): void }>(win: W, focused: () => unknown, waitFor: Waiter): Promise<boolean> {
  if (focused() && focused() !== win) win.focus()
  return waitFor(() => !focused() || focused() === win)
}

/**
 * A check that a file that must exist is private: `owner` wants 0600, `closed` wants no bit for the group and the others. Windows has no file mode to read
 * (Node reports 0666): the mode is then not checked, and says so; a missing file fails on every system.
 */
export function checkPrivateFile(check: CheckFn, name: string, file: string, wanted: 'owner' | 'closed', platform: string = process.platform, modeOf: (path: string) => number | null = (path) => (existsSync(path) ? statSync(path).mode : null)): void {
  const mode = modeOf(file)
  if (mode === null) return check(name, false, 'absent')
  if (platform === 'win32') return check(name, true, skippedBecause('Windows has no file mode to read'))
  check(name, wanted === 'owner' ? (mode & 0o777) === 0o600 : (mode & 0o077) === 0, (mode & 0o777).toString(8))
}

/**
 * How many times a suite that opened `opened` files that can run must have been asked before: Linux alone asks (browser-downloads.ts, `openDownload`).
 * The suite answers the question itself (`confirmOpen`): the real one is a box that nobody closes, and nothing is opened behind it.
 */
export const asksBeforeOpening = (opened: number, system: PlatformId = SYSTEM): number => (system === 'linux' ? opened : 0)

// ---- what the suites expect of each system, where a check was written on macOS ----
// A check keeps its name everywhere: on a Mac it is made as it was; elsewhere it expects what that system shows, or it is written as skipped with why.

export const SYSTEM: PlatformId = platformOf(process.platform)
export const FACTS: PlatformFacts = PLATFORM_FACTS[SYSTEM]

/** The value a check expects: the one of the Mac, or the one of the other systems. */
export const onMac = <T>(mac: T, elsewhere: T, system: PlatformId = SYSTEM): T => (system === 'darwin' ? mac : elsewhere)

/** `check` where the system has what the check looks at (`applies`); elsewhere the same name is written as skipped, with why, whatever was read. */
export const checkWhere =
  (check: CheckFn, applies: boolean, reason: string): CheckFn =>
  (name, ok, detail) =>
    applies ? check(name, ok, detail) : check(name, true, skippedBecause(reason))

/** The menu entries that only macOS has: its own roles (main/platform/menu.ts takes them out elsewhere) and the share sheet. */
export const MAC_MENU_ENTRIES: ReadonlySet<string> = new Set(['Partager Lucium', 'Services', 'Masquer Lucium', 'Masquer les autres', 'Tout afficher', 'Partager…', 'Substitutions', 'Parole'])

/** The entries a menu must have on this system, out of the list written for the Mac, in the same order. */
export const menuEntriesOn = (entries: readonly string[], system: PlatformId = SYSTEM): string[] => entries.filter((entry) => system === 'darwin' || !MAC_MENU_ENTRIES.has(entry))

/** An application as each system names one (shared/open-with.ts, `isApplicationPath`): no file has to exist, the suite opens nothing. */
export const applicationOf = (name: string, system: PlatformId = SYSTEM): string =>
  system === 'win32' ? `C:\\Program Files\\${name}\\${name}.exe` : system === 'linux' ? `/usr/share/applications/${name}.desktop` : `/Applications/${name}.app`

/** The entries of « Plus › » of a context menu, where what is past the twelve of the first level stands (MENUS.md § 1, rule 1); none for a menu without it. */
export const inPlus = <T extends { label?: string; submenu?: unknown }>(items: readonly T[]): T[] => {
  const plus = items.find((item) => item.label === 'Plus')
  return Array.isArray(plus?.submenu) ? (plus.submenu as T[]) : []
}

/**
 * The partition whose cookie database a file of the profile is ('' for the default session), or null when the file is not one. Windows keeps these files
 * under an exclusive lock: a check that looks for a secret on disk reads their content through the session instead.
 */
export function cookiePartitionOf(relativePath: string): string | null {
  const found = /^(?:Partitions[\\/]([^\\/]+)[\\/])?Network[\\/]Cookies(?:-journal)?$/.exec(relativePath)
  return found ? decodeURIComponent(found[1] ?? '') : null
}

/**
 * The service workers that can no longer be started, each with why. Asking which ones run is not enough to say one is still there: Chromium stops an
 * idle extension worker after about 30 s. A start brings such a worker back, and fails for a registration that was erased.
 */
export async function lostWorkers(workers: Array<{ scope: string; start: () => Promise<unknown> }>, limitMs = 10_000): Promise<string[]> {
  const answers = await Promise.all(
    workers.map(async ({ scope, start }) => {
      let timer: NodeJS.Timeout | undefined
      const late = new Promise<never>((_resolve, reject) => (timer = setTimeout(() => reject(new Error(`no answer in ${limitMs} ms`)), limitMs)))
      try {
        await Promise.race([start(), late])
        return null
      } catch (error) {
        return `${scope}: ${error instanceof Error ? error.message : String(error)}`
      } finally {
        clearTimeout(timer)
      }
    })
  )
  return answers.filter((answer) => answer !== null)
}

/**
 * Removes a scratch folder of a suite. On Windows a file that was just read can keep its folder for a moment (ENOTEMPTY): the whole removal is tried
 * again, without blocking the loop that lets this process close it. Not with the retries of `rm`: they are made again at every level of the tree, so a
 * folder whose files stay open (the storage of a live session) held a suite past its 600 s. A folder that stays is logged and does not throw, so that it
 * never hides the failure of a check.
 */
export async function removeScratchDir(path: string, remove: (path: string) => Promise<void> = (dir) => rm(dir, { recursive: true, force: true }), wait: (ms: number) => Promise<void> = sleep): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await remove(path)
    } catch (error) {
      if (attempt === SCRATCH_ATTEMPTS) return console.warn(`[smoke] cannot remove the scratch folder ${path}:`, error)
      await wait(attempt * 200)
    }
  }
}
const SCRATCH_ATTEMPTS = 6
