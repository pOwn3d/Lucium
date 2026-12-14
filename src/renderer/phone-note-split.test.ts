// @vitest-environment happy-dom
// « Aperçu mobile » in a split view: each pane in preview shows the note and the way out, inside the room of its own page.

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, SplitView, TabItem, TabRuntime } from '@shared/model'
import { setLanguage, t } from '@shared/i18n'
import { defaultTheme } from '@shared/theme'
import { SPLIT_RING, splitLayout } from '@shared/split'
import { TOOLBAR_BAR_HEIGHT } from '@shared/ipc'

const togglePhonePreview = vi.hoisted(() => vi.fn())
vi.mock('./api', () => ({ api: () => ({ togglePhonePreview }), useSnapshot: () => null }))
vi.mock('./Sidebar', () => ({ FLOATING: false, Sidebar: () => null }))
vi.mock('./Toolbar', () => ({ Toolbar: () => null }))

import { SplitDividers } from './App'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const STAGE = { width: 1200, height: 800 }
const tab = (id: string): TabItem => ({ id, spaceId: 's', url: `https://${id}.local/`, title: id, pinned: false, createdAt: 1, lastActiveAt: 2 })
const space = { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never
const split: SplitView = { id: 'v', spaceId: 's', tabIds: ['a', 'b'], orientation: 'horizontal', ratios: [0.5, 0.5] }
const plain: TabRuntime = { loading: false, audible: false, muted: false, awake: true }
const phone: TabRuntime = { ...plain, phonePreview: { zoom: 1 } }

const unmounts: Array<() => void> = []
function render(tabs: Record<string, TabRuntime>, spaceLocked = false): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const runtime: RuntimeState = { tabs, canGoBack: false, canGoForward: false }
  act(() =>
    root.render(
      createElement(SplitDividers, {
        split, tabs: [tab('a'), tab('b')], activeId: 'a', space, runtime, spaceLocked, sidebarVisible: true, fullUrl: false, draggable: false,
        stageLeft: null, zoom: { showZoomIndicator: false, siteZoom: {} }, scrollSync: false, synced: false, annotate: false
      })
    )
  )
  unmounts.push(() => act(() => root.unmount()))
  return host
}
const slots = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>('.phone-slot')]
const box = (el: HTMLElement) => ({ x: parseFloat(el.style.left), y: parseFloat(el.style.top), width: parseFloat(el.style.width), height: parseFloat(el.style.height) })

beforeEach(() => {
  setLanguage('fr')
  togglePhonePreview.mockClear()
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(STAGE.width)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(STAGE.height)
})
afterEach(() => {
  for (const unmount of unmounts.splice(0)) unmount()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the mobile preview in a split view', () => {
  const panes = splitLayout({ width: STAGE.width, height: STAGE.height - 40 }, split, undefined, TOOLBAR_BAR_HEIGHT)

  it('shows the note and the way out in the pane in preview, inside its page room', () => {
    const [slot, ...others] = slots(render({ a: phone, b: plain }))
    expect(others).toHaveLength(0)
    expect(slot!.textContent).toContain(t('app.apercu-mobile-taille', { width: 390, height: 844 }))
    expect(box(slot!).x).toBe(SPLIT_RING)
    expect(box(slot!).width).toBe(panes[0]!.width - SPLIT_RING * 2)
    act(() => slot!.querySelector('button')!.click())
    expect(togglePhonePreview).toHaveBeenCalledExactlyOnceWith('a')
  })

  it('shows one per pane in preview, the button of each leaving its own', () => {
    const [first, second] = slots(render({ a: phone, b: phone }))
    expect(box(second!)).toMatchObject({ x: panes[1]!.x, width: panes[1]!.width })
    expect(box(first!).x + box(first!).width).toBeLessThanOrEqual(panes[1]!.x)
    act(() => second!.querySelector('button')!.click())
    expect(togglePhonePreview).toHaveBeenCalledExactlyOnceWith('b')
  })

  it('shows nothing outside the preview, for a page that is elsewhere, or over a locked space', () => {
    expect(slots(render({ a: plain, b: plain }))).toHaveLength(0)
    expect(slots(render({ a: { ...phone, floating: true }, b: { ...phone, callOut: { onTop: true } } }))).toHaveLength(0)
    expect(slots(render({ a: phone, b: phone }, true))).toHaveLength(0)
  })
})
