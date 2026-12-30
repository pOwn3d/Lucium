// The boxes of the system that hang on a window (window-sheets.ts): a page that asks for full screen meanwhile is answered once the last one is gone.
// That macOS takes no window with a sheet into full screen is shown by the engine check (smoke-fullscreen.ts); the handler is in permission-guards.test.ts.

import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hasSheet, onceWithoutSheet, watchSheets } from './window-sheets'

function madeWindow() {
  const app = new EventEmitter()
  watchSheets(app as never)
  const window = new EventEmitter()
  app.emit('browser-window-created', {}, window)
  const answers: boolean[] = []
  return { window, answers, ask: () => onceWithoutSheet(window as never, (free) => void answers.push(free)) }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('a request that a sheet on the window would lose', () => {
  it('goes on at once when nothing hangs on the window', () => {
    const { answers, ask } = madeWindow()
    ask()
    expect(answers).toEqual([true])
  })

  it('waits for the box to close, then goes on once', () => {
    const { window, answers, ask } = madeWindow()
    window.emit('sheet-begin')
    ask()
    vi.runAllTimers()
    expect(answers).toEqual([])
    window.emit('sheet-end')
    vi.runAllTimers()
    expect(answers).toEqual([true])
    window.emit('sheet-begin')
    window.emit('sheet-end')
    vi.runAllTimers()
    expect(answers).toEqual([true])
  })

  it('waits for the box that comes right behind the first one', () => {
    const { window, answers, ask } = madeWindow()
    window.emit('sheet-begin')
    ask()
    window.emit('sheet-end')
    window.emit('sheet-begin')
    vi.runAllTimers()
    expect(answers).toEqual([])
    window.emit('sheet-end')
    vi.runAllTimers()
    expect(answers).toEqual([true])
  })

  it('is refused when the window closes with its box, and leaves no listener behind', () => {
    const { window, answers, ask } = madeWindow()
    window.emit('sheet-begin')
    const before = window.listenerCount('sheet-end')
    ask()
    window.emit('sheet-end')
    window.emit('closed')
    vi.runAllTimers()
    expect(answers).toEqual([false])
    expect([window.listenerCount('sheet-end'), window.listenerCount('closed')]).toEqual([before, 0])
  })

  it('counts each window apart, and an end without a beginning is no debt', () => {
    const one = madeWindow()
    const other = madeWindow()
    one.window.emit('sheet-end')
    one.window.emit('sheet-begin')
    expect([hasSheet(one.window), hasSheet(other.window)]).toEqual([true, false])
  })
})
