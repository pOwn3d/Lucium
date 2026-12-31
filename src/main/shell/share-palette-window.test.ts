import { describe, expect, it, vi } from 'vitest'
import { PALETTE_SIZE, SHEET_SIZE, boundsAfter, giveFocusBack, hideFromSwitchers, keepAbove, paletteWindowOptions, type PaletteWindow } from './share-palette-window'

describe('the options of the palette window', () => {
  it('has no frame, takes the size of its form, and stays out of the taskbar', () => {
    expect(paletteWindowOptions(PALETTE_SIZE)).toMatchObject({ frame: false, width: 280, height: PALETTE_SIZE.height, skipTaskbar: true })
    expect(paletteWindowOptions(SHEET_SIZE)).toMatchObject({ frame: false, width: 560, height: SHEET_SIZE.height, skipTaskbar: true })
  })

  it('cannot be minimized (it would leave no icon to find it by), resized or put in full screen, and is moved by its header', () => {
    expect(paletteWindowOptions(PALETTE_SIZE)).toMatchObject({ minimizable: false, maximizable: false, resizable: false, fullscreenable: false, movable: true })
  })
})

describe('where the window goes when it changes form', () => {
  const area = { x: 100, y: 30, width: 1400, height: 800 }
  const sheet = { width: 560, height: 360 }
  const palette = { width: 280, height: 640 }

  it('keeps its top and its middle', () => {
    expect(boundsAfter({ x: 500, y: 100, ...sheet }, palette, area)).toEqual({ x: 640, y: 100, ...palette })
    expect(boundsAfter({ x: 640, y: 100, ...palette }, sheet, area)).toEqual({ x: 500, y: 100, ...sheet })
  })

  it('stays whole in the work area: raised from the bottom, brought back from each side', () => {
    expect(boundsAfter({ x: 500, y: 400, ...sheet }, palette, area)).toMatchObject({ y: 190 })
    expect(boundsAfter({ x: 100, y: 100, ...palette }, sheet, area)).toMatchObject({ x: 100 })
    expect(boundsAfter({ x: 1220, y: 100, ...palette }, sheet, area)).toMatchObject({ x: 940 })
  })

  it('is no taller than the work area', () => {
    expect(boundsAfter({ x: 500, y: 100, ...sheet }, palette, { ...area, height: 500 })).toMatchObject({ y: 30, height: 500 })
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
