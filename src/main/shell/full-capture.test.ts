import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CaptureJob } from '../engine/port-page'
import { CAPTURE_NOTICE_DELAY_MS, cancellableCapture } from './full-capture'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

/** A capture held until the test ends it; like the engine, it rejects with the reason of an abort. */
function world() {
  let job!: CaptureJob
  let cut!: (max: number) => void
  let finish!: () => void
  const page = {
    capture: (_full: boolean, _region: undefined, onCut?: (max: number) => void, asked?: CaptureJob) => {
      job = asked!
      cut = onCut!
      return new Promise<Buffer>((done, fail) => {
        finish = () => done(Buffer.from('png'))
        job.signal.addEventListener('abort', () => fail(job.signal.reason))
      })
    }
  }
  const listeners = new Set<(key: { type: string; key: string }) => void>()
  const calls: string[] = []
  let cancel: () => void = () => {}
  const made = cancellableCapture(
    {
      show: (message, action, _durationMs, more) => {
        calls.push(`show ${message} [${action.label}] ${more.progress.done}`)
        cancel = action.run
        return 7
      },
      revise: (id, _message, more) => calls.push(`revise ${id} ${more.progress.done}`),
      dismiss: (id) => calls.push(`dismiss ${id}`),
      cut: (max) => calls.push(`cut ${max}`),
      keys: [(listener) => (listeners.add(listener), () => void listeners.delete(listener))]
    },
    page
  )
  return {
    made,
    calls,
    listeners,
    cancel: () => cancel(),
    finish: () => finish(),
    cut: (max: number) => cut(max),
    progress: (value: number) => job.progress!(value),
    press: (key: string, type = 'keyDown') => listeners.forEach((listener) => listener({ type, key }))
  }
}

describe('the notice of a full-page capture', () => {
  it('shows nothing for a capture that ends within a second', async () => {
    const w = world()
    await vi.advanceTimersByTimeAsync(CAPTURE_NOTICE_DELAY_MS - 1)
    w.finish()
    expect(String(await w.made)).toBe('png')
    await vi.advanceTimersByTimeAsync(5000)
    expect(w.calls).toEqual([])
    expect(w.listeners.size).toBe(0)
  })

  it('shows its bar and its button past a second, and goes when the capture ends; the cut is told after', async () => {
    const w = world()
    await vi.advanceTimersByTimeAsync(CAPTURE_NOTICE_DELAY_MS)
    w.cut(200000)
    w.progress(50)
    w.finish()
    expect(String(await w.made)).toBe('png')
    expect(w.calls).toEqual(['show Capture de la page entière… [Annuler (Échap)] 0', 'revise 7 50', 'dismiss 7', 'cut 200000'])
  })

  it('gives nothing when cancelled by the button', async () => {
    const w = world()
    await vi.advanceTimersByTimeAsync(CAPTURE_NOTICE_DELAY_MS)
    w.cancel()
    expect(await w.made).toBeNull()
  })

  it('gives nothing when cancelled by Escape, and takes the notice away at once', async () => {
    const w = world()
    await vi.advanceTimersByTimeAsync(CAPTURE_NOTICE_DELAY_MS)
    w.press('Escape')
    expect(w.calls.at(-1)).toBe('dismiss 7')
    expect(await w.made).toBeNull()
    expect(w.listeners.size).toBe(0)
  })

  it('takes Escape before the notice too, and no other key', async () => {
    const w = world()
    w.press('a')
    w.press('Escape', 'keyUp')
    let ended = false
    void w.made.then(() => (ended = true))
    await vi.advanceTimersByTimeAsync(10)
    expect(ended).toBe(false)
    w.press('Escape')
    expect(await w.made).toBeNull()
    await vi.advanceTimersByTimeAsync(5000)
    expect(w.calls).toEqual([])
  })

  it('gives nothing when cancelled after the picture was already made', async () => {
    const w = world()
    w.finish()
    w.press('Escape')
    expect(await w.made).toBeNull()
  })

  it('passes on a failure that is no cancel', async () => {
    const made = cancellableCapture({ show: () => 1, revise: () => {}, dismiss: () => {}, cut: () => {}, keys: [] }, { capture: () => Promise.reject(new Error('shot failed')) })
    await expect(made).rejects.toThrow('shot failed')
  })
})
