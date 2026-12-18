// @vitest-environment happy-dom
// The card of a tab between the sidebar and its view: the sidebar mounted says which row the card is for and follows what the main process says of it;
// the view draws the card from the snapshot.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { installBridge, mount, type Mounted } from './dom.test-support'

vi.mock('./root', () => ({ mountRoot: () => undefined }))

import { Sidebar } from './Sidebar'
import { CARD_TIP_DELAY_MS, HOVER_DELAY_MS } from './HoverCard'
import { TabCardPage } from './tab-card'

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
function stateWith(settings: Partial<SidebarState['settings']> = {}): { state: SidebarState; tabId: string } {
  let state = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url: 'https://a.example.org/page', spaceId: state.spaces[0]!.id }, ctx)
  state = reduce(state, { type: 'settings/update', patch: settings }, ctx)
  return { state, tabId: state.tabs[0]!.id }
}
const snapshotOf = (state: SidebarState, patch: Partial<UiSnapshot> = {}): UiSnapshot =>
  ({ state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false, ...patch }) as unknown as UiSnapshot

let mounted: Mounted | null = null
beforeEach(() => {
  vi.useFakeTimers({ now: 100_000 })
  setLanguage('fr')
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
})

const wait = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))

describe('the sidebar and the card of a tab', () => {
  const sidebar = (state: SidebarState, patch: Partial<UiSnapshot> = {}) => {
    const snapshot = snapshotOf(state, patch)
    return createElement(Sidebar, { snapshot, space: state.spaces[0]! })
  }
  const setup = (settings: Partial<SidebarState['settings']> = {}) => {
    const asked: unknown[] = []
    installBridge({ tabCard: (request: unknown) => void asked.push(request) })
    const { state, tabId } = stateWith(settings)
    mounted = mount(sidebar(state))
    const row = mounted.container.querySelector<HTMLElement>(`.tab[data-id="${tabId}"]`)!
    const over = (kind: 'mouseover' | 'mouseout') => act(() => void row.dispatchEvent(new MouseEvent(kind, { bubbles: true, relatedTarget: document.body })))
    return { asked, state, tabId, over, draw: (patch: Partial<UiSnapshot>) => mounted!.rerender(sidebar(state, patch)) }
  }

  it('asks for the card of the row the pointer rests on, and lets it go once it has left', () => {
    const { asked, tabId, over } = setup()
    over('mouseover')
    wait(HOVER_DELAY_MS)
    expect(asked).toEqual([expect.objectContaining({ tabId, side: 'right' })])
    over('mouseout')
    wait(500)
    expect(asked.at(-1)).toBeNull()
  })

  it('asks for no card with the setting off', () => {
    const { asked, over } = setup({ tabCard: false })
    over('mouseover')
    wait(HOVER_DELAY_MS * 2)
    expect(asked).toEqual([])
  })

  it('keeps the card while the main process says it holds, and lets it go when it no longer does', () => {
    const { asked, tabId, over, draw } = setup()
    over('mouseover')
    wait(HOVER_DELAY_MS)
    draw({ tabCard: { tabId, held: true } as never })
    over('mouseout')
    wait(2000)
    expect(asked).toHaveLength(1)
    draw({ tabCard: { tabId, held: false } as never })
    wait(500)
    expect(asked.at(-1)).toBeNull()
  })

  it('gives the focus back to the row of a card that Escape closed, without asking for it again', () => {
    const { asked, tabId, over, draw } = setup()
    over('mouseover')
    wait(HOVER_DELAY_MS)
    draw({ tabCardDismissed: { count: 1, tabId } })
    wait(HOVER_DELAY_MS * 2)
    expect(document.activeElement?.closest('[data-id]')?.getAttribute('data-id')).toBe(tabId)
    expect(asked.at(-1)).toBeNull()
  })
})

describe('the view of the card', () => {
  const draw = async (settings: Partial<SidebarState['settings']>) => {
    const { state, tabId } = stateWith(settings)
    const thumbnails: string[] = []
    const ran: unknown[][] = []
    const blurred = vi.fn()
    installBridge({
      tabCardBlur: blurred,
      getSnapshot: () => Promise.resolve(snapshotOf(state, { tabCard: { tabId, held: false, keyboard: false, menu: false, side: 'right', entries: [{ id: 'pin', label: 'Épingler' }, { id: 'close', label: 'Fermer l’onglet' }] } })),
      tabThumbnail: (id: string) => (thumbnails.push(id), Promise.resolve(null)),
      tabCardRun: (...args: unknown[]) => void ran.push(args),
      tabCardSize: () => undefined
    })
    mounted = mount(createElement(TabCardPage))
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)))
    return { tabId, thumbnails, ran, blurred, container: mounted.container }
  }

  it('draws the card with the buttons the main process gave, and says which one was clicked', async () => {
    const { tabId, ran, container } = await draw({})
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('.tab-card-button')]
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(['Épingler', 'Fermer l’onglet'])
    act(() => buttons[0]!.click())
    expect(ran).toEqual([[tabId, 'pin', expect.objectContaining({ x: expect.any(Number) })]])
  })

  it('tells the main process when its view loses the focus, not when the focus moves within it', async () => {
    const { blurred, container } = await draw({})
    const button = container.querySelector<HTMLButtonElement>('.tab-card-button')!
    act(() => void button.focus())
    act(() => void button.blur())
    expect(blurred).not.toHaveBeenCalled()
    act(() => void window.dispatchEvent(new Event('blur')))
    expect(blurred).toHaveBeenCalledOnce()
  })

  it('shows the bubble of a button once the pointer has rested on it, not before', async () => {
    const { container } = await draw({})
    act(() => void container.querySelector('.tab-card-button')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body })))
    wait(CARD_TIP_DELAY_MS - 1)
    expect(container.querySelector('[role="tooltip"]')).toBeNull()
    wait(1)
    expect(container.querySelector('[role="tooltip"]')!.textContent).toContain('Épingler')
    expect(CARD_TIP_DELAY_MS).toBe(400)
  })

  it('asks for the picture only with both the hover previews and the picture on', async () => {
    expect((await draw({})).thumbnails).toHaveLength(1)
    for (const off of [{ tabCardImage: false }, { hoverCards: false }]) {
      mounted!.unmount()
      // The snapshot of the document is forgotten a moment after its last view is gone (api.ts).
      await act(async () => void (await vi.advanceTimersByTimeAsync(0)))
      expect((await draw(off)).thumbnails, JSON.stringify(off)).toEqual([])
    }
  })
})
