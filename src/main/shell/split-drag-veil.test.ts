// The veil of a tab dragged from the sidebar onto the page (card 1085: "sometimes the drop zones are not offered"). The real methods of the class Browser
// run on a stand-in for the window (browser-fake.test-support.ts); the clock is the test's own, and so is the picture of the page, which takes as long as the test says.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Ctx } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const own: Record<string, unknown> = { nativeImage: { createFromBuffer: () => ({ isEmpty: () => false, toJPEG: () => Buffer.from('jpeg') }) } }
  return new Proxy(own, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const { SPLIT_DRAG_GRACE_MS, VEIL_PICTURE_WAIT_MS } = await import('./browser-base')
const shell = methodsOf(Browser.prototype)

type Opened = { panel: string; snapshot?: string | null; tabId?: string }

/** A window with three tabs (the first on screen), a page whose picture is taken by `take`, and `shown` as the panel already open, if any. */
function windowWith(options: { shown?: { panel: string } | null; take?: () => Promise<Buffer | null>; hasPage?: boolean; pictureWaitMs?: number; patch?: Partial<SidebarState['settings']> } = {}) {
  let n = 0
  const ctx: Ctx = { now: 1_000_000, newId: () => `id${++n}` }
  let state: SidebarState = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url: 'https://a.example/' }, ctx)
  state = reduce(state, { type: 'tab/open', url: 'https://b.example/', background: true }, ctx)
  state = { ...state, settings: { ...state.settings, ...options.patch } }
  const opened: Opened[] = []
  const closed: string[] = []
  const fake = fakeBrowser({
    store: { get: () => state },
    overlayRequest: options.shown ?? null,
    splitDrag: null,
    splitDragCounter: 0,
    veilPictureWaitMs: options.pictureWaitMs ?? VEIL_PICTURE_WAIT_MS,
    activePage: () => (options.hasPage === false ? undefined : {}),
    capture: options.take ?? (() => Promise.resolve(Buffer.from('png'))),
    pages: new Map(),
    toCss: (rect: unknown) => rect,
    stageRect: () => ({ x: 0, y: 0, width: 1000, height: 700 }),
    placement: () => ({ right: false }),
    openOverlay: (request: Opened) => {
      opened.push(request)
      fake.self['overlayRequest'] = request
    },
    closeOverlay: () => {
      closed.push(String((fake.self['overlayRequest'] as { panel?: string } | null)?.panel))
      fake.self['overlayRequest'] = null
    }
  })
  for (const name of ['beginSplitDrag', 'endSplitDrag', 'closeSplitDrag', 'openSplitVeil', 'veilPicture', 'dropOnPage']) fake.self[name] = shell[name]
  return {
    begin: (id = state.tabs[1]!.id) => (shell['beginSplitDrag'] as (id: string) => void).call(fake.self, id),
    end: () => (shell['endSplitDrag'] as () => void).call(fake.self),
    opened,
    closed,
    veils: () => opened.filter((request) => request.panel === 'splitdrop')
  }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('the veil of a tab dragged onto the page', () => {
  it('opens once the picture of the page is taken (the way it works when nothing is in the way)', async () => {
    const w = windowWith()
    w.begin()
    await vi.advanceTimersByTimeAsync(0)
    expect(w.veils()).toHaveLength(1)
    expect(w.veils()[0]!.snapshot).toMatch(/^data:image\/jpeg;base64,/)
  })

  it('opens even when the picture of the page takes very long (a page that is busy, a Mac under load): a plain card, the drag still goes on', async () => {
    // The capture settles only after ten seconds; the person has been dragging the tab over the page for a good while by then.
    const w = windowWith({ take: () => new Promise((done) => setTimeout(() => done(Buffer.from('png')), 10_000)) })
    w.begin()
    await vi.advanceTimersByTimeAsync(1000)
    expect(w.veils()).toHaveLength(1)
    expect(w.veils()[0]!.snapshot).toBeNull()
  })

  it('waits for the picture as long as the window says (the engine checks give a slow runner more than the 300 ms of a person)', async () => {
    const w = windowWith({ pictureWaitMs: 3000, take: () => new Promise((done) => setTimeout(() => done(Buffer.from('png')), 1000)) })
    w.begin()
    await vi.advanceTimersByTimeAsync(1000)
    expect(w.veils()).toHaveLength(1)
    expect(w.veils()[0]!.snapshot).toMatch(/^data:image\/jpeg;base64,/)
  })

  it('opens even when the picture of the page never comes', async () => {
    const w = windowWith({ take: () => new Promise(() => undefined) })
    w.begin()
    await vi.advanceTimersByTimeAsync(1000)
    expect(w.veils()).toHaveLength(1)
  })

  it('does not open when the drag ended while the picture was being taken, and keeps no veil for the next one', async () => {
    const w = windowWith({ take: () => new Promise((done) => setTimeout(() => done(Buffer.from('png')), SPLIT_DRAG_GRACE_MS * 3)) })
    w.begin()
    w.end()
    await vi.advanceTimersByTimeAsync(SPLIT_DRAG_GRACE_MS + 10)
    await vi.advanceTimersByTimeAsync(1000)
    expect(w.veils()).toHaveLength(0)
  })

  it('writes in the log which rule refused a drag that offered no zone (a missing veil is otherwise silent)', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const w = windowWith({ shown: { panel: 'find' } })
    w.begin()
    await vi.advanceTimersByTimeAsync(0)
    expect(info).toHaveBeenCalledWith(expect.stringMatching(/\[split-drag\] no veil for tab .*: panel-open \(panel find\)/))
    info.mockRestore()
  })

  it('does not open over a panel that is open, with the setting off, or with no page (the documented limits)', async () => {
    for (const w of [windowWith({ shown: { panel: 'find' } }), windowWith({ patch: { dragToSplit: false } }), windowWith({ hasPage: false })]) {
      w.begin()
      await vi.advanceTimersByTimeAsync(1000)
      expect(w.veils()).toHaveLength(0)
    }
  })
})
