import { describe, expect, it } from 'vitest'
import tokensCss from '../renderer/tokens.css?raw'
import { colorOf, tokenValues, type Scheme } from './design-tokens'
import { PANE_BAR_HEIGHT, TOOLBAR_BAR_HEIGHT, WEB_APP_HEADER_HEIGHT } from './ipc-layout'
import { createInitialState } from './sidebar'
import { CONTROLS_BACKGROUND, CONTROLS_SYMBOL, appMenuAnchor, controlsHeight, controlsOverlay, controlsSymbolColor, firstControlsOverlay, stripHoldsMenu, stripUnderControls, type ControlsBackdrop, appMenuRequest } from './window-controls'

const hex = (value: { r: number; g: number; b: number }): string => `#${[value.r, value.g, value.b].map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`

const back = (over: Partial<ControlsBackdrop> = {}): ControlsBackdrop => ({ appearance: 'dark', toolbar: true, split: false, privateBar: false, ...over })

describe('the ink of the symbols of the system buttons', () => {
  it('is --text-on-space of the tokens, in each scheme: the ink of the glyphs next to them', () => {
    for (const [scheme, key] of [['light', 'onLight'], ['dark', 'onDark']] as const satisfies ReadonlyArray<readonly [Scheme, keyof typeof CONTROLS_SYMBOL]>) {
      const values = tokenValues(tokensCss, { scheme, hue: 250 })
      expect(CONTROLS_SYMBOL[key], scheme).toBe(hex(colorOf(values, 'var(--text-on-space)', scheme)))
    }
  })

  it('reads on the default bar of the window: dark ink on a light window, light ink on a dark one', () => {
    expect(controlsSymbolColor(back({ appearance: 'light' }))).toBe(CONTROLS_SYMBOL.onLight)
    expect(controlsSymbolColor(back({ appearance: 'dark' }))).toBe(CONTROLS_SYMBOL.onDark)
  })

  it('ignores the colour a page declares for its bar (theme-color): the bar keeps the colour of the theme, so the ink does not flip from page to page', () => {
    const declared = (appearance: 'light' | 'dark', pageColor: string): ControlsBackdrop => ({ ...back({ appearance }), pageColor }) as ControlsBackdrop
    expect(controlsSymbolColor(declared('dark', '#ffffff'))).toBe(CONTROLS_SYMBOL.onDark)
    expect(controlsSymbolColor(declared('light', '#101010'))).toBe(CONTROLS_SYMBOL.onLight)
    expect(controlsSymbolColor(declared('dark', '#3b82f6'))).toBe(CONTROLS_SYMBOL.onDark)
  })

  it('follows the window over the strips of a split view, whatever the colour of the page: dark ink on a light window', () => {
    expect(controlsSymbolColor(back({ appearance: 'light', split: true }))).toBe(CONTROLS_SYMBOL.onLight)
    expect(controlsSymbolColor(back({ appearance: 'light', split: true }))).toBe(CONTROLS_SYMBOL.onLight)
  })

  it('follows the window over the strips of a split view: light ink on a dark window', () => {
    expect(controlsSymbolColor(back({ appearance: 'dark', split: true }))).toBe(CONTROLS_SYMBOL.onDark)
    expect(controlsSymbolColor(back({ appearance: 'dark', split: true }))).toBe(CONTROLS_SYMBOL.onDark)
  })

  it('is light over the blue bar of a private window, whatever the page declares', () => {
    expect(controlsSymbolColor(back({ appearance: 'light', privateBar: true }))).toBe(CONTROLS_SYMBOL.onDark)
  })

  it('follows the window itself, not a bar that is not there, when the toolbar is hidden', () => {
    expect(controlsSymbolColor(back({ toolbar: false, appearance: 'light', split: true, privateBar: true }))).toBe(CONTROLS_SYMBOL.onLight)
    expect(controlsSymbolColor(back({ toolbar: false, appearance: 'dark' }))).toBe(CONTROLS_SYMBOL.onDark)
  })
})

describe('the height of the system buttons', () => {
  it('covers the lower row of a split view, as high as the bars of its panes', () => {
    expect(controlsHeight({ kind: 'browser', margin: 10, split: true })).toBe(10 + PANE_BAR_HEIGHT)
    expect(controlsOverlay({ ...back({ split: true }), kind: 'browser', margin: 10 }).height).toBe(42)
  })

  it('covers the border above the toolbar and the toolbar, in a browser window: the card starts right under them', () => {
    expect(controlsHeight({ kind: 'browser', margin: 10 })).toBe(10 + TOOLBAR_BAR_HEIGHT)
    expect(controlsHeight({ kind: 'browser', margin: 0 })).toBe(TOOLBAR_BAR_HEIGHT)
    expect(controlsHeight({ kind: 'browser', margin: 24 })).toBe(24 + TOOLBAR_BAR_HEIGHT)
  })

  it('is the header of an application window, whatever its border', () => {
    expect(controlsHeight({ kind: 'app', margin: 10 })).toBe(WEB_APP_HEADER_HEIGHT)
  })

  it('grows with the zoom of the interface, to the whole point', () => {
    expect(controlsOverlay({ ...back(), kind: 'browser', margin: 10, scale: 1.25 }).height).toBe(Math.round(42 * 1.25))
    expect(controlsOverlay({ ...back(), kind: 'browser', margin: 10 }).height).toBe(42)
  })
})

