// @vitest-environment happy-dom
// The bar opened for « Vue scindée · volet de droite »: an open tab picked for the right pane. A plain tab of this space is paired; a pinned tab or one of
// another space is opened again as a copy (the original stays where it is); a page with no address says so and the bar stays. The rules: shared/split-partner.ts.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import type { SidebarState } from '@shared/model'
import { activeTab, createInitialState, reduce, type Action } from '@shared/sidebar'
import { CommandBar } from './CommandBar'
import { installBridge, mount, settle, type, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
let submitUrl: ReturnType<typeof vi.fn>
let dispatch: ReturnType<typeof vi.fn>
let closeOverlay: ReturnType<typeof vi.fn>

/** A window run by the real reducer: the first tab on screen, then the tabs the test asks for (in the background). */
function windowWith(setup: (run: (action: Action) => void, open: (url: string) => string) => void): { state: SidebarState; onScreen: string } {
  let n = 0
  const ctx = { now: 1, newId: () => `id-${++n}` }
  let state = createInitialState(ctx)
  const run = (action: Action): void => {
    state = reduce(state, action, ctx)
  }
  run({ type: 'tab/open', url: 'https://on-screen.example/' })
  const onScreen = activeTab(state)!.id
  setup(run, (url) => (run({ type: 'tab/open', url, background: true }), state.tabs.at(-1)!.id))
  return { state, onScreen }
}

async function bar(state: SidebarState): Promise<HTMLElement> {
  const shown = { ...state, settings: { ...state.settings, language: 'fr' as const, goToOpenTab: true } }
  const snapshot = { state: shown, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [], platform: 'darwin', private: false } as unknown as UiSnapshot
  const own: Partial<LuciumApi> = { getSnapshot: async () => snapshot, searchHistory: (async () => []) as never, submitUrl: submitUrl as never, dispatch: dispatch as never, closeOverlay: closeOverlay as never, suggest: (async () => []) as never, omniboxInput: (async () => ({ suggestions: [] })) as never, omniboxCancel: () => {} }
  installBridge(own)
  mounted = mount(createElement(CommandBar, { mode: 'split', initial: '' }))
  await settle()
  return mounted.container
}

const field = (c: Element): HTMLInputElement => c.querySelector<HTMLInputElement>('input[role="combobox"]')!
const write = async (c: Element, text: string): Promise<void> => {
  type(field(c), text)
  await settle(() => new Promise((resolve) => setTimeout(resolve, 250)))
}
const key = async (c: Element, name: string, modifiers: KeyboardEventInit = {}): Promise<void> => {
  await settle(() => void act(() => void field(c).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...modifiers }))))
}

beforeEach(() => {
  setLanguage('fr')
  submitUrl = vi.fn()
  dispatch = vi.fn(async () => undefined)
  closeOverlay = vi.fn()
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('an open tab picked for the right pane', () => {
  it('pairs a plain tab of this space with the tab on screen, and opens nothing new', async () => {
    const w = windowWith((_run, open) => void open('https://plainpage.example/'))
    const plain = w.state.tabs.at(-1)!.id
    const c = await bar(w.state)
    await write(c, 'plainpage')
    await key(c, 'Enter')
    expect(dispatch.mock.calls.map((call) => call[0])).toEqual([{ type: 'split/create', tabId: w.onScreen, withTabId: plain }])
    expect(submitUrl).not.toHaveBeenCalled()
    expect(closeOverlay).toHaveBeenCalled()
  })

  it('opens a copy of a pinned tab in the right pane: the address goes to the split view, nothing is paired or moved', async () => {
    const w = windowWith((run, open) => run({ type: 'tab/pin', id: open('https://homeassistant.local:8123/') }))
    const c = await bar(w.state)
    await write(c, 'homeassistant')
    await key(c, 'Enter')
    expect(submitUrl.mock.calls).toEqual([['https://homeassistant.local:8123/', 'split']])
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('says so, and stays open, for a pinned page that has no address to copy', async () => {
    const w = windowWith((run, open) => run({ type: 'tab/pin', id: open('view-source:https://a.example/') }))
    const c = await bar(w.state)
    await write(c, 'view-source')
    await key(c, 'Enter')
    expect(submitUrl).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
    expect(closeOverlay).not.toHaveBeenCalled()
    expect(c.querySelector('.cb-refused')?.textContent).toBe(t('cmd.scission-impossible'))
  })
})
