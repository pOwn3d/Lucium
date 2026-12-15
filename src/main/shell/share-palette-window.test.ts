import { describe, expect, it, vi } from 'vitest'
import { COMMAND_WIDTH, giveFocusBack, hideFromSwitchers, keepAbove, paletteWindowOptions, type PaletteWindow } from './share-palette-window'

describe('the options of the palette window', () => {
  it('has no frame, is 280 px wide and the height asked, and stays out of the taskbar', () => {
    expect(paletteWindowOptions(640)).toMatchObject({ frame: false, width: 280, height: 640, skipTaskbar: true })
    expect(COMMAND_WIDTH).toBe(280)
  })

  it('cannot be minimized (it would leave no icon to find it by), resized or put in full screen, and is moved by its header', () => {
    expect(paletteWindowOptions(640)).toMatchObject({ minimizable: false, maximizable: false, resizable: false, fullscreenable: false, movable: true })
  })
})

describe('the palette in the lists of windows', () => {
  const window = () => {
    const excluded = vi.fn<(excluded: boolean) => void>()
    const hidden = vi.fn<(hidden: boolean) => void>()
    const setAlwaysOnTop = vi.fn<PaletteWindow['setAlwaysOnTop']>()
    return { setAlwaysOnTop, setExcludedFromShownWindowsMenu: excluded, setHiddenInMissionControl: hidden, excluded, hidden }
  }

  it('is taken out of the Window menu and of Mission Control on macOS', () => {
    const win = window()
    hideFromSwitchers(win, 'darwin')
    expect(win.excluded).toHaveBeenCalledWith(true)
    expect(win.hidden).toHaveBeenCalledWith(true)
  })

  it.each(['win32', 'linux'] as const)('leaves the macOS-only calls alone on %s', (platform) => {
    const win = window()
    hideFromSwitchers(win, platform)
    expect(win.excluded).not.toHaveBeenCalled()
    expect(win.hidden).not.toHaveBeenCalled()
  })

  it('floats above the other windows', () => {
    const win = window()
    keepAbove(win)
    expect(win.setAlwaysOnTop).toHaveBeenCalledWith(true, 'floating')
  })
})

describe('giving the keyboard back', () => {
  const opener = (destroyed = false) => ({
    win: { isDestroyed: () => destroyed, focus: vi.fn<() => void>() },
    contents: { isDestroyed: () => destroyed, focus: vi.fn<() => void>() }
  })

  it('focuses the window, then the page that had it', () => {
    const origin = opener()
    giveFocusBack(origin, [])
    expect(origin.win.focus).toHaveBeenCalledTimes(1)
    expect(origin.contents.focus).toHaveBeenCalledTimes(1)
  })

  it('does nothing when nothing had the keyboard', () => {
    expect(() => giveFocusBack(null, [])).not.toThrow()
    expect(() => giveFocusBack({ win: null, contents: null }, [])).not.toThrow()
  })

  it('does not touch a window or a page that is destroyed', () => {
    const origin = opener(true)
    giveFocusBack(origin, [])
    expect(origin.win.focus).not.toHaveBeenCalled()
    expect(origin.contents.focus).not.toHaveBeenCalled()
  })

  it('does not give the keyboard to a window of the share itself', () => {
    const origin = opener()
    giveFocusBack(origin, [origin.win])
    expect(origin.win.focus).not.toHaveBeenCalled()
  })
})
