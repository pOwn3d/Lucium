// The pass of the automatic archive asks each page before the tab goes (`Browser.archiveSweep`): the real methods of the shell over the real
// reducer, with stand-ins for the pages.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action, type Ctx } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { tp } from '@shared/i18n'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({} as Record<string, unknown>, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)
const HOUR = 3_600_000

interface PageSays {
  unsentInput?: boolean
  pictureInPicture?: boolean
  /** Its `beforeunload` cancels the close. */
  holds?: boolean
  audible?: boolean
  capturing?: boolean
  downloading?: boolean
  frozen?: boolean
}

function rig(says: PageSays) {
  let n = 0
  const ctx: Ctx = { now: 1_000, newId: () => `t${++n}` }
  let state: SidebarState = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url: 'https://a.example/' }, ctx)
  const id = state.tabs.at(-1)!.id
  state = reduce(state, { type: 'tab/open', url: 'https://b.example/' }, ctx)
  const page = {
    probeForSleep: vi.fn(async () => ({ unsentInput: says.unsentInput === true, pictureInPicture: says.pictureInPicture === true })),
    release: vi.fn(async () => says.holds !== true),
    usesCapture: () => says.capturing === true,
    thaw: vi.fn(async () => undefined)
  }
  const pages = new Map([[id, page]])
  const group = new Set<unknown>()
  const toasts: Array<{ message: string; action?: { run(): void } }> = []
  const overlays: unknown[] = []
  const fake = fakeBrowser({
    store: { get: () => state, root: () => ({ get: () => state }) },
    group,
    pages,
    frozen: new Set(says.frozen ? [id] : []),
    autoFrozen: new Set(),
    idleSince: new Map([[id, 1_000]]),
    runtime: { tabs: { [id]: { loading: false, audible: says.audible === true, muted: false, awake: true } } },
    visible: new Set(),
    shownTabId: null,
    fullscreenTab: null,
    floatingVideo: null,
    callWindow: null,
    videoSpace: null,
    sleepKept: new Map(),
    archiving: null,
    downloadSources: new Map(says.downloading ? [['d', id]] : []),
    tabsShownInGroup: () => [],
    destroyPage: (gone: string) => pages.delete(gone),
    publish: () => undefined,
    setAwake: () => undefined,
    isShown: () => false,
    dispatch: (action: Action) => {
      state = reduce(state, action, { ...ctx, now: Date.now() })
    },
    archiveSweep: shell['archiveSweep'],
    archiveOnce: shell['archiveOnce'],
    tellFirstArchive: shell['tellFirstArchive'],
    showToast: (message: string, action?: { run(): void }) => void toasts.push({ message, action }),
    openOverlay: (request: unknown) => void overlays.push(request),
    freeForArchive: shell['freeForArchive'],
    releaseAsk: shell['releaseAsk'],
    releaseClose: shell['releaseClose'],
    releasePage: shell['releasePage'],
    thawPage: shell['thawPage'],
    sleepFacts: shell['sleepFacts'],
    sleepRules: shell['sleepRules'],
    autoVerdict: shell['autoVerdict']
  })
  fake.self['leader'] = fake.self
  group.add(fake.self)
  vi.spyOn(Date, 'now').mockReturnValue(1_000 + 24 * HOUR)
  const sweep = () => shell['archiveSweep']!.call(fake.self) as Promise<void>
  return { id, page, pages, sweep, toasts, overlays, seen: () => state.settings.archiveNoticeSeen, has: () => state.tabs.some((tab) => tab.id === id), archived: () => state.archive.map((entry) => entry.url) }
}

describe('the automatic archive and the page of a tab', () => {
  it('takes a tab whose page holds nothing, once that page let itself be closed', async () => {
    const r = rig({})
    await r.sweep()
    expect(r.page.release).toHaveBeenCalledOnce()
    expect(r.archived()).toEqual(['https://a.example/'])
  })

  it('takes a frozen tab that holds nothing, after waking it to ask', async () => {
    const r = rig({ frozen: true })
    await r.sweep()
    expect(r.page.thaw).toHaveBeenCalledOnce()
    expect(r.has()).toBe(false)
  })

  it.each<[string, PageSays]>([
    ['text typed and not sent', { unsentInput: true }],
    ['a confirmation on leaving (beforeunload)', { holds: true }],
    ['sound', { audible: true }],
    ['the camera or the microphone', { capturing: true }],
    ['a download under way', { downloading: true }],
    ['a video in Picture in Picture', { pictureInPicture: true }]
  ])('leaves a tab with %s, with its page', async (_what, says) => {
    const r = rig(says)
    await r.sweep()
    expect(r.has()).toBe(true)
    expect(r.pages.has(r.id)).toBe(true)
    expect(r.archived()).toEqual([])
  })
})

describe('the pages of a tab the pass closed', () => {
  it('stay with its entry of the archive, for Back', () => {
    const history = { entries: [{ url: 'https://a.example/1', title: '1' }, { url: 'https://a.example/', title: 'a' }], index: 1 }
    const tab = { id: 'x', url: 'https://a.example/' }
    const take = vi.fn(() => history)
    const fake = fakeBrowser({ leader: { slept: { take } }, ownerOf: () => ({ pages: new Map() }), sessionKeyOf: () => 'profile:default' })
    const ctx = shell['closedHistoryCtx']!.call(fake.self, { settings: { reopenHistory: true }, tabs: [tab] }) as { closedHistory: (id: string) => unknown }
    expect(ctx.closedHistory('x')).toBe(history)
    expect(take).toHaveBeenCalledWith(tab, 'profile:default')
  })
})

describe('the first time the automatic archive takes a tab', () => {
  it('says where the tabs went, once, with a way to the archive', async () => {
    const r = rig({})
    await r.sweep()
    expect(r.toasts.map((toast) => toast.message)).toEqual([tp('browser.premier-archivage', 1)])
    expect(r.seen()).toBe(true)
    r.toasts[0]!.action!.run()
    expect(r.overlays).toEqual([{ panel: 'archive' }])
  })

  it('stays silent when nothing left', async () => {
    const r = rig({ audible: true })
    await r.sweep()
    expect(r.toasts).toEqual([])
    expect(r.seen()).toBe(false)
  })
})
