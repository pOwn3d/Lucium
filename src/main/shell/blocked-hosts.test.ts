import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc-channels'

const listed = [{ host: 'ads.example', count: 3 }]
const cumulated = [{ host: 'old.example', count: 5 }]
vi.mock('../blocking', () => ({ blockingService: () => ({ blockedHosts: (id: string) => (id === 'unknown' ? [] : listed), siteBlockedHosts: () => cumulated, blockedCount: () => 3 }) }))

const { BrowserNetwork } = await import('./browser-network')

type Asked = (this: unknown, tabId: string) => unknown
const blockedHosts = BrowserNetwork.prototype.blockedHosts as unknown as Asked

const blockedCount = BrowserNetwork.prototype.blockedCount as unknown as Asked

const scope = (BrowserNetwork.prototype as unknown as { reportScope: (pageId: string | null) => string | null }).reportScope
const report = { page: listed, site: cumulated }
const none = { page: [], site: [] }

const windowWith = (privateWindow: boolean, tabs: Array<{ id: string; private?: boolean; spaceId?: string }>) => ({
  isPrivate: () => privateWindow,
  isTabLocked: (tab: { spaceId?: string }) => tab.spaceId === 'locked',
  store: { get: () => ({ tabs: tabs.map((tab) => ({ spaceId: 'open', url: 'https://news.test/', ...tab })), spaces: [{ id: 'open', profileId: 'p1' }, { id: 'vault', profileId: 'p1' }], settings: { lockedSpaces: ['vault'] } }) },
  ownerOf: () => undefined,
  reportScope: scope
})

describe('the hosts blocked on a tab, as the window gives them', () => {
  it('lists them for a tab of this window', () => {
    expect(blockedHosts.call(windowWith(false, [{ id: 'a' }]), 'a')).toEqual(report)
  })

  it('lists none and counts 0 for a locked tab, though the blocker still holds what its page did', () => {
    const browser = windowWith(false, [{ id: 'a', spaceId: 'locked' }, { id: 'b', spaceId: 'open' }])
    expect(blockedHosts.call(browser, 'a')).toEqual(none)
    expect(blockedCount.call(browser, 'a')).toBe(0)
    expect(blockedHosts.call(browser, 'b')).toEqual(report)
    expect(blockedCount.call(browser, 'b')).toBe(3)
  })

  it('lists none for a private tab, however many hosts the blocker saw', () => {
    expect(blockedHosts.call(windowWith(false, [{ id: 'a', private: true }]), 'a')).toEqual(none)
  })

  it('lists none in a private window', () => {
    expect(blockedHosts.call(windowWith(true, [{ id: 'a' }]), 'a')).toEqual(none)
  })

  it('lists none for a tab this window does not hold', () => {
    expect(blockedHosts.call(windowWith(false, [{ id: 'a' }]), 'b')).toEqual(none)
  })
})

describe('the pages whose blocks go in the report of their site', () => {
  it('are the tabs of an ordinary window, under the profile of their space', () => {
    expect(scope.call(windowWith(false, [{ id: 'a' }]), 'a')).toBe('p1')
  })

  it.each([
    ['a private tab', false, [{ id: 'a', private: true }], 'a'],
    ['a private window', true, [{ id: 'a' }], 'a'],
    ['a tab of a space a lock protects, even unlocked', false, [{ id: 'a', spaceId: 'vault' }], 'a'],
    ['a page that is no tab', false, [{ id: 'a' }], 'mini'],
    ['no page', false, [{ id: 'a' }], null]
  ])('are not %s', (_name, privateWindow, tabs, pageId) => {
    expect(scope.call(windowWith(privateWindow, tabs), pageId)).toBeNull()
  })

  it('lists the page but no report of the site for a tab of a protected space that is unlocked', () => {
    expect(blockedHosts.call(windowWith(false, [{ id: 'a', spaceId: 'vault' }]), 'a')).toEqual({ page: listed, site: [] })
  })

  it('are told to the blocker by the request filter', () => {
    expect(readFileSync(join(__dirname, 'browser-network.ts'), 'utf8')).toContain('verdict({ ...request, reportScope: this.reportScope(request.pageId) },')
  })
})

describe('the channel of the hosts blocked on a tab', () => {
  const source = (path: string): string => readFileSync(join(__dirname, path), 'utf8')

  it('is named once, asked through the preload, and answered only to a guarded sender that sent the id of a tab no lock hides', () => {
    expect(Channel.blockedHosts).toBe('lucium:blocked-hosts')
    expect(source('../../preload/index.ts')).toContain('blockedHosts: (tabId) => ipcRenderer.invoke(Channel.blockedHosts, tabId)')
    expect(source('ipc.ts')).toContain("ipcMain.handle(Channel.blockedHosts, (e, tabId: unknown) => (guard(e.sender, Channel.blockedHosts) && shownTab(tabId) ? browser.blockedHosts(tabId) : NO_BLOCKED_REPORT))")
    expect(source('ipc.ts')).toContain("const shownTab = (tabId: unknown): tabId is string => isId(tabId) && !browser.namesLockedTarget({ id: tabId })")
  })
})
