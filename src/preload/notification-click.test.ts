import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NOTIFICATION_CLICK } from '../shared/notification-click'

const contextBridge = { executeInMainWorld: vi.fn() }
const ipcRenderer = { send: vi.fn() }
vi.mock('electron', () => ({ contextBridge, ipcRenderer }))
const { installNotificationClick } = await import('./notification-click')

/** A page's `Notification`: an event target whose click the test fires, trusted (the system's) or not (the page's own). */
class FakeNotification {
  static permission = 'granted'
  listeners: ((event: { isTrusted: boolean }) => void)[] = []
  constructor(readonly title: string) {}
  click(isTrusted: boolean): void {
    for (const listener of this.listeners) listener({ isTrusted })
  }
}
const page: { Notification: typeof FakeNotification } = { Notification: FakeNotification }

beforeEach(() => {
  vi.clearAllMocks()
  page.Notification = FakeNotification
  vi.stubGlobal('window', page)
  vi.stubGlobal('EventTarget', {
    prototype: {
      addEventListener(this: FakeNotification, type: string, listener: (event: { isTrusted: boolean }) => void) {
        if (type === 'click') this.listeners.push(listener)
      }
    }
  })
  installNotificationClick()
  const { func, args } = contextBridge.executeInMainWorld.mock.calls[0]![0] as { func: (clicked: () => void) => void; args: [() => void] }
  func(...args)
})
afterEach(() => vi.unstubAllGlobals())

describe('the click on a notification of a page', () => {
  it('is sent with nothing but the channel, and the page keeps its Notification', () => {
    const shown = new page.Notification('Hello')
    expect(shown).toBeInstanceOf(FakeNotification)
    expect(page.Notification.permission).toBe('granted')
    shown.click(true)
    expect(ipcRenderer.send.mock.calls).toEqual([[NOTIFICATION_CLICK]])
  })

  it('sends nothing for a click the page dispatched itself', () => {
    new page.Notification('Hello').click(false)
    expect(ipcRenderer.send).not.toHaveBeenCalled()
  })
})
