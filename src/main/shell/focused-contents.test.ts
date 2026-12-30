// The contents that have the keyboard: a hidden tab that still says it is focused (macOS) must not be taken for the page on screen.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({ browser: null as unknown, base: null as unknown, windows: [] as unknown[], all: [] as Array<{ isFocused: () => boolean }> }))
vi.mock('electron', () => ({
  BrowserWindow: { getFocusedWindow: () => electron.browser },
  BaseWindow: { getFocusedWindow: () => electron.base, getAllWindows: () => electron.windows },
  // As Electron does: the first that says it is focused.
  webContents: { getFocusedWebContents: () => electron.all.find((contents) => contents.isFocused()) ?? null }
}))
const { focusedContents } = await import('./focused-contents')

const contents = (focused: boolean, destroyed = false, devToolsWebContents: unknown = null) => ({ isFocused: () => focused, isDestroyed: () => destroyed, devToolsWebContents })
const view = (own?: ReturnType<typeof contents>, children: unknown[] = []) => ({ ...(own ? { webContents: own } : {}), children })
const windowOf = (ui: ReturnType<typeof contents> | undefined, children: unknown[]) => ({ isDestroyed: () => false, ...(ui ? { webContents: ui } : {}), contentView: view(undefined, children) })

describe('focusedContents on macOS', () => {
  beforeEach(() => {
    electron.browser = null
    electron.base = null
    electron.windows = []
    electron.all = []
  })

  it('is the page on screen, not a hidden tab that still says it is focused and comes first in the list of Electron', () => {
    const hidden = contents(true)
    const page = contents(true)
    electron.all = [hidden, page]
    electron.browser = windowOf(contents(false), [view(contents(false)), view(undefined, [view(page)])])
    expect(focusedContents('darwin')).toBe(page)
  })

  it('is the interface of the window when it has the keyboard', () => {
    const ui = contents(true)
    electron.all = [contents(true), ui]
    electron.browser = windowOf(ui, [view(contents(false))])
    expect(focusedContents('darwin')).toBe(ui)
  })

  it('is nothing when nothing in the window in front has the keyboard (a space without a tab), whatever a hidden tab says', () => {
    electron.all = [contents(true)]
    electron.browser = windowOf(contents(false), [view(contents(true, true))])
    expect(focusedContents('darwin')).toBeNull()
  })

  it('is nothing when no window is in front, whatever a hidden tab or the tools docked in it say', () => {
    const hiddenTools = contents(true)
    electron.all = [contents(true, false, hiddenTools), hiddenTools]
    electron.windows = [windowOf(contents(true), [view(contents(true))])]
    expect(focusedContents('darwin')).toBeNull()
  })

  it('is the developer tools docked on a page of the window in front, not contents that are in no view of it', () => {
    const tools = contents(true)
    electron.all = [contents(true), tools]
    electron.browser = windowOf(contents(false), [view(contents(false, false, tools))])
    expect(focusedContents('darwin')).toBe(tools)
  })

  it('is the developer tools in a window of their own, of a page that is on screen', () => {
    const tools = contents(true)
    electron.all = [contents(true), tools]
    electron.windows = [windowOf(contents(false), [view(contents(false, false, tools))])]
    expect(focusedContents('darwin')).toBe(tools)
  })

  it('is what a document Picture-in-Picture window in front shows (a BaseWindow, without contents of its own)', () => {
    const floating = contents(true)
    electron.all = [contents(true), floating]
    electron.base = windowOf(undefined, [view(floating)])
    expect(focusedContents('darwin')).toBe(floating)
  })

  it('stays what Electron says on Windows and Linux when nothing in front has the keyboard', () => {
    const page = contents(true)
    electron.all = [page]
    expect(focusedContents('win32')).toBe(page)
    electron.browser = windowOf(contents(false), [])
    expect(focusedContents('linux')).toBe(page)
  })
})
