// @vitest-environment happy-dom
// The command bar mounted in a document, with suggestions of the search engine that answer late: the line chosen with the arrows stays the highlighted
// one when they come in above it, so Enter runs what was chosen.

import { act, createElement, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { CommandBar } from './CommandBar'
import { useHeldSelection } from './command-bar-held'
import { mount, settle, type, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
let goToWindow: ReturnType<typeof vi.fn<(id: string) => void>>
let answerSuggestions: (list: string[]) => void

/** The bar with a window named « Travail » to go to, « travail » typed, and the suggestions still on their way. */
async function typed(): Promise<HTMLElement> {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const shown = { state: { ...state, settings: { ...state.settings, nameWindows: true } }, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [{ id: 'window-2', name: 'Travail' }], platform: 'darwin' } as unknown as UiSnapshot
  const suggest = (): Promise<string[]> => new Promise((resolve) => (answerSuggestions = resolve))
  const own: Partial<LuciumApi> = { getSnapshot: async () => shown, searchHistory: async () => [], suggest, goToWindow }
  ;(window as unknown as { lucium: unknown }).lucium = new Proxy(own, { get: (target, name: string) => (target as Record<string, unknown>)[name] ?? (name.startsWith('on') ? () => () => undefined : () => Promise.resolve(undefined)) })
  mounted = mount(createElement(CommandBar, { mode: 'new', initial: '' }))
  await settle()
  type(field(mounted.container), 'travail')
  // Past the debounce of the suggestions: they are asked for, not answered.
  await settle(() => new Promise((resolve) => setTimeout(resolve, 200)))
  return mounted.container
}

const field = (container: Element): HTMLInputElement => container.querySelector<HTMLInputElement>('input[role="combobox"]')!
const key = (target: Element, name: string): void => void act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })))
const labels = (container: Element): string[] => [...container.querySelectorAll('li[role="option"] .label')].map((label) => label.textContent ?? '')
const selected = (container: Element): string => container.querySelector('li[role="option"].selected .label')?.textContent ?? ''
const suggestionsCome = (): Promise<void> => settle(async () => answerSuggestions(['travail meaning', 'travailleur']))

/** Presses ArrowDown until the line that goes to the window is highlighted, and answers its words. */
function chooseWindow(container: Element): string {
  const row = labels(container).find((label) => label.includes('Travail'))!
  for (let i = 0; i < labels(container).length && selected(container) !== row; i++) key(field(container), 'ArrowDown')
  expect(selected(container)).toBe(row)
  return row
}

beforeEach(() => {
  setLanguage('fr')
  goToWindow = vi.fn()
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

describe('suggestions that come after a line was chosen with the arrows', () => {
  it('leave that line highlighted, and Enter runs it', async () => {
    const container = await typed()
    const row = chooseWindow(container)
    const before = labels(container).indexOf(row)
    await suggestionsCome()
    // The premise: they came in above the chosen line, which moved down.
    expect(labels(container).indexOf(row)).toBeGreaterThan(before)
    expect(selected(container)).toBe(row)
    key(field(container), 'Enter')
    expect(goToWindow.mock.calls).toEqual([['window-2']])
  })

  it('leave the first line highlighted when nothing was chosen with the arrows', async () => {
    const container = await typed()
    await suggestionsCome()
    expect(selected(container)).toBe(labels(container)[0])
  })

})

describe('the highlight held on a line', () => {
  interface Shown {
    ids: string[]
    picked: boolean
    listedFor: string
  }

  /** The highlighted place after the list `first`, with the second place highlighted, becomes `then`. */
  async function placeAfter(first: Shown, then: Partial<Shown>): Promise<number> {
    let place = -1
    let change: (next: Shown) => void = () => undefined
    const Probe = () => {
      const [shown, setShown] = useState(first)
      const [at, setAt] = useState(1)
      change = setShown
      place = at
      useHeldSelection(shown.ids, at, setAt, shown.picked, shown.listedFor)
      return null
    }
    mounted = mount(createElement(Probe))
    await settle()
    await settle(async () => change({ ...first, ...then }))
    return place
  }

  const first: Shown = { ids: ['open', 'window'], picked: true, listedFor: 'travail' }
  const withSuggestion = ['open', 'suggestion', 'window']

  it('follows a line chosen with the arrows', async () => {
    expect(await placeAfter(first, { ids: withSuggestion })).toBe(2)
  })

  it('stays at its place when nothing was chosen with the arrows', async () => {
    expect(await placeAfter({ ...first, picked: false }, { ids: withSuggestion })).toBe(1)
  })

  it('stays at its place when the lines answer to another text (a paste keeps the mark of the arrows)', async () => {
    expect(await placeAfter(first, { ids: withSuggestion, listedFor: 'autre' })).toBe(1)
  })

  it('stays at its place when the chosen line left the list', async () => {
    expect(await placeAfter(first, { ids: ['open', 'suggestion'] })).toBe(1)
  })
})
