import { describe, expect, it } from 'vitest'
import type { TabItem } from './model'
import { notificationClickTab, type NotificationClickWindow } from './notification-click'

const tab = (id: string, more: Partial<TabItem> = {}): TabItem => ({ id, spaceId: 's', url: 'https://mail.example/', title: 'Mail', pinned: false, createdAt: 1, lastActiveAt: 1, ...more })
const open: NotificationClickWindow = { privateWindow: false, isLocked: (t) => t.spaceId === 'locked' }
const state = { tabs: [tab('a'), tab('hidden', { private: true }), tab('shut', { spaceId: 'locked' })] }

describe('the tab a click on a notification shows', () => {
  it('is the tab of the page that showed it', () => {
    expect(notificationClickTab(state, 'a', open)).toBe('a')
  })

  it('is none for an unknown id', () => {
    expect(notificationClickTab(state, 'gone', open)).toBeNull()
  })

  it('is none for a private tab, and none in a private window', () => {
    expect(notificationClickTab(state, 'hidden', open)).toBeNull()
    expect(notificationClickTab(state, 'a', { ...open, privateWindow: true })).toBeNull()
  })

  it('is none for a locked tab', () => {
    expect(notificationClickTab(state, 'shut', open)).toBeNull()
  })
})
