// The contents that have the keyboard: a hidden tab that still says it is focused (macOS) must not be taken for the page on screen.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({ window: null as unknown, all: [] as Array<{ isFocused: () => boolean }> }))
vi.mock('electron', () => ({
  BrowserWindow: { getFocusedWindow: () => electron.window },
  // As Electron does: the first that says it is focused.
  webContents: { getFocusedWebContents: () => electron.all.find((contents) => contents.isFocused()) ?? null }
}))
const { focusedContents } = await import('./focused-contents')

const contents = (focused: boolean, destroyed = false) => ({ isFocused: () => focused, isDestroyed: () => destroyed })
const view = (own?: ReturnType<typeof contents>, children: unknown[] = []) => ({ ...(own ? { webContents: own } : {}), children })
const windowOf = (ui: ReturnType<typeof contents>, children: unknown[]) => ({ isDestroyed: () => false, webContents: ui, contentView: view(undefined, children) })

describe('focusedContents', () => {
  beforeEach(() => {
    electron.window = null
    electron.all = []
  })

  it('is the page on screen, not a hidden tab that still says it is focused and comes first in the list of Electron', () => {
    const hidden = contents(true)
    const page = contents(true)
    electron.all = [hidden, page]
    electron.window = windowOf(contents(false), [view(contents(false)), view(undefined, [view(page)])])
    expect(focusedContents()).toBe(page)
  })

  it('is the interface of the window when it has the keyboard', () => {
    const ui = contents(true)
    electron.all = [contents(true), ui]
    electron.window = windowOf(ui, [view(contents(false))])
    expect(focusedContents()).toBe(ui)
  })

  it('is what Electron says when nothing in the window has the keyboard (docked developer tools), or when no window is in front', () => {
    const tools = contents(true)
    electron.all = [tools]
    electron.window = windowOf(contents(false), [view(contents(true, true))])
    expect(focusedContents()).toBe(tools)
    electron.window = null
    expect(focusedContents()).toBe(tools)
    electron.all = []
    expect(focusedContents()).toBeNull()
  })
})
