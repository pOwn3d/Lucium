// @vitest-environment happy-dom
// The room of a scanned PDF mounted: it tells the main process how tall its banner is, and reads the text once it is there.

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { SplitView, TabItem } from '@shared/model'
import type { PdfOcrState } from '@shared/pdf-ocr'
import { PANE_BAR_HEIGHT } from '@shared/ipc'
import { paneContent, splitLayout } from '@shared/split'

const calls = vi.hoisted(() => ({ dispatch: vi.fn(), action: vi.fn(), text: vi.fn(async () => ({ pages: ['one'], unclear: [], language: 'en' })) }))
vi.mock('./api', () => ({ api: () => ({ pdfOcrAction: calls.action, pdfOcrText: calls.text, dispatch: calls.dispatch }), useSnapshot: () => null }))
vi.mock('./Sidebar', () => ({ FLOATING: false, Sidebar: () => null }))
vi.mock('./Toolbar', () => ({ Toolbar: () => null }))

import { SplitDividers } from './App'
import { PdfOcrPanel, PdfOcrRoom } from './PdfOcrRoom'

const unmounts: Array<() => void> = []
async function mount(state: PdfOcrState, width: number): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  await act(async () => root.render(createElement(PdfOcrRoom, { tabId: 't', state, width })))
  unmounts.push(() => act(() => root.unmount()))
  return host
}

beforeEach(() => {
  setLanguage('en')
  vi.clearAllMocks()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(110)
})
afterEach(() => {
  for (const unmount of unmounts.splice(0)) unmount()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the room of a scanned PDF on screen', () => {
  it('tells the height of its banner when the main process does not have it, and only then', async () => {
    await mount({ step: 'offer', pages: 0 }, 314)
    expect(calls.action).toHaveBeenCalledWith('t', 'room', 110)
    calls.action.mockClear()
    await mount({ step: 'offer', pages: 0, height: 110 }, 314)
    expect(calls.action).not.toHaveBeenCalled()
  })

  it('sends the click of its banner for its tab', async () => {
    const offered = await mount({ step: 'offer', pages: 0, height: 110 }, 314)
    act(() => [...offered.querySelectorAll('button')].find((button) => button.textContent === 'Recognize the text')!.click())
    expect(calls.action).toHaveBeenCalledWith('t', 'start')
  })

  it('asks for the text once read, and shows it under the switch of a narrow pane only when chosen', async () => {
    const text = await mount({ step: 'done', pages: 1 }, 314)
    expect(calls.text).toHaveBeenCalledWith('t')
    expect(text.querySelector('.pdf-ocr-panel pre')?.textContent).toBe('one')
    const pdf = await mount({ step: 'done', pages: 1, view: 'pdf' }, 314)
    expect(pdf.querySelector('.pdf-ocr-panel')).toBeNull()
  })
})

describe('a scanned PDF in a split view', () => {
  const split: SplitView = { id: 'v', spaceId: 's', tabIds: ['a', 'b'], orientation: 'horizontal', ratios: [0.5, 0.5] }
  const tab = (id: string): TabItem => ({ id, spaceId: 's', url: `https://${id}.local/x.pdf`, title: id, pinned: false, createdAt: 1, lastActiveAt: 2 })

  async function view(step: 'offer' | 'reading'): Promise<HTMLElement> {
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
    const runtime = { tabs: { b: { loading: false, audible: false, muted: false, awake: true, pdfOcr: { step, pages: 0 } } }, canGoBack: false, canGoForward: false }
    await act(async () => root.render(createElement(SplitDividers, { split, tabs: [tab('a'), tab('b')], activeId: 'a', runtime, draggable: false, stageLeft: null, scrollSync: false, synced: false })))
    unmounts.push(() => act(() => root.unmount()))
    return host
  }

  it('keeps its banner inside its own pane, on the box the shell takes the room from', async () => {
    const slots = [...(await view('offer')).querySelectorAll<HTMLElement>('.pdf-ocr-slot')]
    expect(slots).toHaveLength(1)
    const pane = splitLayout({ width: 640, height: 600 - 44 }, split, undefined, PANE_BAR_HEIGHT)[1]!
    const box = paneContent(pane, false)
    expect([slots[0]!.style.left, slots[0]!.style.width]).toEqual([`${box.x}px`, `${box.width}px`])
    expect(slots[0]!.querySelector('.pdf-ocr-banner.narrow')).not.toBeNull()
  })

  it('stops the reading when its pane is closed', async () => {
    const host = await view('reading')
    act(() => host.querySelectorAll<HTMLButtonElement>('[data-action="pane-close"]')[1]!.click())
    expect(calls.action).toHaveBeenCalledWith('b', 'stop')
  })
})

describe('the recognized text of a narrow pane', () => {
  it('opens on the page asked for, then stays where it is scrolled', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return this.tagName === 'SECTION' ? [...this.parentElement!.children].indexOf(this) * 500 : 0
    })
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const text = { pages: ['one', 'two', 'three', 'four'], unclear: [3], language: 'en' }
    await act(async () => root.render(createElement(PdfOcrPanel, { tabId: 't', pages: 4, text, narrow: true, start: 3 })))
    unmounts.push(() => act(() => root.unmount()))
    const box = host.querySelector<HTMLElement>('.pdf-ocr-pages')!
    expect(box.scrollTop).toBe(1000)
    box.scrollTop = 1500
    await act(async () => void box.dispatchEvent(new Event('scroll', { bubbles: true })))
    expect(host.textContent).toContain('Copy page 4')
    expect(box.scrollTop).toBe(1500)
  })
})
