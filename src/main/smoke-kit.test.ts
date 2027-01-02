import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { PLATFORM_IDS } from '@shared/platform'
import { applicationName, isApplicationPath } from '@shared/open-with'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveLanguage } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
import { effectiveAccelerator } from '@shared/keybindings'
import {
  asksBeforeOpening,
  opensslCommand,
  cookiePartitionOf,
  testArchive,
  readArchiveEntry,
  primaryModifier,
  backAccelerator,
  lostWorkers,
  removeScratchDir,
  focusForMenu,
  checkPrivateFile,
  answerWithin,
  clickThatCloses,
  arrowTo,
  beginLedger,
  checkExtensionFolder,
  chooseSuite,
  clickThePageGets,
  COUNT_CLICKS,
  HAS_PAINTED,
  clickUntilReceived,
  closeLeftoverPanels,
  DEFAULT_SUITE_TIMEOUT_MS,
  exitCodeOf,
  keepClipboard,
  PINNED_SETTINGS,
  pollUntil,
  quitCallerOf,
  readSkips,
  reloadsLanded,
  recorderOf,
  reportFact,
  steadyValue,
  settledValue,
  openedSince,
  noBlankTab,
  requireProbes,
  runChain,
  runReportOf,
  RunStop,
  runSuite,
  saveReport,
  skippedBecause,
  sleep,
  STALL_LIMIT_MS,
  stallWatch,
  suiteTimeoutMs,
  summaryOf,
  waiterOf,
  watchRun,
  type CheckRecord,
  slowPageReloadedOnTime,
  requestAnswered,
  veilReady,
  type SuiteOutcome,
  applicationOf,
  checkWhere,
  menuEntriesOn,
  onMac,
  windowOfPage,
  keyboardIn,
  waitForBubble,
} from './smoke-kit'
import { tempDir } from './temp-dir'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('the waits of the engine checks', () => {
  it('sleep resolves after the time it is given, not before', async () => {
    let done = false
    void sleep(100).then(() => (done = true))
    await vi.advanceTimersByTimeAsync(99)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
  })

  it('pollUntil answers true as soon as the condition holds, looking at it every step', async () => {
    let looks = 0
    const result = pollUntil(() => ++looks === 3, 1000, 50)
    await vi.advanceTimersByTimeAsync(100)
    expect(await result).toBe(true)
    expect(looks).toBe(3)
  })

  it('pollUntil waits for a condition that answers with a promise', async () => {
    let ready = false
    setTimeout(() => (ready = true), 120)
    const result = pollUntil(async () => ready, 1000, 50)
    await vi.advanceTimersByTimeAsync(150)
    expect(await result).toBe(true)
  })

  it('steadyValue waits for a value that no longer moves, and ignores the time it was not there', async () => {
    const reads = [null, null, { y: 10 }, { y: 40 }, { y: 40 }, { y: 99 }]
    const result = steadyValue(async () => reads.shift() ?? null, 1000, 50)
    await vi.advanceTimersByTimeAsync(300)
    expect(await result).toEqual({ y: 40 })
  })

  it('steadyValue gives the last value it read when it never settles', async () => {
    let y = 0
    const result = steadyValue(async () => ({ y: ++y }), 200, 50)
    await vi.advanceTimersByTimeAsync(300)
    expect(await result).toEqual({ y: 5 })
  })

  it('settledValue waits for the move to end, not for two looks alike taken during it', async () => {
    // A move that has not started to show yet: the same value twice, but still under way.
    const reads = [
      { moving: true, value: { x: 41 } },
      { moving: true, value: { x: 41 } },
      { moving: false, value: { x: 10 } },
      { moving: false, value: { x: 0 } },
      { moving: false, value: { x: 0 } }
    ]
    let looks = 0
    const result = settledValue(async () => reads[looks++]!, 1000, 50)
    await vi.advanceTimersByTimeAsync(300)
    expect(await result).toEqual({ settled: true, value: { x: 0 } })
    expect(looks).toBe(5)
  })

  it('settledValue gives up after its time on a move that never ends, and says it did not settle', async () => {
    const result = settledValue(async () => ({ moving: true, value: { x: 0 } }), 200, 50)
    await vi.advanceTimersByTimeAsync(300)
    expect(await result).toEqual({ settled: false, value: { x: 0 } })
  })

  it('openedSince names the tab a page opened, not the blank one a probe of the run made meanwhile', () => {
    const tabs = [
      { id: 'a', url: 'http://x/a' },
      { id: 'probe', url: 'about:blank' },
      { id: 'b', url: 'http://x/b' }
    ]
    expect(openedSince(tabs, new Set(['a']))?.id).toBe('b')
    expect(openedSince(tabs, new Set(['a', 'b']))).toBeUndefined()
    expect(noBlankTab(tabs)).toBe(false)
    expect(noBlankTab([tabs[0]!, tabs[2]!])).toBe(true)
  })

  it('pollUntil gives the answer of one last look once the time is up', async () => {
    let looks = 0
    const never = pollUntil(() => (++looks, false), 200, 50)
    await vi.advanceTimersByTimeAsync(300)
    expect(await never).toBe(false)
    // Looks at 0, 50, 100, 150, then the last one after the deadline.
    expect(looks).toBe(5)

    let late = false
    const lastLook = pollUntil(() => late, 100, 100)
    setTimeout(() => (late = true), 100)
    await vi.advanceTimersByTimeAsync(100)
    expect(await lastLook).toBe(true)
  })

  it('answerWithin gives the answer of a question that comes in time, and leaves no timer behind', async () => {
    const answer = answerWithin(new Promise<string>((resolve) => setTimeout(() => resolve('done'), 50)), 1000)
    await vi.advanceTimersByTimeAsync(50)
    expect(await answer).toEqual({ answered: true, value: 'done' })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('answerWithin says that nothing came when the question is never answered, once the time is up and not before', async () => {
    let settled = false
    const never = answerWithin(new Promise<string>(() => undefined), 8000)
    void never.then(() => (settled = true))
    await vi.advanceTimersByTimeAsync(7999)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await never).toEqual({ answered: false })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('answerWithin hands a rejected question on: it is an error, not a missing answer', async () => {
    const failed = answerWithin(Promise.reject(new Error('Object has been destroyed')), 1000)
    await expect(failed).rejects.toThrow('Object has been destroyed')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('the full screen suite asks the page to leave only through answerWithin: a window that never leaves must not hold the run', () => {
    const source = readFileSync(join(__dirname, 'smoke-fullscreen.ts'), 'utf8')
    const calls = source.split('document.exitFullscreen()').length - 1
    expect(calls).toBe(1)
    const leave = /const leave = [\s\S]*?\n  }\n/.exec(source)?.[0] ?? ''
    expect(leave).toContain('answerWithin(')
    expect(leave).toContain('document.exitFullscreen()')
  })

  it('waiterOf keeps the default time and the step of a suite, and takes another time when one is given', async () => {
    const waitFor = waiterOf(300, 100)
    let looks = 0
    const byDefault = waitFor(() => (++looks, false))
    await vi.advanceTimersByTimeAsync(400)
    expect(await byDefault).toBe(false)
    expect(looks).toBe(4)

    looks = 0
    const shorter = waitFor(() => (++looks, false), 100)
    await vi.advanceTimersByTimeAsync(200)
    expect(await shorter).toBe(false)
    expect(looks).toBe(2)
  })
})

describe('what an earlier suite left over the window', () => {
  /** A window whose panel shows the next question of its queue when it closes, as the overlay of the shell does. */
  const windowWith = (panels: string[]) => ({
    shown: panels as Array<string>,
    currentPanel(): string | null {
      return this.shown[0] ?? null
    },
    closeOverlay(): void {
      this.shown = this.shown.slice(1)
    }
  })

  it('closes the open panel and each question queued behind it, and names them', () => {
    const win = windowWith(['downloads', 'auth', 'auth'])
    expect(closeLeftoverPanels(win)).toEqual(['downloads', 'auth', 'auth'])
    expect(win.currentPanel()).toBeNull()
  })

  it('leaves a window with nothing over it as it is', () => {
    const win = windowWith([])
    const close = vi.spyOn(win, 'closeOverlay')
    expect(closeLeftoverPanels(win)).toEqual([])
    expect(close).not.toHaveBeenCalled()
  })

  it('names the host and the realm of a question, when the window tells it, so that the suite that left it can be found', () => {
    const overlays = [{ panel: 'auth', request: { host: '127.0.0.1:4100', realm: 'Smoke' } }, { panel: 'downloads' }]
    const win = {
      currentPanel: () => overlays[0]?.panel ?? null,
      currentOverlay: () => overlays[0] ?? null,
      closeOverlay: () => void overlays.shift()
    }
    expect(closeLeftoverPanels(win)).toEqual(['auth 127.0.0.1:4100 Smoke', 'downloads'])
  })

  it('stops after a bound: a panel that keeps coming back does not hold the run', () => {
    const stubborn = { currentPanel: () => 'auth', closeOverlay: vi.fn() }
    expect(closeLeftoverPanels(stubborn, 3)).toEqual(['auth', 'auth', 'auth'])
    expect(stubborn.closeOverlay).toHaveBeenCalledTimes(3)
  })
})

describe('the checks of a suite', () => {
  it('keeps each check, counts it and writes it to the log at once', () => {
    const ledger = beginLedger()
    const checks: CheckRecord[] = []
    const lines: string[] = []
    const check = recorderOf(checks, (line) => lines.push(line))
    check('the page loads', true, 'detail of a pass is not printed')
    expect(lines).toEqual(['[smoke] ok   the page loads'])
    check('the menu opens', false, 'no menu')
    expect(lines.at(-1)).toBe('[smoke] FAIL the menu opens -- no menu')
    expect(checks).toEqual([
      { name: 'the page loads', ok: true, detail: 'detail of a pass is not printed' },
      { name: 'the menu opens', ok: false, detail: 'no menu' }
    ])
    expect(ledger.tally).toEqual({ checks: 2, failed: 1, skipped: 0 })
    expect(ledger.records).toEqual(checks)
  })

  it('counts a check that was not made as skipped, never as a pass, and says why', () => {
    const ledger = beginLedger()
    const checks: CheckRecord[] = []
    const lines: string[] = []
    recorderOf(checks, (line) => lines.push(line))('the voice reads the article', true, skippedBecause('no system voice'))
    expect(checks).toEqual([{ name: 'the voice reads the article', ok: true, detail: 'skipped: no system voice', skipped: true }])
    expect(lines).toEqual(['[smoke] skip the voice reads the article -- skipped: no system voice'])
    expect(ledger.tally).toEqual({ checks: 1, failed: 0, skipped: 1 })
  })

  it('a failed check is a failure whatever its detail says', () => {
    const ledger = beginLedger()
    const checks: CheckRecord[] = []
    recorderOf(checks, () => {})('the voice reads the article', false, skippedBecause('no system voice'))
    expect(checks[0]?.skipped).toBeUndefined()
    expect(ledger.tally).toEqual({ checks: 1, failed: 1, skipped: 0 })
  })

  it('a recorder keeps writing to the ledger of the suite that made it, after another suite has started', () => {
    const first = beginLedger()
    const late = recorderOf([], () => {})
    const second = beginLedger()
    late('a check of the suite that was left running', true)
    expect(first.tally.checks).toBe(1)
    expect(second.tally.checks).toBe(0)
  })
})

describe('the probe extensions a suite needs', () => {
  const loaded = [{ name: 'Sec2 Driver Probe' }, { name: 'Lucium API Probe' }]

  it('a probe that is not loaded is one failed check that names it and what is loaded', () => {
    const checks: CheckRecord[] = []
    const all = requireProbes(loaded, ['Sec2 Driver Probe', 'Sec2 Active Tab Probe'], recorderOf(checks, () => {}))
    expect(all).toBe(false)
    expect(checks).toEqual([
      { name: 'the probe extension "Sec2 Driver Probe" is loaded', ok: true, detail: undefined },
      { name: 'the probe extension "Sec2 Active Tab Probe" is loaded', ok: false, detail: 'loaded: Sec2 Driver Probe, Lucium API Probe (LUCIUM_EXTENSIONS must name its folder of compat/)' }
    ])
  })

  it('answers true when they are all there', () => {
    expect(requireProbes(loaded, ['Sec2 Driver Probe', 'Lucium API Probe'], () => {})).toBe(true)
  })

  it('a suite that returns because its probe is missing is a failed suite, not a pass with nothing verified', async () => {
    // The shape of the suites of the extensions: the probes are asked for first, and the suite returns without them.
    const suite = async (): Promise<number> => {
      const checks: CheckRecord[] = []
      const check = recorderOf(checks, () => {})
      if (requireProbes([], ['Lucium Surface Probe'], check)) check('the probe page loads in a tab', true)
      return checks.some((c) => !c.ok) ? 1 : 0
    }
    const outcome = await runSuite('surface', suite, 1000, () => {})
    expect(outcome.code).toBe(1)
    expect(outcome.tally).toEqual({ checks: 1, failed: 1, skipped: 0 })
  })
})

describe('a folder of LUCIUM_EXTENSIONS', () => {
  const loaded = [{ name: 'Sec2 Driver Probe', version: '1.0.0' }]
  const manifests: Record<string, string> = {
    '/repo/compat/sec-driver-probe/manifest.json': JSON.stringify({ name: 'Sec2 Driver Probe' }),
    '/repo/compat/api-probe/manifest.json': JSON.stringify({ name: 'Lucium API Probe' }),
    '/repo/compat/broken/manifest.json': '{ not json'
  }
  const read = (file: string): string => {
    const text = manifests[file]
    if (text === undefined) throw new Error(`ENOENT: ${file}`)
    return text
  }
  const checked = (path: string): CheckRecord[] => {
    const checks: CheckRecord[] = []
    checkExtensionFolder(path, loaded, recorderOf(checks, () => {}), read)
    return checks
  }

  it('passes for the folder whose own extension is loaded', () => {
    expect(checked('/repo/compat/sec-driver-probe')).toEqual([{ name: 'extension loaded: sec-driver-probe', ok: true, detail: '"Sec2 Driver Probe" among Sec2 Driver Probe@1.0.0' }])
    expect(checked('/repo/compat/sec-driver-probe/')[0]).toMatchObject({ name: 'extension loaded: sec-driver-probe', ok: true })
  })

  it('fails for a folder whose extension is not loaded, although another one is', () => {
    expect(checked('/repo/compat/api-probe')).toEqual([{ name: 'extension loaded: api-probe', ok: false, detail: '"Lucium API Probe" among Sec2 Driver Probe@1.0.0' }])
  })

  it('fails, with the reason, for a folder whose manifest is missing or is not JSON', () => {
    expect(checked('/repo/compat/gone')).toEqual([{ name: 'extension loaded: gone', ok: false, detail: 'its manifest cannot be read: ENOENT: /repo/compat/gone/manifest.json' }])
    expect(checked('/repo/compat/broken')[0]).toMatchObject({ name: 'extension loaded: broken', ok: false })
    expect(checked('/repo/compat/broken')[0]?.detail).toContain('its manifest cannot be read: ')
  })
})

describe('the run of one suite', () => {
  const quiet = (): void => {}

  it('a suite that says 0 without a single check is a failed suite: it verified nothing', async () => {
    const lines: string[] = []
    const outcome = await runSuite('sec2', async () => 0, 1000, (line) => lines.push(line))
    expect(outcome.code).toBe(1)
    expect(outcome.note).toBe('ended without a single check: nothing was verified')
    expect(lines.at(-1)).toBe('[smoke] == FAIL: sec2 -- 0 checks, 0 failed, 0 skipped, 0 s -- ended without a single check: nothing was verified')
  })

  it('a suite that passes keeps its code, its count and its checks', async () => {
    const outcome = await runSuite('windows', async () => (recorderOf([], quiet)('a window opens', true), 0), 1000, quiet)
    expect(outcome).toMatchObject({ name: 'windows', code: 0, tally: { checks: 1, failed: 0, skipped: 0 }, records: [{ name: 'a window opens', ok: true }] })
    expect(outcome.note).toBeUndefined()
  })

  it('a suite that says 0 with a failed check is a failed suite', async () => {
    const outcome = await runSuite('windows', async () => (recorderOf([], quiet)('a window opens', false), 0), 1000, quiet)
    expect(outcome.code).toBe(1)
  })

  it('a suite that throws is one failed suite, with its error', async () => {
    const outcome = await runSuite('market', async () => Promise.reject(new Error('no window')), 1000, quiet)
    expect(outcome.code).toBe(1)
    expect(outcome.note).toContain('threw: Error: no window')
  })

  it('a suite that never returns is counted as failed when its time is up, and the log names it', async () => {
    const lines: string[] = []
    const never = new Promise<number>(() => {})
    const running = runSuite('iso-panels', () => never, 90_000, (line) => lines.push(line))
    await vi.advanceTimersByTimeAsync(89_999)
    expect(lines).toEqual(['[smoke] == suite: iso-panels (at most 90 s)'])
    await vi.advanceTimersByTimeAsync(1)
    const outcome = await running
    expect(outcome).toMatchObject({ name: 'iso-panels', code: 1, timedOut: true })
    expect(outcome.note).toContain('the suite "iso-panels" did not return within 90 s')
    expect(lines.at(-1)).toContain('[smoke] == FAIL: iso-panels')
    expect(lines.at(-1)).toContain('the suite "iso-panels" did not return within 90 s')
  })

  it('leaves no timer behind when the suite returns in time', async () => {
    await runSuite('windows', async () => (recorderOf([], quiet)('a window opens', true), 0), 60_000, quiet)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a suite under way when the run is stopped is cut short at once, failed, with the reason, and leaves no timer behind', async () => {
    const lines: string[] = []
    const stop = new RunStop()
    const never = new Promise<number>(() => {})
    const running = runSuite('iso-panels', async () => (recorderOf([], quiet)('the panel opens', true), never), 1_200_000, (line) => lines.push(line), stop)
    await vi.advanceTimersByTimeAsync(5000)
    stop.stop('the screen of the Mac was locked')
    // A second reason changes nothing: the first one is the cause.
    stop.stop('the Mac went to sleep')
    const outcome = await running
    expect(outcome).toMatchObject({ name: 'iso-panels', code: 1, cutShort: true, tally: { checks: 1, failed: 0 } })
    expect(outcome.timedOut).toBeUndefined()
    expect(outcome.note).toBe('cut short: the screen of the Mac was locked (1 checks made)')
    expect(stop.reason()).toBe('the screen of the Mac was locked')
    expect(lines.at(-1)).toBe('[smoke] == FAIL: iso-panels -- 1 checks, 0 failed, 0 skipped, 5 s -- cut short: the screen of the Mac was locked (1 checks made)')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a suite that ends before any stop keeps its own outcome', async () => {
    const stop = new RunStop()
    const outcome = await runSuite('windows', async () => (recorderOf([], quiet)('a window opens', true), 0), 1000, quiet, stop)
    expect(outcome).toMatchObject({ code: 0 })
    expect(outcome.cutShort).toBeUndefined()
    expect(stop.reason()).toBeNull()
  })

  it('gives a suite the time of its entry, the default without one, and the time of the environment before both', () => {
    expect(suiteTimeoutMs(undefined, undefined)).toBe(DEFAULT_SUITE_TIMEOUT_MS)
    expect(suiteTimeoutMs(1_200_000, undefined)).toBe(1_200_000)
    expect(suiteTimeoutMs(1_200_000, '5000')).toBe(5000)
    for (const useless of ['', 'soon', '0', '-3']) expect(suiteTimeoutMs(1_200_000, useless)).toBe(1_200_000)
  })
})

describe('what stops a run before its end', () => {
  it('the clock of the main process: a tick that comes long after the one before is a Mac that slept, or a process that did not run', () => {
    const stalled = stallWatch(0)
    expect(stalled(5000)).toBeNull()
    expect(stalled(5000 + STALL_LIMIT_MS)).toBeNull()
    // The run of 12 November: the time limit of « markdown » fired 511 s late, at the wake of the Mac.
    expect(stalled(5000 + STALL_LIMIT_MS + 511_000)).toBe('the main process did not run for 511 s: the Mac slept, or the process was stopped or blocked')
    expect(stalled(5000 + STALL_LIMIT_MS + 516_000)).toBeNull()
  })

  /** Stand-ins of `systemPreferences`, `app` and the timer of the watch, which record what was subscribed and let a test send what macOS would. */
  const macOf = (platform = 'darwin') => {
    const subscribed = new Map<string, () => void>()
    const ids = new Map<number, string>()
    let next = 1
    const subscribe = (event: string, callback: () => void): number => {
      subscribed.set(event, callback)
      ids.set(next, event)
      return next++
    }
    const unsubscribe = (id: number): void => void subscribed.delete(ids.get(id) ?? '')
    const quitListeners = new Set<(event: { preventDefault(): void }) => void>()
    let clock = 0
    let tick: (() => void) | null = null
    const ports = {
      platform,
      preferences: { subscribeWorkspaceNotification: subscribe, unsubscribeWorkspaceNotification: unsubscribe, subscribeNotification: subscribe, unsubscribeNotification: unsubscribe },
      app: { on: (_event: 'before-quit', listener: (event: { preventDefault(): void }) => void) => quitListeners.add(listener), off: (_event: 'before-quit', listener: (event: { preventDefault(): void }) => void) => quitListeners.delete(listener) },
      now: () => clock,
      every: (_ms: number, each: () => void) => {
        tick = each
        return () => {
          tick = null
        }
      }
    }
    return {
      ports,
      subscribed,
      quitListeners,
      send: (event: string) => subscribed.get(event)?.(),
      /** Moves the clock and lets the timer of the watch fire once, as it does after a wake. */
      after: (ms: number) => {
        clock += ms
        tick?.()
      },
      ticking: () => tick !== null,
      /** Asks the application to quit: answers whether a listener held the quit. */
      quit: () => {
        let held = false
        for (const listener of quitListeners) listener({ preventDefault: () => (held = true) })
        return held
      }
    }
  }

  it('stops the run when macOS says the displays sleep, the screen is locked or the Mac goes to sleep, with the reason', () => {
    for (const [event, reason] of [
      ['NSWorkspaceScreensDidSleepNotification', 'the displays of the Mac went to sleep'],
      ['com.apple.screenIsLocked', 'the screen of the Mac was locked'],
      ['NSWorkspaceWillSleepNotification', 'the Mac went to sleep']
    ] as const) {
      const mac = macOf()
      const stop = new RunStop()
      watchRun(stop, mac.ports)
      expect(stop.reason()).toBeNull()
      mac.send(event)
      expect(stop.reason()).toMatch(new RegExp(`^${reason}: the checks need the screen on and unlocked`))
    }
  })

  it('stops the run when its own clock jumps (the timer of the watch fired at the wake), not while it ticks on time', () => {
    const mac = macOf()
    const stop = new RunStop()
    watchRun(stop, mac.ports)
    mac.after(5000)
    mac.after(5000)
    expect(stop.reason()).toBeNull()
    mac.after(816_000)
    expect(stop.reason()).toBe('the main process did not run for 816 s: the Mac slept, or the process was stopped or blocked')
  })

  it('holds a quit asked during the run and stops the run instead: the run ends itself, with its report and a failure', () => {
    const mac = macOf()
    const stop = new RunStop()
    watchRun(stop, mac.ports)
    expect(mac.quit()).toBe(true)
    expect(stop.reason()).toMatch(/^the application was asked to quit \(asked /)
  })

  it('lets go of every notification, the timer and the quit once the run is over', () => {
    const mac = macOf()
    const unwatch = watchRun(new RunStop(), mac.ports)
    expect([...mac.subscribed.keys()].sort()).toEqual(['NSWorkspaceScreensDidSleepNotification', 'NSWorkspaceWillSleepNotification', 'com.apple.screenIsLocked'])
    unwatch()
    expect(mac.subscribed.size).toBe(0)
    expect(mac.ticking()).toBe(false)
    expect(mac.quit()).toBe(false)
  })

  it('subscribes to no notification of macOS elsewhere, and still watches its clock and the quit', () => {
    const mac = macOf('linux')
    const stop = new RunStop()
    watchRun(stop, mac.ports)
    expect(mac.subscribed.size).toBe(0)
    expect(mac.quit()).toBe(true)
  })

  it('starts no suite once the run is stopped, and keeps the outcomes of those made', async () => {
    const stop = new RunStop()
    const ran: string[] = []
    const outcomes = await runChain(
      ['surface', 'iso-panels', 'sessions'],
      async (name) => {
        ran.push(name)
        if (name === 'iso-panels') stop.stop('the screen of the Mac was locked')
        return { name, code: name === 'iso-panels' ? 1 : 0, tally: { checks: 1, failed: 0, skipped: 0 }, records: [], facts: {}, ms: 1 }
      },
      stop
    )
    expect(ran).toEqual(['surface', 'iso-panels'])
    expect(outcomes.map((outcome) => outcome.name)).toEqual(['surface', 'iso-panels'])
  })

  it('names the scripts that asked the application to quit, without the frames of the listener and of Node', () => {
    const stack = [
      'Error',
      '    at onQuit (/app/out/main/smoke-run-x.js:1:200)',
      '    at App.emit (node:events:518:28)',
      '    at SystemQuit.request (/app/out/main/index.js:4:100)',
      '    at process.<anonymous> (/app/out/main/index.js:4:300)'
    ].join('\n')
    expect(quitCallerOf(stack, /onQuit/)).toBe('asked by at SystemQuit.request (/app/out/main/index.js:4:100) < at process.<anonymous> (/app/out/main/index.js:4:300)')
  })

  it('says that no script asked when the stack holds only the listener (the system, the Dock, ⌘Q)', () => {
    expect(quitCallerOf('Error\n    at onQuit (/app/out/main/smoke-run-x.js:1:200)\n    at App.emit (node:events:518:28)', /onQuit/)).toBe('asked from outside the scripts: the system, the Dock, ⌘Q or another application (a Quit Apple Event)')
    expect(quitCallerOf(undefined, /onQuit/)).toBe('asked from outside the scripts: the system, the Dock, ⌘Q or another application (a Quit Apple Event)')
  })
})

describe('the suite LUCIUM_SMOKE_ONLY names', () => {
  const names = ['main', 'windows', 'sec2', 'parts']

  it('is the whole chain when nothing is asked', () => {
    expect(chooseSuite(undefined, names)).toEqual({ kind: 'chain' })
    expect(chooseSuite('', names)).toEqual({ kind: 'chain' })
  })

  it('is the suite of that name', () => {
    expect(chooseSuite('sec2', names)).toEqual({ kind: 'only', name: 'sec2' })
  })

  it('refuses a name that no suite has, instead of starting the whole chain, and lists the names', () => {
    for (const wrong of ['windws', 'sidebar', 'Main', 'toString', '__proto__']) {
      const choice = chooseSuite(wrong, names)
      expect(choice.kind).toBe('unknown')
      if (choice.kind === 'unknown') expect(choice.message).toBe(`LUCIUM_SMOKE_ONLY="${wrong}" names no suite. Suites: main, parts, sec2, windows. A part of the principal suite is run with LUCIUM_SMOKE_ONLY=parts LUCIUM_SMOKE_PARTS=<part>.`)
    }
  })
})

describe('the end of a run', () => {
  const outcome = (name: string, code: number, tally: SuiteOutcome['tally'], note?: string): SuiteOutcome => ({ name, code, tally, records: [], facts: {}, ms: 2400, ...(note === undefined ? {} : { note }) })
  const outcomes = [
    outcome('main', 0, { checks: 160, failed: 0, skipped: 2 }),
    outcome('sec2', 1, { checks: 3, failed: 3, skipped: 0 }),
    outcome('iso-panels', 1, { checks: 12, failed: 0, skipped: 0 }, 'the suite "iso-panels" did not return within 1200 s\nat somewhere'),
    outcome('webstore', 0, { checks: 1, failed: 0, skipped: 1 })
  ]

  it('fails as soon as one suite failed', () => {
    expect(exitCodeOf(outcomes)).toBe(1)
    expect(exitCodeOf([outcomes[0]!, outcomes[3]!])).toBe(0)
    expect(exitCodeOf([])).toBe(0)
  })

  it('fails when the run was stopped, even if every suite made before passed', () => {
    expect(exitCodeOf([outcomes[0]!], true)).toBe(1)
    expect(exitCodeOf([], true)).toBe(1)
  })

  it('says in its summary that the run was stopped, why, and how many suites were not made', () => {
    expect(summaryOf([outcomes[0]!], { reason: 'the screen of the Mac was locked', suites: 59 }).at(-1)).toBe('[smoke] the run was stopped after 1 of its 59 suites, the others were not made: the screen of the Mac was locked')
    expect(summaryOf(outcomes).at(-1)).toBe('[smoke] suites that verified nothing (every check skipped): webstore')
  })

  it('names in its summary the suites that failed and those that verified nothing', () => {
    expect(summaryOf(outcomes)).toEqual([
      '[smoke] PASS main -- 160 checks, 0 failed, 2 skipped, 2 s',
      '[smoke] FAIL sec2 -- 3 checks, 3 failed, 0 skipped, 2 s',
      '[smoke] FAIL iso-panels -- 12 checks, 0 failed, 0 skipped, 2 s -- the suite "iso-panels" did not return within 1200 s',
      '[smoke] SKIP webstore -- 1 checks, 0 failed, 1 skipped, 2 s',
      '[smoke] total: 4 suites, 176 checks, 3 failed, 3 skipped',
      '[smoke] failed suites: sec2, iso-panels',
      '[smoke] suites that verified nothing (every check skipped): webstore'
    ])
  })

  it('writes the report of the run with the checks of each suite, without their details, and the facts the suites reported', async () => {
    const suite = await runSuite(
      'main',
      async () => {
        const check = recorderOf([], () => {})
        check('the page loads', true, 'http://127.0.0.1:54038/one')
        check('the voice reads', true, skippedBecause('no voice'))
        check('the rule is applied', false, 'hits=1')
        reportFact('declarativeNetRequestEnforced', false)
        return 1
      },
      1000,
      () => {}
    )
    // A run that did not reach its end says so in its report: the engine run of a release then runs nothing again.
    expect(runReportOf({ name: 'electron', version: '45.2.1', chromium: '156' }, [suite], 'the Mac slept')['stopped']).toBe('the Mac slept')
    expect(runReportOf({ name: 'electron', version: '45.2.1', chromium: '156' }, [suite])).not.toHaveProperty('stopped')
    expect(runReportOf({ name: 'electron', version: '45.2.1', chromium: '156.0.1.2' }, [suite])).toEqual({
      engine: { name: 'electron', version: '45.2.1', chromium: '156.0.1.2' },
      suites: { main: { code: 1, checks: [{ name: 'the page loads', ok: true }, { name: 'the voice reads', ok: true, skipped: true }, { name: 'the rule is applied', ok: false }] } },
      declarativeNetRequestEnforced: false
    })
  })

  it('a report that cannot be written is said in the log and fails the run', () => {
    const lines: string[] = []
    const refuse = (): void => {
      throw new Error('EACCES: permission denied')
    }
    expect(saveReport('/nowhere/report.json', { engine: {} }, refuse, (line) => lines.push(line))).toBe(false)
    expect(lines).toEqual(['[smoke] the report of the run could not be written to /nowhere/report.json: EACCES: permission denied'])
  })

  it('writes the report where it is asked, and nothing when no file is asked', () => {
    const files: Array<[string, string]> = []
    const write = (file: string, text: string): void => void files.push([file, text])
    expect(saveReport(undefined, { a: 1 }, write)).toBe(true)
    expect(saveReport('', { a: 1 }, write)).toBe(true)
    expect(files).toEqual([])
    expect(saveReport('/tmp/r.json', { a: 1 }, write)).toBe(true)
    expect(files).toEqual([['/tmp/r.json', '{\n  "a": 1\n}\n']])
  })
})

describe('the clipboard of the machine around a run', () => {
  const clipboardWith = (entries: Array<Record<string, string>>) => {
    const port = {
      now: entries,
      cleared: 0,
      read: async () => port.now.map((forms) => ({ types: Object.keys(forms), getType: async (type: string) => forms[type] as string })),
      write: async (kept: Array<Record<string, string>>) => void (port.now = kept),
      clear: () => {
        port.cleared++
        port.now = []
      }
    }
    return port
  }

  it('puts back every form of what was there before the suites wrote over it', async () => {
    const port = clipboardWith([{ 'text/plain': 'a sentence being written', 'text/html': '<b>a sentence</b>' }])
    const putBack = await keepClipboard(port)
    port.now = [{ 'text/plain': 'http://127.0.0.1:4100/one' }]
    await putBack()
    expect(port.now).toEqual([{ 'text/plain': 'a sentence being written', 'text/html': '<b>a sentence</b>' }])
  })

  it('empties a clipboard that was empty', async () => {
    const port = clipboardWith([])
    const putBack = await keepClipboard(port)
    port.now = [{ 'text/plain': 'luc1_ff8800' }]
    await putBack()
    expect(port.now).toEqual([])
    expect(port.cleared).toBe(1)
  })

  it('a clipboard that cannot be read is said in the log and left alone: an unknown content is not replaced by nothing', async () => {
    const lines: string[] = []
    const port = clipboardWith([{ 'text/plain': 'kept by the system' }])
    port.read = async () => Promise.reject(new Error('clipboard busy'))
    const putBack = await keepClipboard(port, (line) => lines.push(line))
    expect(lines).toEqual(['[smoke] the clipboard could not be read before the run, so it is left as the suites leave it: clipboard busy'])
    await putBack()
    expect(port.cleared).toBe(0)
    expect(port.now).toEqual([{ 'text/plain': 'kept by the system' }])
  })

  it('a clipboard that cannot be written back is said in the log and does not stop the run', async () => {
    const lines: string[] = []
    const port = clipboardWith([{ 'text/plain': 'mine' }])
    const putBack = await keepClipboard(port, (line) => lines.push(line))
    port.write = async () => Promise.reject(new Error('denied'))
    await expect(putBack()).resolves.toBeUndefined()
    expect(lines).toEqual(['[smoke] the clipboard could not be put back as it was before the run: denied'])
  })
})

describe('what the checks pin in the settings', () => {
  it('makes the interface French whatever the language of the Mac: the checks read French menus and titles', () => {
    for (const locale of ['en-US', 'en-GB', 'de-DE', 'fr-FR']) expect(resolveLanguage({ ...defaultSettings(), ...PINNED_SETTINGS }, locale)).toBe('fr')
    // The control: without the pin, the default follows an English system.
    expect(resolveLanguage(defaultSettings(), 'en-US')).toBe('en')
  })

  it('pins the dark appearance, and no longer the level of the Settings window, which is gone', () => {
    expect(PINNED_SETTINGS).toMatchObject({ interfaceAppearance: 'dark' })
    expect(PINNED_SETTINGS).not.toHaveProperty('showAdvancedSettings')
  })

  it('turns the warning before a file that can run off for the run, while it stays on by default (a .bin of a suite would wait for a box nobody answers)', () => {
    expect(PINNED_SETTINGS).toMatchObject({ warnExecutableDownload: false })
    expect(defaultSettings().warnExecutableDownload).toBe(true)
    expect({ ...defaultSettings(), ...PINNED_SETTINGS }.warnExecutableDownload).toBe(false)
  })
})

describe('a pattern written with ordinary spaces', () => {
  it('matches the text with its non-breaking spaces, and still the one typed with ordinary ones', async () => {
    const { anySpace } = await import('./smoke-kit')
    const { frenchSpaces } = await import('@shared/french-typography')
    const pattern = anySpace(/^Copie restaurée : \d+ onglets, « (.+) » \?$/)
    expect(pattern.test(frenchSpaces('Copie restaurée : 4 onglets, « Perso » ?'))).toBe(true)
    expect(pattern.test('Copie restaurée : 4 onglets, « Perso » ?')).toBe(true)
    expect(/^Copie restaurée : \d+ onglets, « (.+) » \?$/.test(frenchSpaces('Copie restaurée : 4 onglets, « Perso » ?'))).toBe(false)
  })

  it('keeps the flags, the escapes and the classes as they are written', async () => {
    const { anySpace } = await import('./smoke-kit')
    expect(anySpace(/le journal/i).flags).toBe('i')
    expect(anySpace(/a\ b[ x]c/).source).toBe('a\\ b[ x]c')
    expect(anySpace(/a b/).test('a b')).toBe(true)
    expect(anySpace(/a b/).test('ab')).toBe(false)
  })
})

describe('LUCIUM_SMOKE_SKIP, the suites and the parts a run leaves out', () => {
  const names = ['main', 'sitedata', 'fullscreen', 'guard']

  it('leaves nothing out when it is not set, or empty: the Mac runs the whole chain', () => {
    for (const value of [undefined, '', '  ', ',,']) expect(readSkips(value, names), String(value)).toEqual({ suites: new Set(), parts: new Set(), unknown: [] })
  })

  it('reads suites, and parts of the principal suite as main:<part>, with the spaces and the empty entries ignored', () => {
    const choice = readSkips(' sitedata, main:iso-sidebar ,,fullscreen,main:iso-media', names)
    expect([...choice.suites]).toEqual(['sitedata', 'fullscreen'])
    expect([...choice.parts]).toEqual(['iso-sidebar', 'iso-media'])
    expect(choice.unknown).toEqual([])
  })

  it('refuses a name that is no suite, and a part with no name: a typing mistake must not run what it was meant to leave out', () => {
    expect(readSkips('sitedatta,guard,main:,other:iso-sidebar', names).unknown).toEqual(['sitedatta', 'main:', 'other:iso-sidebar'])
    expect([...readSkips('sitedatta,guard', names).suites]).toEqual(['guard'])
  })
})

describe('arrowTo', () => {
  /** A list whose highlight goes down one place at a press; a line comes in above `target` after the first press. */
  function list(lines: string[], late: string) {
    let at = 0
    let presses = 0
    return {
      highlighted: async () => lines[at]!,
      down: async () => {
        if (++presses === 1) lines.splice(1, 0, late)
        at = Math.min(at + 1, lines.length - 1)
      }
    }
  }

  it('goes down until the line is highlighted, though another came in above it', async () => {
    const { highlighted, down } = list(['open', 'window'], 'suggestion')
    expect(await arrowTo(highlighted, down, 'window', 5)).toBe(true)
    expect(await highlighted()).toBe('window')
  })

  it('answers false for a line that is not there, after its presses', async () => {
    const { highlighted, down } = list(['open', 'window'], 'suggestion')
    expect(await arrowTo(highlighted, down, 'absent', 5)).toBe(false)
  })
})

describe('reloadsLanded', () => {
  const pages = [['a1', 'tab-a'], ['b2', 'tab-b']] as const

  it('is true only once the request of every page has reached the server and its load is over', () => {
    const all = () => 1
    const loaded = () => true
    expect(reloadsLanded(pages, all, loaded)).toBe(true)
    expect(reloadsLanded(pages, (name) => (name === 'b2' ? 0 : 1), loaded)).toBe(false)
    expect(reloadsLanded(pages, all, (tab) => tab !== 'tab-b')).toBe(false)
  })
})

describe('slowPageReloadedOnTime', () => {
  it('takes two or three reloads about 7 s apart', () => {
    expect(slowPageReloadedOnTime([5000, 12_000])).toBe(true)
    expect(slowPageReloadedOnTime([5000, 12_000, 19_000])).toBe(true)
    expect(slowPageReloadedOnTime([5000, 11_500])).toBe(true)
    expect(slowPageReloadedOnTime([5000, 14_999])).toBe(true)
  })

  it('refuses a countdown started with the load, a missed reload, and a count that is not two or three', () => {
    expect(slowPageReloadedOnTime([5000, 10_000])).toBe(false)
    for (const second of [15_000, 17_000, 20_000]) expect(slowPageReloadedOnTime([5000, second]), String(second)).toBe(false)
    expect(slowPageReloadedOnTime([5000, 12_000, 24_000])).toBe(false)
    expect(slowPageReloadedOnTime([5000])).toBe(false)
    expect(slowPageReloadedOnTime([0, 7000, 14_000, 21_000])).toBe(false)
  })
})

describe('veilReady', () => {
  it('waits until the layer has drawn the veil: the shell says it is open before that, and an event sent then is lost', async () => {
    let looks = 0
    const ready = veilReady(() => 'splitdrop', async () => ++looks >= 3, waiterOf(1000, 5))
    await vi.advanceTimersByTimeAsync(20)
    expect(await ready).toBe(true)
    expect(looks).toBe(3)
  })

  it('says no when the shell never opens the veil, even with one left drawn', async () => {
    const ready = veilReady(() => null, async () => true, waiterOf(20, 5), 20)
    await vi.advanceTimersByTimeAsync(50)
    expect(await ready).toBe(false)
  })
})

describe('requestAnswered', () => {
  it('waits for the click to be taken and then for the button to be free again, however long the answer takes', async () => {
    let looks = 0
    let busyLooks = 0
    const seen: number[] = []
    const busy = async (): Promise<boolean> => {
      seen.push(looks)
      return ++busyLooks < 3
    }
    const answered = requestAnswered(() => ++looks >= 3, busy, waiterOf(1000, 5))
    await vi.advanceTimersByTimeAsync(50)
    expect(await answered).toBe(true)
    // A button that is free before the click is taken says nothing: it is not even read.
    expect(seen[0]).toBe(3)
    expect(busyLooks).toBe(3)
  })

  it('says no for a request still busy when the time is over', async () => {
    const answered = requestAnswered(() => true, async () => true, waiterOf(20, 5), 20)
    await vi.advanceTimersByTimeAsync(50)
    expect(await answered).toBe(false)
  })
})

describe('clickUntilReceived', () => {
  /** A page that throws away its first `dropped` clicks, as Chromium does before it paints a document, and counts the others. */
  const page = (dropped: number) => {
    const seen = { sent: 0, got: 0 }
    return {
      seen,
      click: async () => void (++seen.sent > dropped && seen.got++),
      received: async () => seen.got > 0
    }
  }

  it('clicks once when the page gets the click', async () => {
    const { seen, click, received } = page(0)
    const done = clickUntilReceived(click, received, waiterOf(100, 5), 3, 20)
    await vi.advanceTimersByTimeAsync(100)
    expect(await done).toEqual({ received: true, sent: 1 })
    expect(seen.got).toBe(1)
  })

  it('sends the click again while the page has had nothing of it, and stops at the first one it gets', async () => {
    const { seen, click, received } = page(2)
    const done = clickUntilReceived(click, received, waiterOf(100, 5), 4, 20)
    await vi.advanceTimersByTimeAsync(200)
    expect(await done).toEqual({ received: true, sent: 3 })
    expect(seen.got).toBe(1)
  })

  it('waits for a click that is slow to arrive instead of sending a second one', async () => {
    let sent = 0
    let looks = 0
    const done = clickUntilReceived(async () => void sent++, async () => ++looks >= 3, waiterOf(100, 5), 3, 50)
    await vi.advanceTimersByTimeAsync(100)
    expect(await done).toEqual({ received: true, sent: 1 })
    expect(sent).toBe(1)
  })

  it('gives up after its tries and says the page got nothing', async () => {
    const { seen, click, received } = page(Infinity)
    const done = clickUntilReceived(click, received, waiterOf(100, 5), 3, 20)
    await vi.advanceTimersByTimeAsync(200)
    expect(await done).toEqual({ received: false, sent: 3 })
    expect(seen.sent).toBe(3)
  })
})

describe('clickThePageGets', () => {
  /** A document that has not painted: it throws away its first `dropped` clicks, and counts the others only once its counter is in. */
  const unpainted = (dropped: number) => {
    let sent = 0
    let counter: number | undefined
    return {
      evaluate: async (script: string): Promise<unknown> => {
        if (script === COUNT_CLICKS) return (counter = 0)
        if (script === HAS_PAINTED) return false
        return counter
      },
      click: async () => void (++sent > dropped && counter !== undefined && counter++)
    }
  }

  it('puts the counter in before the first click, and clicks until the page has counted one', async () => {
    const { evaluate, click } = unpainted(1)
    const done = clickThePageGets(evaluate, click, waiterOf(100, 5), 3, 20)
    await vi.advanceTimersByTimeAsync(200)
    expect(await done).toEqual({ received: true, sent: 2, painted: false })
  })

  it('says the page got nothing, so a check that fails next is not blamed on the product', async () => {
    const { evaluate, click } = unpainted(Infinity)
    const done = clickThePageGets(evaluate, click, waiterOf(100, 5), 3, 20)
    await vi.advanceTimersByTimeAsync(200)
    expect(await done).toEqual({ received: false, sent: 3, painted: false })
  })
})

describe('the openssl of the throw-away certificates', () => {
  const ofGit = 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe'

  it('takes the one of Git on Windows, which has none on its PATH as a rule', () => {
    expect(opensslCommand('win32', { ProgramFiles: 'C:\\Program Files' }, (path) => path === ofGit)).toBe(ofGit)
    expect(opensslCommand('win32', {}, (path) => path === ofGit)).toBe(ofGit)
  })

  it('falls back to the one of the PATH, on Windows without Git and everywhere else', () => {
    expect(opensslCommand('win32', {}, () => false)).toBe('openssl')
    for (const platform of ['darwin', 'linux']) expect(opensslCommand(platform, {}, () => true)).toBe('openssl')
  })

  it('is what every suite that makes a certificate calls', () => {
    const suites = readdirSync(__dirname).filter((file) => /^smoke.*\.ts$/.test(file) && !file.endsWith('.test.ts'))
    const sources = suites.map((file) => [file, readFileSync(join(__dirname, file), 'utf8')] as const)
    for (const [file, source] of sources) expect(source, file).not.toMatch(/execFileSync\('[^']*openssl'/)
    expect(sources.filter(([, source]) => source.includes('execFileSync(opensslCommand(), ')).length).toBeGreaterThanOrEqual(7)
  })
})

describe('the unzip the suites read an archive with', () => {
  const played = (report = 'No errors detected in compressed data of a.zip.') => {
    const calls: string[] = []
    return { calls, run: (command: string, args: string[]) => (calls.push([command, ...args].join(' ')), Buffer.from(report)) }
  }

  it('is unzip outside Windows, and an archive it finds fault with is refused', () => {
    const sound = played()
    testArchive('a.zip', sound.run, 'linux', {})
    readArchiveEntry('a.zip', 'page.md', sound.run, 'darwin', {})
    expect(sound.calls).toEqual(['unzip -t a.zip', 'unzip -p a.zip page.md'])
    expect(() => testArchive('a.zip', played('At least one error was detected in a.zip.').run, 'linux', {})).toThrow('At least one error')
  })

  it('is the tar of Windows there, which reads every entry whole before the names are listed', () => {
    const sound = played('page.md\n')
    const tar = 'D:\\Windows\\System32\\tar.exe'
    expect(testArchive('a.zip', sound.run, 'win32', { SystemRoot: 'D:\\Windows' })).toBe('page.md\n')
    readArchiveEntry('a.zip', 'page.md', sound.run, 'win32', { SystemRoot: 'D:\\Windows' })
    expect(sound.calls).toEqual([`${tar} -xOf a.zip`, `${tar} -tf a.zip`, `${tar} -xOf a.zip page.md`])
    expect(readFileSync(join(__dirname, 'smoke-markdown.ts'), 'utf8')).not.toContain('unzip\'')
  })
})

describe('the Command key of a synthesized click', () => {
  it('is Control outside macOS', () => {
    expect(primaryModifier('darwin')).toBe('meta')
    for (const platform of ['win32', 'linux']) expect(primaryModifier(platform)).toBe('control')
  })

  it('is not written as meta in the suites that run on the three systems', () => {
    // A list of modifiers written out with 'meta' in it, wherever it stands in the list; a type (`Array<'shift' | 'meta'>`) is not one.
    const written = /\[(?:\s*'(?:shift|alt|control)'\s*,)*\s*'meta'\s*[\],]|meta: true/
    const files = readdirSync(__dirname).filter((file) => /^smoke.*\.ts$/.test(file) && !file.endsWith('.test.ts') && file !== 'smoke-kit.ts')
    expect(files.length).toBeGreaterThan(30)
    for (const file of files) expect(readFileSync(join(__dirname, file), 'utf8'), file).not.toMatch(written)
  })
})

describe('the focus before a menu entry is clicked', () => {
  const waitFor = async (condition: () => boolean | Promise<boolean>): Promise<boolean> => {
    for (let turn = 0; turn < 3; turn++) if (await condition()) return true
    return false
  }

  it('waits for a focus that moves after the call, as under X11', async () => {
    const win = { focus: () => undefined }
    const other = {}
    const answers = [other, other, other, win]
    expect(await focusForMenu(win, () => answers.shift() ?? win, waitFor)).toBe(true)
  })

  it('refuses the click while another window keeps the focus: closing the main one would quit the application', async () => {
    let asked = 0
    const other = {}
    expect(await focusForMenu({ focus: () => void asked++ }, () => other, waitFor)).toBe(false)
    expect(asked).toBe(1)
  })

  it('takes no focus when no window has it', async () => {
    let asked = 0
    expect(await focusForMenu({ focus: () => void asked++ }, () => null, waitFor)).toBe(true)
    expect(asked).toBe(0)
  })

  it('is what guards « Close Window » in the windows suite', () => {
    expect(readFileSync(join(__dirname, 'smoke-windows.ts'), 'utf8')).toContain("if (await focusForMenu(priv, () => BrowserWindow.getFocusedWindow(), waitFor)) menuItem('Fermer la fenêtre')?.click()")
  })
})

describe('a check that a file is private', () => {
  const made = (wanted: 'owner' | 'closed', platform: string, mode: number | null) => {
    const seen: Array<[string, boolean, string | undefined]> = []
    checkPrivateFile((name, ok, detail) => void seen.push([name, ok, detail]), 'private', '/f', wanted, platform, () => mode)
    return seen[0]!
  }

  it('reads the mode on macOS and Linux', () => {
    expect(made('owner', 'linux', 0o100600)[1]).toBe(true)
    expect(made('owner', 'darwin', 0o100400)[1]).toBe(false)
    expect(made('closed', 'darwin', 0o100400)[1]).toBe(true)
    expect(made('closed', 'linux', 0o100644)[1]).toBe(false)
  })

  it('says it did not check the mode on Windows, which has none', () => {
    expect(made('owner', 'win32', 0o100666)).toEqual(['private', true, skippedBecause('Windows has no file mode to read')])
  })

  it('fails on a missing file, on Windows too', () => {
    expect(made('owner', 'win32', null)[1]).toBe(false)
    expect(made('closed', 'linux', null)[1]).toBe(false)
  })
})

describe('what the engine suites expect of each system', () => {
  it('keeps the value of the Mac on a Mac and takes the other elsewhere', () => {
    expect(onMac('⌘O', 'Ctrl+O', 'darwin')).toBe('⌘O')
    expect(onMac('⌘O', 'Ctrl+O', 'linux')).toBe('Ctrl+O')
    expect(onMac('⌘O', 'Ctrl+O', 'win32')).toBe('Ctrl+O')
  })

  it('makes a check where the system has what it looks at, a failure included', () => {
    const written: unknown[][] = []
    checkWhere((...args) => written.push(args), true, 'no share sheet')('share', false, 'greyed out')
    expect(written).toEqual([['share', false, 'greyed out']])
  })

  it('writes it as skipped, with why, where the system has not', () => {
    const written: unknown[][] = []
    checkWhere((...args) => written.push(args), false, 'no share sheet')('share', false, 'greyed out')
    expect(written).toEqual([['share', true, skippedBecause('no share sheet')]])
  })

  it('takes out of a menu the entries of macOS, elsewhere only', () => {
    const entries = ['Réglages…', 'Partager Lucium', 'Services', 'Quitter Lucium']
    expect(menuEntriesOn(entries, 'darwin')).toEqual(entries)
    expect(menuEntriesOn(entries, 'linux')).toEqual(['Réglages…', 'Quitter Lucium'])
    expect(menuEntriesOn(entries, 'win32')).toEqual(['Réglages…', 'Quitter Lucium'])
  })

  it('names an application that the system accepts, under the same name', () => {
    for (const system of PLATFORM_IDS) {
      const path = applicationOf('Preview', system)
      expect(isApplicationPath(path, system), path).toBe(true)
      expect(applicationName(path)).toBe('Preview')
    }
    expect(applicationOf('Preview', 'darwin')).toBe('/Applications/Preview.app')
  })
})

describe('the cookie database a locked file of the profile is', () => {
  it('names the session of a cookie database, with either separator, and nothing else', () => {
    expect(['Network/Cookies', 'Network\\Cookies-journal', 'Partitions\\work%20one\\Network\\Cookies'].map(cookiePartitionOf)).toEqual(['', '', 'work one'])
    // Any other locked file has no session to be read through: the check that looks for a secret on disk must fail on it.
    for (const other of ['Local Storage/leveldb/LOCK', 'state.json', 'Network/Cookies.bak', 'Cookies', 'x/Network/Cookies']) expect(cookiePartitionOf(other), other).toBeNull()
  })
})

describe('windowOfPage', () => {
  const windowShowing = (url: string, destroyed = false) => ({ isDestroyed: () => destroyed, webContents: { getURL: () => url }, title: 'Lucium' })

  it('finds a small window by the page it shows, whatever its title is at that moment', () => {
    // The window of the task manager is named « Lucium » (the page's own title) between the load and the first snapshot: a search by title loses it.
    const task = windowShowing('file:///app/out/renderer/taskmanager.html')
    const settings = windowShowing('file:///app/out/renderer/settings.html?x=1#pane')
    const others = [windowShowing('http://localhost:5173/index.html'), windowShowing('')]
    expect(windowOfPage([...others, task, settings], 'taskmanager')).toBe(task)
    expect(windowOfPage([...others, task, settings], 'settings')).toBe(settings)
    expect(windowOfPage([...others, task], 'settings')).toBeUndefined()
  })

  it('takes the page at its address, not a page that only ends alike, and skips a destroyed window', () => {
    expect(windowOfPage([windowShowing('file:///app/out/renderer/not-taskmanager.html')], 'taskmanager')).toBeUndefined()
    expect(windowOfPage([windowShowing('file:///app/out/renderer/taskmanager.html', true)], 'taskmanager')).toBeUndefined()
  })
})

describe('keyboardIn', () => {
  it('waits until the keyboard is where the keys are going, and says no when it never gets there', async () => {
    const places = ['INPUT#field', 'INPUT#field', 'bar']
    let looks = 0
    const arrived = keyboardIn(async () => places[Math.min(looks++, places.length - 1)]!, 'bar', waiterOf(1000, 5))
    await vi.advanceTimersByTimeAsync(30)
    expect(await arrived).toBe(true)
    expect(looks).toBe(3)
    const never = keyboardIn(async () => 'BODY', 'bar', waiterOf(20, 5), 20)
    await vi.advanceTimersByTimeAsync(50)
    expect(await never).toBe(false)
  })
})

describe('the checks that wait for a window or a bubble', () => {
  const source = (name: string) => readFileSync(join(__dirname, name), 'utf8')

  it('the surface check finds the Settings window and the task manager by their page, never by a title that changes while they load', () => {
    const sec1 = source('smoke-sec1.ts')
    expect(sec1).toContain("windowOfPage(BrowserWindow.getAllWindows(), 'taskmanager')")
    expect(sec1).toContain("windowOfPage(BrowserWindow.getAllWindows(), 'settings')")
    expect(sec1).not.toMatch(/getTitle\(\) === '(Gestionnaire de tâches|Réglages)'/)
  })

  it('the bubble delay is timed from the instant the page saw the pointer enter, not from the move that was sent', () => {
    const media = source('smoke-iso-media.ts')
    expect(media).toContain('window.__enteredAt')
    expect(media).toContain('const waited = Date.now() - enteredAt')
    expect(media).not.toContain('const waited = Date.now() - restAt')
  })

  it('the pointer leaves « next » before the move that is timed: the row that unfolds lands under the pointer that opened the bar', () => {
    const media = source('smoke-iso-media.ts')
    const bubbles = media.slice(media.indexOf('bubbles: after about 1.5 s'))
    expect(bubbles).toMatch(/\.mp-header`\)\)\?\.h === 32\)[\s\S]*await hoverOn\(\(await button\(musicTab, 'mp-toggle'\)\)!\)[\s\S]*const restAt = Date\.now\(\)/)
    expect(bubbles).toContain('askedFromEntry >= 1450')
  })

  it('a panel that Escape left open says where the keyboard was and which keys its page heard', () => {
    const a11y = source('smoke-a11y.ts')
    expect(a11y).toMatch(/const before = await keyboard\(\)\s+pressKey\('Escape'\)/)
    expect(a11y).toContain('after ${await keyboard()}')
    expect(a11y).toContain('closed === true, escapeDetails[name.slice(7)]')
  })

  it('a failed private Markdown export says whether it copied, and how far its window was', () => {
    expect(source('smoke-markdown.ts')).toContain('copied: privateCopied, windowShown: opened.win.isVisible(), interfaceLoading: opened.win.webContents.isLoading()')
  })

  it('the private window of the Markdown check waits for the bar to hold the keyboard before it presses a key', () => {
    expect(source('smoke-markdown.ts')).toContain("keyboardIn(() => focusInfo(privateTab), 'bar', waitFor)")
  })

  it('it also waits for the page to have drawn a frame, and says which keys the page heard when it fails', () => {
    const markdown = source('smoke-markdown.ts')
    expect(markdown).toMatch(/const privatePainted = [\s\S]*requestAnimationFrame\(\(\) => requestAnimationFrame[\s\S]*await pressBarButton\(privateTab, BLOCKS\.save\)/)
    expect(markdown).toContain('painted: privatePainted, heard: privateHeard')
  })

  it('a late bubble says which step of its window took the time', () => {
    const media = source('smoke-iso-media.ts')
    for (const step of ['draw asked', 'drawn', 'placed', 'shown']) expect(media).toContain(`noteStep('${step}')`)
    expect(media).toContain('window ${JSON.stringify(steps)}')
  })
})

describe('waitForBubble', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  /** The bubble on screen over time: each entry is [from which millisecond, the text it shows]. */
  const bubbleOver = (...shown: Array<[number, string]>) => {
    const from = Date.now()
    return async () => shown.filter(([at]) => Date.now() - from >= at).at(-1)?.[1] ?? null
  }
  const run = async (shown: () => Promise<string | null>) => {
    const said = waitForBubble(shown, 'no previous track')
    await vi.runAllTimersAsync()
    return said
  }

  // 1.5 s of wait of the interface, then 2.55 s to draw: what Smoke run 53009572634 measured.
  it('waits for a bubble its window draws late', async () => {
    expect(await run(bubbleOver([4100, 'no previous track']))).toMatchObject({ ok: true, seen: 'no previous track' })
  })

  it('does not take the bubble of another button for the one it waits for', async () => {
    const said = await run(bubbleOver([0, 'no video'], [1500, 'no previous track']))
    expect(said.ok).toBe(true)
    expect(said.ms).toBeGreaterThanOrEqual(1500)
  })

  it('fails when the bubble never says it, and keeps what it said', async () => {
    expect(await run(bubbleOver([0, 'no video']))).toMatchObject({ ok: false, seen: 'no video' })
    expect(await run(bubbleOver())).toMatchObject({ ok: false, seen: null })
  })

  it('is what the check of a dimmed button waits with', () => {
    expect(readFileSync(join(__dirname, 'smoke-iso-media.ts'), 'utf8')).toMatch(/waitForBubble\([^\n]*MEDIA_TEXT\.noPrevious\)/)
  })
})

describe('removeScratchDir', () => {
  it('removes a folder with what it holds', async () => {
    const dir = tempDir('lucium-scratch-test-')
    writeFileSync(join(dir, 'file.txt'), 'x')
    await removeScratchDir(dir)
    expect(existsSync(dir)).toBe(false)
  })

  it('tries the whole removal again after a pause, and stops once it works', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const remove = vi.fn().mockRejectedValueOnce(new Error('ENOTEMPTY')).mockResolvedValue(undefined)
    const waits: number[] = []
    await removeScratchDir('/scratch/busy', remove, async (ms) => void waits.push(ms))
    expect(remove).toHaveBeenCalledTimes(2)
    expect(waits).toEqual([200])
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('says which folder stays and why, and does not throw, after a bounded number of tries', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const refused = new Error('ENOTEMPTY')
    const remove = vi.fn(() => Promise.reject(refused))
    const waits: number[] = []
    await expect(removeScratchDir('/scratch/stuck', remove, async (ms) => void waits.push(ms))).resolves.toBeUndefined()
    expect(remove).toHaveBeenCalledTimes(6)
    expect(waits.reduce((sum, ms) => sum + ms, 0)).toBe(3000)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('/scratch/stuck'), refused)
    warn.mockRestore()
  })
})

describe('a click that closes its own window', () => {
  /** A window that is gone as soon as it is clicked: a script still running then gets no answer back. */
  function closingWindow(found = true) {
    const window = { closed: false }
    const item = found ? { click: () => void (window.closed = true) } : null
    const contents = {
      executeJavaScript: async (script: string): Promise<unknown> => {
        const value: unknown = runInNewContext(script, { item, setTimeout })
        if (window.closed) throw new Error('Render frame was disposed before the request completed')
        return value
      }
    }
    return { window, contents }
  }

  it('has the answer of the script before the click closes the window', async () => {
    const { window, contents } = closingWindow()
    await expect(clickThatCloses(contents, 'item')).resolves.toBe(0)
    await vi.waitFor(() => expect(window.closed).toBe(true))
  })

  it('is rejected when there is nothing to click', async () => {
    await expect(clickThatCloses(closingWindow(false).contents, 'item')).rejects.toThrow('nothing to click')
  })
})

describe('asksBeforeOpening', () => {
  it('counts one question for each file that can run on Linux, and none elsewhere', () => {
    expect(PLATFORM_IDS.map((platform) => [platform, asksBeforeOpening(2, platform)])).toEqual([
      ['darwin', 0],
      ['win32', 0],
      ['linux', 2]
    ])
  })
})

describe('the shortcut the menu shows for Back', () => {
  it('is ⌘[ on a Mac and Alt+Left elsewhere', () => {
    expect(PLATFORM_IDS.map((platform) => [platform, backAccelerator(platform)])).toEqual([
      ['darwin', 'CmdOrCtrl+['],
      ['win32', 'Alt+Left'],
      ['linux', 'Alt+Left']
    ])
  })

  it('is the one the application menu takes', () => {
    for (const platform of PLATFORM_IDS) expect(backAccelerator(platform)).toBe(effectiveAccelerator('back', {}, platform))
  })
})

describe('lostWorkers', () => {
  it('counts a worker that starts again as still there, and names the ones that do not with why', async () => {
    const answers = lostWorkers(
      [
        { scope: 'chrome-extension://idle/', start: async () => ({}) },
        { scope: 'chrome-extension://erased/', start: () => Promise.reject(new Error('no registration')) },
        { scope: 'chrome-extension://silent/', start: () => new Promise(() => undefined) }
      ],
      20
    )
    await vi.advanceTimersByTimeAsync(20)
    const lost = await answers
    expect(lost).toEqual(['chrome-extension://erased/: no registration', 'chrome-extension://silent/: no answer in 20 ms'])
  })
})
