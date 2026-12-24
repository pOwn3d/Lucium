// The wiring of tab sharing in the shell, run on stand-ins of the class Browser: which tabs a call may be offered (browser-media.ts), the mark of the
// tab being shared and its removal, the sheet's hooks of a page (browser-pages.ts) and the shared tab that is never put to sleep (browser-sleep.ts).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SidebarState, TabItem } from '@shared/model'
import { t } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import { TAB_SHARE_START_MS, TAB_SHARE_TICK_MS } from './tab-share'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const locked = vi.hoisted(() => ({ spaces: [] as string[] }))

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = {}
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('../lock-service', () => ({ getLockService: () => ({ lockedSpaces: () => locked.spaces }) }))

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const tabItem = (id: string, extra: Partial<TabItem> = {}): TabItem => ({ id, spaceId: 'perso', url: `https://${id}.example.org/`, title: id, pinned: false, createdAt: 1, lastActiveAt: 1, ...extra })

const base = createInitialState({ now: 0, newId: () => 'x' })
const STATE: SidebarState = { ...base, spaces: [{ ...base.spaces[0]!, id: 'perso', name: 'Perso' }], tabs: [tabItem('meet'), tabItem('notes', { lastActiveAt: 9 })] }

function host(own: Record<string, unknown> = {}) {
  const self: Record<string, unknown> = {
    store: { get: () => STATE },
    pages: new Map<string, unknown>([['meet', {}], ['notes', {}]]),
    runtime: { tabs: { meet: {}, notes: { loading: false } }, canGoBack: false, canGoForward: false },
    win: { isDestroyed: () => false },
    ownerOf: () => undefined,
    isPrivate: () => false,
    markShared: shell['markShared'],
    ...own
  }
  return fakeBrowser(self)
}
const offered = (self: unknown) => shell['shareableTabsFor']!.call(self, 'meet') as { space: string; tabs: { id: string }[] }
const markOf = (self: Record<string, unknown>) => (self['runtime'] as { tabs: Record<string, Record<string, unknown>> }).tabs['notes']

beforeEach(() => {
  locked.spaces = []
})

describe('the tabs a call may be offered', () => {
  it('are those of the space of the call, with its name', () => {
    const { space, tabs } = offered(host().self)
    expect(space).toBe('Perso')
    expect(tabs.map((tab) => tab.id)).toEqual(['notes', 'meet'])
  })

  it('are none from a locked space', () => {
    locked.spaces = ['perso']
    expect(offered(host().self)).toEqual({ space: '', tabs: [] })
  })

  it('are none from a private window', () => {
    expect(offered(host({ isPrivate: () => true }).self)).toEqual({ space: '', tabs: [] })
  })
})

describe('the mark of a shared tab', () => {
  afterEach(() => vi.useRealTimers())

  it('is set with the call, said in a notice, and taken away when the capture stops', () => {
    vi.useFakeTimers()
    let captured = true
    const fake = host({ pages: new Map([['notes', { isBeingCaptured: () => captured }]]) })
    shell['tabShared']!.call(fake.self, 'notes', { site: 'meet.example', tabId: 'meet' })
    expect(markOf(fake.self)).toEqual({ loading: false, sharedWith: { site: 'meet.example', tabId: 'meet' } })
    expect(fake.calls).toContainEqual({ name: 'showToast', args: [t('share-picker.onglet-partage', { title: 'notes', site: 'meet.example' })] })
    expect(fake.names()).toContain('publish')
    vi.advanceTimersByTime(TAB_SHARE_START_MS + TAB_SHARE_TICK_MS)
    expect(markOf(fake.self)).toHaveProperty('sharedWith')
    captured = false
    vi.advanceTimersByTime(TAB_SHARE_TICK_MS)
    expect(markOf(fake.self)).toEqual({ loading: false })
  })

  it('is what the page of a tab is wired to, with the tab of the call as the one to go back to', () => {
    const tabShared = vi.fn()
    const shareableTabsFor = vi.fn()
    const fake = host({ tabShared, shareableTabsFor })
    const events = shell['pageEvents']!.call(fake.self, tabItem('meet')) as { shareableTabs(): unknown; tabShared(tabId: string, site: string): void }
    events.shareableTabs()
    events.tabShared('notes', 'meet.example')
    expect(shareableTabsFor).toHaveBeenCalledWith('meet')
    expect(tabShared).toHaveBeenCalledWith('notes', { site: 'meet.example', tabId: 'meet' })
  })

  it('keeps the shared tab out of sleep', () => {
    const facts = (sharedWith?: { site: string; tabId: string }) =>
      (shell['sleepFacts']!.call(host({ runtime: { tabs: { notes: sharedWith ? { sharedWith } : {} } }, idleSince: new Map(), downloadSources: new Map(), leader: { downloadSources: new Map() }, group: new Set(), frozen: new Set() }).self, 'notes', 0) as { capturing: boolean }).capturing
    expect(facts()).toBe(false)
    expect(facts({ site: 'meet.example', tabId: 'meet' })).toBe(true)
  })
})
