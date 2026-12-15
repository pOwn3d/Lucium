import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc-channels'

const listed = [{ host: 'ads.example', count: 3 }]
vi.mock('../blocking', () => ({ blockingService: () => ({ blockedHosts: (id: string) => (id === 'unknown' ? [] : listed), blockedCount: () => 3 }) }))

const { BrowserNetwork } = await import('./browser-network')

type Asked = (this: unknown, tabId: string) => unknown
const blockedHosts = BrowserNetwork.prototype.blockedHosts as unknown as Asked

const blockedCount = BrowserNetwork.prototype.blockedCount as unknown as Asked

const windowWith = (privateWindow: boolean, tabs: Array<{ id: string; private?: boolean; spaceId?: string }>) => ({
  isPrivate: () => privateWindow,
  isTabLocked: (tab: { spaceId?: string }) => tab.spaceId === 'locked',
  store: { get: () => ({ tabs }) }
})

describe('the hosts blocked on a tab, as the window gives them', () => {
  it('lists them for a tab of this window', () => {
    expect(blockedHosts.call(windowWith(false, [{ id: 'a' }]), 'a')).toEqual(listed)
  })

  it('lists none and counts 0 for a locked tab, though the blocker still holds what its page did', () => {
    const browser = windowWith(false, [{ id: 'a', spaceId: 'locked' }, { id: 'b', spaceId: 'open' }])
    expect(blockedHosts.call(browser, 'a')).toEqual([])
    expect(blockedCount.call(browser, 'a')).toBe(0)
    expect(blockedHosts.call(browser, 'b')).toEqual(listed)
    expect(blockedCount.call(browser, 'b')).toBe(3)
  })

  it('lists none for a private tab, however many hosts the blocker saw', () => {
    expect(blockedHosts.call(windowWith(false, [{ id: 'a', private: true }]), 'a')).toEqual([])
  })

  it('lists none in a private window', () => {
    expect(blockedHosts.call(windowWith(true, [{ id: 'a' }]), 'a')).toEqual([])
  })

  it('lists none for a tab this window does not hold', () => {
    expect(blockedHosts.call(windowWith(false, [{ id: 'a' }]), 'b')).toEqual([])
  })
})

describe('the channel of the hosts blocked on a tab', () => {
  const source = (path: string): string => readFileSync(join(__dirname, path), 'utf8')

  it('is named once, asked through the preload, and answered only to a guarded sender that sent the id of a tab no lock hides', () => {
    expect(Channel.blockedHosts).toBe('lucium:blocked-hosts')
    expect(source('../../preload/index.ts')).toContain('blockedHosts: (tabId) => ipcRenderer.invoke(Channel.blockedHosts, tabId)')
    expect(source('ipc.ts')).toContain("ipcMain.handle(Channel.blockedHosts, (e, tabId: unknown) => (guard(e.sender, Channel.blockedHosts) && shownTab(tabId) ? browser.blockedHosts(tabId) : []))")
    expect(source('ipc.ts')).toContain("const shownTab = (tabId: unknown): tabId is string => typeof tabId === 'string' && !browser.namesLockedTarget({ id: tabId })")
  })
})
