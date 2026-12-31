// @vitest-environment happy-dom
// The wiring of the quiet focus (templates/useFocusScope.ts) to the surfaces that open on a click made in another view: a sheet and a popover.

import { act, createElement, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Popover, Sheet } from './ui/surfaces'

let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  document.body.innerHTML = '<div id="host"></div>'
  root = createRoot(document.getElementById('host')!)
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

const button = createElement('button', { type: 'button' }, 'Fermer')
const surfaces: Array<[string, () => ReactElement]> = [
  ['.lu-sheet', () => createElement(Sheet, { title: 'Titre', onCancel: () => {}, actions: button })],
  ['.lu-popover', () => createElement(Popover, { title: 'Titre', anchor: { x: 0, y: 0, width: 10, height: 10 }, onClose: () => {}, children: button })]
]

describe('the focus a sheet and a popover open with', () => {
  it.each(surfaces)('%s hides its ring until the first key', async (selector, surface) => {
    await act(async () => root.render(surface()))
    const panel = document.querySelector<HTMLElement>(selector)!
    expect(panel.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.textContent).toBe('Fermer')
    expect(panel.hasAttribute('data-quiet-focus')).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    expect(panel.hasAttribute('data-quiet-focus')).toBe(false)
  })
})
