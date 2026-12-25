// What ties the scanned PDFs to a window: the room left to the banner (browser-layout.ts), the look at a loaded page and what is forgotten with it
// (browser-pages.ts). The real methods of the Browser run on a stand-in.

import { describe, expect, it, vi } from 'vitest'
import { PDF_OCR_BANNER_HEIGHT, PDF_OCR_GAP } from '@shared/pdf-ocr'
import { activeTab, createInitialState, reduce, type Action } from '@shared/sidebar'
import type { PageEvents } from '../engine/types'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function windowWith(split: boolean) {
  const ctx = { now: 1, newId: (() => { let next = 0; return () => `t${++next}` })() }
  let state = createInitialState(ctx)
  const run = (action: Action) => void (state = reduce(state, action, ctx))
  run({ type: 'tab/open', url: 'file:///tmp/other.pdf' })
  const other = activeTab(state)!.id
  run({ type: 'tab/open', url: 'file:///tmp/a.pdf' })
  const tab = activeTab(state)!
  if (split) run({ type: 'split/create', tabId: tab.id, withTabId: other })
  run({ type: 'tab/select', id: tab.id })
  return { state, tab }
}

const stage = { x: 0, y: 0, width: 800, height: 600 }

describe('the room of the banner in a window', () => {
  it('is taken from a tab on its own, not from a split view', () => {
    for (const split of [false, true]) {
      const { state, tab } = windowWith(split)
      const fake = fakeBrowser({ store: { get: () => state }, runtime: { tabs: { [tab.id]: { pdfOcr: { step: 'offer', pages: 1 } } } }, k: () => 1, phoneRoom: (_id: string, pane: object) => pane })
      const taken = split ? 0 : PDF_OCR_BANNER_HEIGHT + PDF_OCR_GAP
      expect(shell['pageStage']!.call(fake.self, stage)).toEqual({ x: 0, y: taken, width: 800, height: 600 - taken })
    }
  })
})

describe('the pages of a window', () => {
  it('has a loaded page looked at', () => {
    const { state, tab } = windowWith(false)
    const look = vi.fn(async () => undefined)
    const fake = fakeBrowser({ store: { get: () => state }, pages: new Map(), tabNow: () => tab, scannedPdfs: () => ({ look }) })
    ;(shell['pageEvents']!.call(fake.self, tab) as PageEvents).domReady()
    expect(look).toHaveBeenCalledWith(tab.id, 'file:///tmp/a.pdf')
  })

  it('forgets the PDF of a page that goes', () => {
    const { state, tab } = windowWith(false)
    const forget = vi.fn()
    const fake = fakeBrowser({ store: { get: () => state }, runtime: { tabs: {} }, scanned: { forget } })
    shell['dropPageState']!.call(fake.self, tab.id)
    expect(forget).toHaveBeenCalledWith(tab.id)
  })

  it('shows and takes away what is said of a PDF', () => {
    const fake = fakeBrowser({ runtime: { tabs: { t: { loading: false } } } })
    shell['showPdfOcr']!.call(fake.self, 't', { step: 'offer', pages: 1 })
    expect(fake.self['runtime']).toEqual({ tabs: { t: { loading: false, pdfOcr: { step: 'offer', pages: 1 } } } })
    shell['showPdfOcr']!.call(fake.self, 't', undefined)
    expect(fake.self['runtime']).toEqual({ tabs: { t: { loading: false } } })
    expect(fake.names()).toEqual(['layout', 'publish', 'layout', 'publish'])
  })
})

describe('the pages of a split view', () => {
  it('leave their own pane the banner of their PDF, or the whole of it to the text', () => {
    const { state, tab } = windowWith(true)
    const fake = fakeBrowser({ runtime: { tabs: { [tab.id]: { pdfOcr: { step: 'offer', pages: 0, height: 100 } } } }, k: () => 1, phoneRoom: (_id: string, pane: object) => pane })
    const room = { x: 0, y: 0, width: 314, height: 500 }
    expect(shell['paneRoom']!.call(fake.self, tab.id, room)).toEqual({ x: 0, y: 106, width: 314, height: 394 })
    fake.self['runtime'] = { tabs: { [tab.id]: { pdfOcr: { step: 'done', pages: 1 } } } }
    expect(shell['paneRoom']!.call(fake.self, tab.id, room)).toMatchObject({ height: 0 })
    expect(shell['paneRoom']!.call(fake.self, 'other', room)).toEqual(room)
    expect(state.splits).toHaveLength(1)
  })
})

describe('a layout of a split view', () => {
  it('puts each page under the banner of its own pane, and away when the text has the pane', () => {
    const { state, tab } = windowWith(true)
    const other = state.splits[0]!.tabIds.find((id) => id !== tab.id)!
    const page = () => ({ show: vi.fn(), hide: vi.fn(), raise: vi.fn() })
    const pages = new Map([[tab.id, page()], [other, page()]])
    const fake = fakeBrowser({
      win: { isDestroyed: () => false, contentView: { children: [] }, getContentBounds: () => ({ x: 0, y: 0, width: 700, height: 600 }) },
      store: { get: () => state },
      runtime: { tabs: { [tab.id]: { pdfOcr: { step: 'offer', pages: 0, height: 100 } }, [other]: { pdfOcr: { step: 'done', pages: 1 } } } },
      pages,
      k: () => 1,
      frame: () => ({ stage, panel: null }),
      toCss: (bounds: object) => bounds,
      fromCss: (bounds: object) => bounds,
      phoneRoom: (_id: string, pane: object) => pane,
      phoneRadius: () => undefined,
      paneRoom: shell['paneRoom'],
      leader: {},
      group: new Set(),
      floating: { want: () => undefined, current: () => null },
      fullscreenNotice: { follow: () => null },
      fullscreenTab: null,
      overlayRequest: null,
      sidePanel: null,
      webPanel: null,
      floatVisible: false,
      peek: null
    })
    shell['layout']!.call(fake.self)
    expect(pages.get(other)!.hide).toHaveBeenCalled()
    expect(pages.get(other)!.show).not.toHaveBeenCalled()
    expect(pages.get(tab.id)!.show.mock.calls[0]![0]).toMatchObject({ y: 106 })
  })
})
