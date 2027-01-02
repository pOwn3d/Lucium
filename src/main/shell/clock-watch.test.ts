// A clock set ahead made the archive and the purges take everything at launch.

import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { purgeCutoff } from '@shared/history-range'
import { defaultSettings } from '@shared/model'
import { ARCHIVE_PASS_GAP_MS, FINAL_PASS_GAP_MS, clockGapMs, heldGapMs, parseLastSeen } from '@shared/clock-jump'
import { tempDir } from '../temp-dir'
import { ClockWatch, diskClockIo, runDatedPass, setClockWatch, startClockWatch } from './clock-watch'

const DAY = 24 * 60 * 60 * 1000
const T0 = 1_800_000_000_000

function run(last: string | null, now: number) {
  const clock = { now, file: last }
  const watch = new ClockWatch({ read: () => clock.file, write: (text) => void (clock.file = text), now: () => clock.now })
  const pass = vi.fn()
  const answers: Array<() => void> = []
  const ask = vi.fn((_days: number, dateIsRight: () => void) => void answers.push(dateIsRight))
  return { clock, watch, pass, ask, answers }
}

afterEach(() => {
  setClockWatch(null)
  vi.restoreAllMocks()
})

describe('the passes by date and the clock', () => {
  it('run at once after a usual absence, on the first launch, and when the clock went back', () => {
    for (const last of [String(T0 - FINAL_PASS_GAP_MS + 1), null, 'not a time', String(T0 + 30 * DAY)]) {
      const w = run(last, T0)
      w.watch.run('purge', FINAL_PASS_GAP_MS, w.pass, w.ask)
      expect(w.pass, String(last)).toHaveBeenCalledTimes(1)
      expect(w.ask).not.toHaveBeenCalled()
    }
  })

  it('wait when the clock jumped, ask once with the days, and run once the date is said right', () => {
    const w = run(String(T0 - 10 * DAY), T0)
    const second = vi.fn()
    w.watch.run('purge', FINAL_PASS_GAP_MS, w.pass, w.ask)
    w.watch.run('purge', FINAL_PASS_GAP_MS, w.pass, w.ask)
    w.watch.run('archive', ARCHIVE_PASS_GAP_MS, second, w.ask)
    expect(w.pass).not.toHaveBeenCalled()
    expect(second).not.toHaveBeenCalled()
    expect(w.ask).toHaveBeenCalledExactlyOnceWith(10, expect.any(Function))
    w.answers[0]!()
    expect(w.pass).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
    expect(w.clock.file).toBe(String(T0))
    w.watch.run('purge', FINAL_PASS_GAP_MS, w.pass, w.ask)
    expect(w.pass).toHaveBeenCalledTimes(2)
  })

  it('do not take the date in doubt for the last one: without an answer, the next launch asks again', () => {
    const w = run(String(T0 - 10 * DAY), T0)
    w.watch.run('purge', FINAL_PASS_GAP_MS, w.pass, w.ask)
    w.watch.note()
    expect(w.clock.file).toBe(String(T0 - 10 * DAY))
  })

  it('go on by themselves once the clock is put right', () => {
    const w = run(String(T0), T0 + 10 * DAY)
    w.watch.run('purge', FINAL_PASS_GAP_MS, w.pass, w.ask)
    w.clock.now = T0 + 60_000
    w.watch.run('purge', FINAL_PASS_GAP_MS, w.pass, w.ask)
    expect(w.pass).toHaveBeenCalledTimes(1)
    w.watch.note()
    expect(w.clock.file).toBe(String(T0 + 60_000))
  })

  // The beat runs before the hourly purge: it took the jumped date for the last one, and the purge then saw no jump.
  it('purge nothing when the clock is set ahead while Lucium runs, and purge the old pages while it is right', () => {
    vi.useFakeTimers()
    const HOUR = 60 * 60_000
    const w = run(null, T0)
    let pages = [T0 - 40 * DAY, T0 - DAY]
    const purge = () => {
      pages = pages.filter((visited) => visited >= purgeCutoff(30, w.clock.now)!)
    }
    const beat = setInterval(() => w.watch.note(), HOUR)
    const pass = setInterval(() => w.watch.run('history', FINAL_PASS_GAP_MS, purge, w.ask), HOUR)
    const tick = (ahead = 0) => {
      w.clock.now += HOUR + ahead
      vi.advanceTimersByTime(HOUR)
    }
    tick()
    expect(pages).toEqual([T0 - DAY])
    tick(90 * DAY)
    tick()
    expect(pages).toEqual([T0 - DAY])
    expect(w.ask).toHaveBeenCalledExactlyOnceWith(90, expect.any(Function))
    w.answers[0]!()
    expect(pages).toEqual([])
    expect(w.clock.file).toBe(String(w.clock.now))
    clearInterval(beat)
    clearInterval(pass)
    vi.useRealTimers()
  })

  it('keep the time as the watch starts: an absence just under the gap does not grow by the hour until the first beat', () => {
    const HOUR = 60 * 60_000
    const clock = { now: T0, file: String(T0 - FINAL_PASS_GAP_MS + HOUR / 2) }
    const watch = startClockWatch({ read: () => clock.file, write: (text) => void (clock.file = text), now: () => clock.now }, () => FINAL_PASS_GAP_MS)
    const pass = vi.fn()
    const ask = vi.fn()
    runDatedPass('history', FINAL_PASS_GAP_MS, pass, ask)
    clock.now += HOUR
    watch.note()
    runDatedPass('history', FINAL_PASS_GAP_MS, pass, ask)
    expect(ask).not.toHaveBeenCalled()
    expect(pass).toHaveBeenCalledTimes(2)
  })

  it('ask again at the next jump when the clock was put right without an answer', () => {
    const w = run(String(T0), T0 + 90 * DAY)
    w.watch.run('history', FINAL_PASS_GAP_MS, w.pass, w.ask)
    w.clock.now = T0 + 60_000
    w.watch.run('history', FINAL_PASS_GAP_MS, w.pass, w.ask)
    w.watch.note()
    w.clock.now += 5 * DAY
    w.watch.run('history', FINAL_PASS_GAP_MS, w.pass, w.ask)
    expect(w.pass).toHaveBeenCalledTimes(1)
    expect(w.ask.mock.calls.map(([days]) => days)).toEqual([90, 5])
  })

  // The function was switched off since, or its pass comes once a day only: it must not keep the time from moving.
  it('keep the time again once the clock is right, even when a pass that waited does not come back', () => {
    const w = run(String(T0), T0 + 90 * DAY)
    w.watch.run('permissions', FINAL_PASS_GAP_MS, w.pass, w.ask)
    w.clock.now = T0 + 60_000
    w.watch.note()
    expect(w.clock.file).toBe(String(T0 + 60_000))
    expect(w.pass).not.toHaveBeenCalled()
    w.clock.now += 5 * DAY
    w.watch.run('history', FINAL_PASS_GAP_MS, w.pass, w.ask)
    expect(w.ask).toHaveBeenCalledTimes(2)
  })

  it('keep a pass waiting while the clock is right for the archive only', () => {
    const w = run(String(T0), T0 + 5 * DAY)
    const archive = vi.fn()
    w.watch.run('history', FINAL_PASS_GAP_MS, w.pass, w.ask)
    w.watch.run('archive', ARCHIVE_PASS_GAP_MS, archive, w.ask)
    w.watch.note()
    expect(archive).toHaveBeenCalledTimes(1)
    expect(w.clock.file).toBe(String(T0))
    w.answers[0]!()
    expect(w.pass).toHaveBeenCalledTimes(1)
  })

  it('keep the time after a jump no pass that is on would wait for: nothing would ever ask to move it again', () => {
    const off = { ...defaultSettings(), autoArchiveHours: 0, historyKeepDays: 0, forgetUnusedPermissionsDays: 0, profiles: {} }
    expect(heldGapMs(off)).toBe(Number.POSITIVE_INFINITY)
    expect(heldGapMs({ ...off, autoArchiveHours: 12 })).toBe(ARCHIVE_PASS_GAP_MS)
    expect(heldGapMs({ ...off, autoArchiveHours: 12, historyKeepDays: 30 })).toBe(FINAL_PASS_GAP_MS)
    expect(heldGapMs({ ...off, forgetUnusedPermissionsDays: 90 })).toBe(FINAL_PASS_GAP_MS)
    const clock = { now: T0 + FINAL_PASS_GAP_MS, file: String(T0) }
    const io = { read: () => clock.file, write: (text: string) => void (clock.file = text), now: () => clock.now }
    for (const [held, kept] of [[FINAL_PASS_GAP_MS, T0], [ARCHIVE_PASS_GAP_MS, clock.now], [Number.POSITIVE_INFINITY, clock.now]] as const) {
      clock.file = String(T0)
      new ClockWatch(io, () => held).note()
      expect(clock.file, String(held)).toBe(String(kept))
    }
  })

  it('say when the time cannot be kept, and go on', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const watch = new ClockWatch({ read: () => null, write: () => { throw new Error('disk full') }, now: () => T0 })
    watch.note()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('say when the time kept cannot be read, and not when there is none yet', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const dir = tempDir('lucium-clock-')
    expect(diskClockIo(join(dir, 'none')).read()).toBeNull()
    expect(warn).not.toHaveBeenCalled()
    // A folder where the file should be.
    expect(diskClockIo(dir).read()).toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('run without a watch (the engine test, the demonstration)', () => {
    const pass = vi.fn()
    runDatedPass('purge', FINAL_PASS_GAP_MS, pass, () => undefined)
    expect(pass).toHaveBeenCalledTimes(1)
  })

  it('reads a time and nothing else', () => {
    expect(parseLastSeen(' 1800000000000\n')).toBe(T0)
    for (const bad of ['', '-5', '0', '1e30', '12.5', '99999999999999999999']) expect(parseLastSeen(bad), bad).toBeNull()
    expect(clockGapMs(null, T0)).toBe(0)
  })
})
