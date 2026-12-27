// @vitest-environment happy-dom
// « Mot entier » of Find and Replace (board B04): the search and the replacement follow it together.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { installBridge, mount, type Mounted } from './dom.test-support'
import { FindReplace } from './FindReplace'

let mounted: Mounted | null = null
let bridge: { find: ReturnType<typeof vi.fn>; findReplace: ReturnType<typeof vi.fn>; findEditable: ReturnType<typeof vi.fn>; closeOverlay: ReturnType<typeof vi.fn> }

const field = (at: number): HTMLInputElement => mounted!.container.querySelectorAll('input')[at] as HTMLInputElement
const type = (input: HTMLInputElement, value: string): void =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const pill = (): HTMLButtonElement => [...mounted!.container.querySelectorAll<HTMLButtonElement>('.fr-option')].find((one) => one.getAttribute('aria-label') === t('find-replace.pastille-mot'))!

beforeEach(() => {
  setLanguage('fr')
  bridge = { find: vi.fn(), findReplace: vi.fn(async () => ''), findEditable: vi.fn(async () => true), closeOverlay: vi.fn() }
  installBridge(bridge)
  mounted = mount(createElement(FindReplace))
})
afterEach(() => mounted?.unmount())

describe('« Mot entier »', () => {
  it('asks the search again for whole words, and says it is pressed', () => {
    type(field(0), 'canal')
    act(() => pill().click())
    expect(pill().getAttribute('aria-pressed')).toBe('true')
    expect(bridge.find).toHaveBeenLastCalledWith('canal', { matchCase: false, wholeWord: true })
    act(() => pill().click())
    expect(bridge.find).toHaveBeenLastCalledWith('canal', { matchCase: false })
  })

  it('is what the replacement is asked with', async () => {
    type(field(0), 'canal')
    type(field(1), 'écluse')
    act(() => pill().click())
    await act(async () => void field(1).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(bridge.findReplace).toHaveBeenCalledWith({ query: 'canal', replacement: 'écluse', all: false, matchCase: false, wholeWord: true })
  })
})

describe('« Tout » with nothing found', () => {
  it('cannot be pressed, nor « Remplacer »', () => {
    type(field(0), 'canal')
    const replaceButtons = [...mounted!.container.querySelectorAll<HTMLButtonElement>('.fr-text')]
    expect(replaceButtons.map((one) => one.disabled)).toEqual([true, true])
  })
})

describe('the counter with nothing typed', () => {
  // Beside « 0 sur 0 » the field was too narrow for its own hint, cut to « Recherc… ».
  it('leaves its room to the hint of the field, and comes back with a search', () => {
    const counter = (): string => mounted!.container.querySelector('.fr-count')!.textContent!
    expect(counter()).toBe('')
    type(field(0), 'canal')
    expect(counter()).toBe(t('find-replace.position', { current: 0, total: 0 }))
    type(field(0), '')
    expect(counter()).toBe('')
  })
})
