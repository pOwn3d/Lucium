// The button ☰ of the toolbar at the door of the main process (ipc.ts): the interface of a window may ask for the menu of the application at a point, and
// nobody else may. What the browser does with the point (reads it again, scales it, opens the menu): layout-calls.test.ts.

import { describe, expect, it, vi } from 'vitest'
import { Channel, type LuciumApi } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { invokeFrom, ipcHost } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const { registerIpc } = await import('./ipc')

const state = createInitialState({ now: 0, newId: () => 'x' })
const store = { get: () => state, subscribe: () => () => {} } as never
// Whether a menu opens, and what says it closed: the test closes it.
const menu = { opens: true, asked: [] as unknown[], close: (): void => {} }
const browser = fakeBrowser({ popupAppMenu: (request: unknown, closed: () => void) => (menu.asked.push(request), (menu.close = closed), menu.opens) })
registerIpc(browser.self as never, store, {} as never, new Set([1]))

/** Whether `answer` is settled once what was due has run. */
async function settled(answer: unknown): Promise<boolean> {
  let done = false
  void Promise.resolve(answer).then(() => (done = true))
  await new Promise((resolve) => setImmediate(resolve))
  return done
}

describe('the request for the menu of the application', () => {
  it('is handed to the browser of the window with the point the interface named, and answered when the menu closes', async () => {
    menu.asked = []
    const answer = invokeFrom(1, Channel.showAppMenu, { x: 14, y: 42 })
    expect(menu.asked).toEqual([{ x: 14, y: 42 }])
    expect(await settled(answer)).toBe(false)
    menu.close()
    expect(await settled(answer)).toBe(true)
  })

  it('is answered at once when no menu opens: the title is not left marked', async () => {
    menu.opens = false
    expect(await settled(invokeFrom(1, Channel.showAppMenu, { x: -1, y: 0 }))).toBe(true)
    menu.opens = true
  })

  it('is ignored from a page that is no surface of ours', () => {
    menu.asked = []
    expect(invokeFrom(99, Channel.showAppMenu, { x: 14, y: 42 })).toBeUndefined()
    expect(menu.asked).toEqual([])
  })
})

// The bridge of the interface (the preload script) sends it on its own channel, with the point alone.
describe('the wiring of the button ☰ in the bridge of the interface', () => {
  it('sends the request on its own channel', async () => {
    vi.stubGlobal('location', { search: '' })
    try {
      await import('../../preload/index')
      const api = ipcHost.exposed.get('lucium') as LuciumApi
      ipcHost.sent.length = 0
      void api.showAppMenu({ x: 14, y: 42 })
      expect(ipcHost.sent).toEqual([{ kind: 'invoke', channel: Channel.showAppMenu, args: [{ x: 14, y: 42 }] }])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
