// The Settings window keeps its size and its place (SPEC § 19.4): read when it opens, written when it closes, in a small file of the data folder.

import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SettingsWindow, type SettingsWindowMemory } from './settings-window'
import { fileMemory } from './settings-window-memory'

const screen = { x: 0, y: 25, width: 1440, height: 875 }

/** A window with the calls the controller makes on it, and the handlers it registers. */
function fakeWindow(state: { minimized?: boolean; maximized?: boolean; bounds?: { x: number; y: number; width: number; height: number } } = {}) {
  const handlers: Record<string, () => void> = {}
  const set: unknown[] = []
  const win = {
    webContents: { id: 7, executeJavaScript: async () => undefined, on: () => undefined, isDestroyed: () => false, getURL: () => 'file:///settings.html#home' },
    isDestroyed: () => false,
    isMinimized: () => state.minimized ?? false,
    isMaximized: () => state.maximized ?? false,
    isFullScreen: () => false,
    getBounds: () => state.bounds ?? { x: 50, y: 60, width: 1000, height: 700 },
    setBounds: (rect: unknown) => void set.push(rect),
    restore: () => undefined,
    show: () => undefined,
    focus: () => undefined,
    close: () => undefined,
    once: () => undefined,
    on: (event: string, handler: () => void) => void (handlers[event] = handler)
  }
  return { win, handlers, set }
}

function controller(memory: SettingsWindowMemory | undefined, state?: Parameters<typeof fakeWindow>[0]) {
  const made = fakeWindow(state)
  const settings = new SettingsWindow({
    browser: { addSurface: () => undefined, removeSurface: () => undefined } as never,
    trusted: new Set<number>(),
    createWindow: () => made.win as never,
    ...(memory ? { memory } : {})
  })
  return { settings, ...made }
}

describe('the Settings window that remembers where it was left', () => {
  it('opens at the bounds it was left at', () => {
    const { settings, set } = controller({ load: () => ({ x: 120, y: 90, width: 1100, height: 650 }), save: () => undefined, workAreas: () => [screen] })
    settings.open('home')
    expect(set).toEqual([{ x: 120, y: 90, width: 1100, height: 650 }])
  })

  it('opens at its default when nothing was kept', () => {
    const { settings, set } = controller({ load: () => null, save: () => undefined, workAreas: () => [screen] })
    settings.open('home')
    expect(set).toEqual([])
  })

  it('is brought back on a screen when the one it was on is gone', () => {
    const { settings, set } = controller({ load: () => ({ x: 9000, y: 90, width: 1000, height: 700 }), save: () => undefined, workAreas: () => [screen] })
    settings.open('home')
    expect(set).toEqual([{ x: 220, y: 113, width: 1000, height: 700 }])
  })

  it('writes its bounds when it closes', () => {
    const save = vi.fn()
    const { settings, handlers } = controller({ load: () => null, save, workAreas: () => [screen] })
    settings.open('home')
    handlers['close']!()
    expect(save).toHaveBeenCalledWith({ x: 50, y: 60, width: 1000, height: 700 })
  })

  it('writes nothing when it closes minimized or maximized: those are not its own bounds', () => {
    for (const state of [{ minimized: true }, { maximized: true }]) {
      const save = vi.fn()
      const { settings, handlers } = controller({ load: () => null, save, workAreas: () => [screen] }, state)
      settings.open('home')
      handlers['close']!()
      expect(save).not.toHaveBeenCalled()
    }
  })
})

describe('the file that holds the bounds', () => {
  const folder = () => mkdtempSync(join(tmpdir(), 'lucium-settings-window-'))
  afterEach(() => vi.restoreAllMocks())

  it('gives back what was written', () => {
    const memory = fileMemory(join(folder(), 'settings-window.json'), () => [screen])
    memory.save({ x: 1, y: 2, width: 900, height: 700 })
    expect(memory.load()).toEqual({ x: 1, y: 2, width: 900, height: 700 })
  })

  it('is the first launch when the file is not there: nothing is said', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(fileMemory(join(folder(), 'settings-window.json'), () => [screen]).load()).toBeNull()
    expect(error).not.toHaveBeenCalled()
  })

  it('says a file that is not valid in the log, and opens at the default', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const path = join(folder(), 'settings-window.json')
    writeFileSync(path, '{not json')
    expect(fileMemory(path, () => [screen]).load()).toBeNull()
    expect(error).toHaveBeenCalledWith('[settings] the window bounds file is not valid:', expect.anything())
  })

  it('says a folder it cannot write to in the log', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fileMemory(join(folder(), 'missing', 'settings-window.json'), () => [screen]).save({ x: 1, y: 2, width: 900, height: 700 })
    expect(error).toHaveBeenCalledWith('[settings] the window bounds cannot be kept:', expect.anything())
  })

  it('writes plain JSON of the four numbers', () => {
    const path = join(folder(), 'settings-window.json')
    fileMemory(path, () => [screen]).save({ x: 1, y: 2, width: 900, height: 700 })
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ x: 1, y: 2, width: 900, height: 700 })
  })
})
