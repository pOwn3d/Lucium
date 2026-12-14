import { describe, expect, it } from 'vitest'
import { unreadPageCount, type BadgeWindow } from './dock-badge'
import { isFeatureOn } from './features'
import { defaultSettings, type TabItem } from './model'

const tab = (id: string, more: Partial<TabItem> = {}): TabItem => ({ id, spaceId: 's', url: 'https://mail.example/', title: 'Mail', pinned: false, createdAt: 1, lastActiveAt: 1, ...more })
const info = { loading: false, audible: false, muted: false, awake: true }
const window = (more: Partial<BadgeWindow> = {}): BadgeWindow => ({
  tabs: [tab('count'), tab('mark'), tab('read'), tab('hidden', { private: true }), tab('shut', { spaceId: 'locked' })],
  runtime: { count: { ...info, unread: 40 }, mark: { ...info, unreadMark: '!' }, read: info, hidden: { ...info, unread: 3 }, shut: { ...info, unread: 3 }, gone: { ...info, unread: 3 } },
  privateWindow: false,
  isLocked: (t) => t.spaceId === 'locked',
  ...more
})

describe('the number on the Dock icon', () => {
  it('counts the pages with something unread, not the messages, and no private, locked or closed tab', () => {
    expect(unreadPageCount([window()])).toBe(2)
  })

  it('is empty for a private window', () => {
    expect(unreadPageCount([window({ privateWindow: true })])).toBe(0)
  })

  it('counts a tab that two windows show once', () => {
    expect(unreadPageCount([window(), window()])).toBe(2)
  })

  it('is off by default', () => {
    expect(isFeatureOn(defaultSettings(), 'dock-badge')).toBe(false)
  })
})
