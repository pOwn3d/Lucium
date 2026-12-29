// What the notification of « Rappel d'onglet » shows while the tab's space is locked: the real method of the shell, which reads the lock, run on a
// stand-in for the window (browser-fake.test-support.ts).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const shown = vi.hoisted(() => [] as Array<{ body: string }>)
vi.mock('electron', () => {
  class Notification {
    static isSupported = (): boolean => true
    constructor(private readonly options: { body: string }) {}
    show(): void {
      shown.push(this.options)
    }
  }
  // Every other name of Electron answers a stand-in that does nothing.
  const quiet = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (quiet(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({ Notification } as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : quiet(prop) ? undefined : stub), has: (target, prop) => prop in target || !quiet(prop) })
})
const { Browser } = await import('./browser')
const { setLockService } = await import('../lock-service')

afterEach(() => setLockService(null))

describe('the notification of a tab reminder', () => {
  it('names the page, and nothing of a tab a lock hides', () => {
    const notify = (reminder: unknown): unknown => methodsOf(Browser.prototype)['showReminderNotification']!.call(fakeBrowser().self, reminder)
    const reminder = { spaceId: 'work', title: 'Page de travail' }
    const lock = (lockedSpaces: string[], appLocked = false): void => setLockService({ lockedSpaces: () => lockedSpaces, isAppLocked: () => appLocked } as never)

    lock([])
    notify(reminder)
    lock(['work'])
    notify(reminder)
    lock([], true)
    notify(reminder)

    expect(shown.map((notification) => notification.body)).toEqual(['Page de travail', '', ''])
  })
})
