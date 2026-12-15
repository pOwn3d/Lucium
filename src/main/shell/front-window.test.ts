// A new private window comes to the front with the focus (SPEC § 20.6), and windows.ts does it before the command bar of a private window opens.

import { describe, expect, it } from 'vitest'
import { bringToFront, type FrontableWindow } from './front-window'
import windowsSource from './windows.ts?raw'

function fake(over: Partial<{ destroyed: boolean; minimized: boolean }> = {}): FrontableWindow & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    isDestroyed: () => over.destroyed === true,
    isMinimized: () => over.minimized === true,
    restore: () => void calls.push('restore'),
    show: () => void calls.push('show'),
    moveTop: () => void calls.push('moveTop'),
    focus: () => void calls.push('focus')
  }
}

describe('bringToFront', () => {
  it('shows the window over the others and gives it the focus, in that order', () => {
    const win = fake()
    expect(bringToFront(win)).toBe(true)
    expect(win.calls).toEqual(['show', 'moveTop', 'focus'])
  })

  it('brings a minimised window back first', () => {
    const win = fake({ minimized: true })
    bringToFront(win)
    expect(win.calls).toEqual(['restore', 'show', 'moveTop', 'focus'])
  })

  it('does nothing for a window that is gone, and says so', () => {
    const win = fake({ destroyed: true })
    expect(bringToFront(win)).toBe(false)
    expect(win.calls).toEqual([])
  })
})

describe('the private window of the window manager', () => {
  it('is brought to the front before the command bar opens over it', () => {
    const body = windowsSource.slice(windowsSource.indexOf('private openCommandBarWhenReady'), windowsSource.indexOf('/** A private window; it opens'))
    expect(body).toMatch(/bringToFront\(win\)[\s\S]*openOverlay/)
    expect(body).toContain('foreground')
  })

  it('is asked for the foreground where it is opened, and the other windows are not', () => {
    const start = windowsSource.indexOf('private openEphemeral(')
    const body = windowsSource.slice(start, windowsSource.indexOf('private keepGuestTitle', start))
    expect(start).toBeGreaterThan(-1)
    expect(body).toContain('this.openCommandBarWhenReady(win, overlay, browser, true)')
    // A normal window opens behind nothing: it keeps the call without the flag.
    expect(windowsSource).toContain('this.openCommandBarWhenReady(win, overlay, browser)\n')
  })
})