describe('what a window is given', () => {
  it('has no background of its own: the bar under the buttons shows through', () => {
    expect(controlsOverlay({ ...back(), kind: 'browser', margin: 10 }).color).toBe(CONTROLS_BACKGROUND)
    expect(CONTROLS_BACKGROUND).toBe('rgba(0, 0, 0, 0)')
  })

  it('is made from the settings of the window before any page has told what is behind the buttons', () => {
    const { settings } = createInitialState({ now: 1, newId: () => 'id' })
    expect(firstControlsOverlay({ ...settings, windowBorder: 10, showToolbar: true, uiScale: 100, windowsMenuBar: false }, { dark: true })).toEqual({ color: CONTROLS_BACKGROUND, symbolColor: CONTROLS_SYMBOL.onDark, height: 42 })
    // With the menu bar (the default) the buttons cover its row and the border above it.
    expect(firstControlsOverlay({ ...settings, windowBorder: 10, showToolbar: true, uiScale: 100 }, { dark: true }).height).toBe(38)
    expect(firstControlsOverlay({ ...settings, windowBorder: 0, showToolbar: true, uiScale: 100, windowsMenuBar: false }, { dark: false })).toEqual({ color: CONTROLS_BACKGROUND, symbolColor: CONTROLS_SYMBOL.onLight, height: 32 })
    expect(firstControlsOverlay({ ...settings, windowBorder: 10, showToolbar: true, uiScale: 100, windowsMenuBar: false }, { dark: false, privateBar: true }).symbolColor).toBe(CONTROLS_SYMBOL.onDark)
  })
})

describe('the buttons over the menu bar', () => {
  it('are as high as its row, in a split view too, and written in the ink of the window, not of a private bar', () => {
    expect(controlsHeight({ kind: 'browser', margin: 10, split: true, menuBar: true })).toBe(38)
    expect(controlsOverlay({ appearance: 'light', toolbar: true, split: false, privateBar: true, kind: 'browser', margin: 10, menuBar: true }).symbolColor).toBe(CONTROLS_SYMBOL.onLight)
  })
})

describe('where the button ☰ opens the menu', () => {
  const window = { width: 1360, height: 860 }

  it('is the point the interface names, rounded, when it is inside the window', () => {
    expect(appMenuAnchor({ x: 12.4, y: 41.6 }, window)).toEqual({ x: 12, y: 42 })
    expect(appMenuAnchor({ x: 0, y: 0 }, window)).toEqual({ x: 0, y: 0 })
    expect(appMenuAnchor({ x: 1360, y: 860 }, window)).toEqual({ x: 1360, y: 860 })
  })

  it('is refused for anything else: not a point, not numbers, not finite, outside the window', () => {
    for (const bad of [null, undefined, 'x', 4, [], {}, { x: 1 }, { y: 1 }, { x: '1', y: 2 }, { x: NaN, y: 2 }, { x: 1, y: Infinity }, { x: -1, y: 2 }, { x: 1, y: -0.5 }, { x: 1361, y: 2 }, { x: 1, y: 861 }]) {
      expect(appMenuAnchor(bad, window), JSON.stringify(bad)).toBeNull()
    }
  })
})

describe('the strips of a split view under the buttons of the system', () => {
  const stage = { width: 1000 }

  it('holds the button ☰ in the strip that starts the top row, and the room in the one that ends it', () => {
    // Two panes side by side.
    expect([stripHoldsMenu({ x: 0, y: 0, width: 495 }), stripUnderControls({ x: 0, y: 0, width: 495 }, stage)]).toEqual([true, false])
    expect([stripHoldsMenu({ x: 505, y: 0, width: 495 }), stripUnderControls({ x: 505, y: 0, width: 495 }, stage)]).toEqual([false, true])
  })

  it('is both in a strip that spans the stage: a single column, or a stack', () => {
    expect([stripHoldsMenu({ x: 0, y: 0, width: 1000 }), stripUnderControls({ x: 0, y: 0, width: 1000 }, stage)]).toEqual([true, true])
  })

  it('is neither in a strip of a lower row (a stack or a grid): the buttons are at the window’s top', () => {
    expect([stripHoldsMenu({ x: 0, y: 420, width: 1000 }), stripUnderControls({ x: 0, y: 420, width: 1000 }, stage)]).toEqual([false, false])
    expect([stripHoldsMenu({ x: 0, y: 300, width: 495 }), stripUnderControls({ x: 505, y: 300, width: 495 }, stage)]).toEqual([false, false])
  })
})

describe('what the interface asks of the menu of the application', () => {
  const window = { width: 800, height: 600 }
  const at = { x: 10, y: 20 }

  it('is the whole bar, or one of its twelve menus, and whether a field has the keyboard', () => {
    expect(appMenuRequest(at, window)).toEqual({ ...at, field: false })
    expect(appMenuRequest({ ...at, menu: 11, field: true }, window)).toEqual({ ...at, menu: 11, field: true })
  })

  // Guard: the interface is not trusted.
  it('is nothing for a menu that is not one, a field that is not a yes or no, or a point outside the window', () => {
    for (const bad of [{ ...at, menu: 12 }, { ...at, menu: -1 }, { ...at, menu: 1.5 }, { ...at, menu: '1' }, { ...at, field: 'yes' }, { ...at, title: 'yes' }, { x: 900, y: 1, menu: 1 }, null]) expect(appMenuRequest(bad, window), JSON.stringify(bad)).toBeNull()
  })
})
