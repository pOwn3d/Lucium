// A press outside the theme panel closes it (LUC-864): the main process sees the press (the page views and the interface), the panel does not.
import { describe, expect, it, vi } from 'vitest'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { BrowserOverlay } from './browser-overlay'

const shell = methodsOf(BrowserOverlay.prototype)

function pressWith(panel: string | null): unknown[][] {
  const closeOverlay = vi.fn()
  const fake = fakeBrowser({ overlayRequest: panel ? { panel, spaceId: 's' } : null, closeOverlay })
  shell['pressedOutsidePanel']!.call(fake.self)
  return closeOverlay.mock.calls
}

describe('a press outside the panel', () => {
  it('closes the theme panel without taking the focus from what was pressed', () => {
    expect(pressWith('theme')).toEqual([[false]])
  })

  it.each(['commandbar', 'import', 'permission', 'find', null])('leaves %s open', (panel) => {
    expect(pressWith(panel)).toEqual([])
  })

  it('is heard from a mouse button pressed in the interface, not from a move or a key', () => {
    let listener: (event: unknown, input: { type: string }) => void = () => {}
    const pressedOutsidePanel = vi.fn()
    shell['watchOutsidePress']!.call({ win: { webContents: { on: (_name: string, on: typeof listener) => void (listener = on) } }, floating: { onMade: () => undefined }, pressedOutsidePanel })
    for (const type of ['mouseMove', 'keyDown', 'mouseUp']) listener({}, { type })
    expect(pressedOutsidePanel).not.toHaveBeenCalled()
    listener({}, { type: 'mouseDown' })
    expect(pressedOutsidePanel).toHaveBeenCalledTimes(1)
  })

  it('is heard from the floating sidebar too, each time its view is made', () => {
    const made: ((view: unknown) => void)[] = []
    const pressedOutsidePanel = vi.fn()
    shell['watchOutsidePress']!.call({ win: { webContents: { on: () => undefined } }, floating: { onMade: (on: (view: unknown) => void) => void made.push(on) }, pressedOutsidePanel })
    let listener: (event: unknown, input: { type: string }) => void = () => {}
    for (const on of made) on({ webContents: { on: (_name: string, heard: typeof listener) => void (listener = heard) } })
    listener({}, { type: 'mouseDown' })
    expect(pressedOutsidePanel).toHaveBeenCalledTimes(1)
  })
})
