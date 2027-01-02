// When Lucium last ran, kept in a small file of the data folder (a time, nothing else), to hold the passes that take something away by date when the clock of
// the computer jumped ahead since (shared/clock-jump.ts). The person is asked once per run; until the answer nothing is taken, and the time kept does not
// move, so that the next launch asks again rather than taking the wrong date for the last one.

import { readFileSync } from 'node:fs'
import { FINAL_PASS_GAP_MS, clockGapMs, gapDays, parseLastSeen } from '@shared/clock-jump'
import { replaceFileDurably } from '../durable-write'

export const LAST_SEEN_FILE = 'last-seen.time'
/** How often the time is written while Lucium runs: a crash makes the gap look longer by this much at most. */
export const LAST_SEEN_EVERY_MS = 60 * 60_000

export interface ClockIo {
  read(): string | null
  write(text: string): void
  now(): number
}

export const diskClockIo = (path: string): ClockIo => ({
  read: () => {
    try {
      return readFileSync(path, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`[clock] ${LAST_SEEN_FILE} cannot be read, a jump of the clock will not be seen:`, error)
      return null
    }
  },
  write: (text) => replaceFileDurably(path, text),
  now: Date.now
})

export class ClockWatch {
  private lastSeen: number | null
  /** The passes that wait for the answer, by name: each runs once when it comes. */
  private readonly waiting = new Map<string, () => void>()
  private asked = false

  /** `heldFrom`: the gap from which a pass that is on waits (shared/clock-jump.ts `heldGapMs`), read at each beat. */
  constructor(private readonly io: ClockIo, private readonly heldFrom: () => number = () => FINAL_PASS_GAP_MS) {
    this.lastSeen = parseLastSeen(io.read() ?? '')
  }

  /** Runs `pass`, or keeps it for the answer when the clock moved by `gapMs` or more since Lucium last ran. `ask` is given the number of days, once per run. */
  run(name: string, gapMs: number, pass: () => void, ask: (days: number, dateIsRight: () => void) => void): void {
    const gap = clockGapMs(this.lastSeen, this.io.now())
    if (gap < gapMs) {
      // The clock was put right meanwhile: nothing waits any more.
      this.waiting.delete(name)
      return pass()
    }
    this.waiting.set(name, pass)
    if (this.asked) return
    this.asked = true
    ask(gapDays(gap), () => this.dateIsRight())
  }

  private dateIsRight(): void {
    const passes = [...this.waiting.values()]
    this.waiting.clear()
    this.asked = false
    this.keep()
    for (const pass of passes) pass()
  }

  /**
   * Keeps the time of now, at each beat and at the end of the run. Not while a pass waits, nor after a jump a pass would wait for: that date is the one in
   * doubt. The beat comes before the passes: taking the date then would hide from them a clock set ahead while Lucium runs.
   */
  note(): void {
    if (this.waiting.size > 0 || clockGapMs(this.lastSeen, this.io.now()) >= this.heldFrom()) return
    this.keep()
  }

  private keep(): void {
    this.lastSeen = this.io.now()
    try {
      this.io.write(String(this.lastSeen))
    } catch (error) {
      console.warn(`[clock] ${LAST_SEEN_FILE} cannot be written, a jump of the clock may be missed or seen too long at the next launch:`, error)
    }
  }
}

let current: ClockWatch | null = null
export const setClockWatch = (watch: ClockWatch | null): void => {
  current = watch
}
/** Runs `pass` under the watch of this run; at once when there is none (the engine test, the demonstration). */
export const runDatedPass = (...args: Parameters<ClockWatch['run']>): void => (current ? current.run(...args) : args[2]())
