// « Message suivant » and « Plus tard » at the door of the main process: a number and one of two words, from a surface of ours.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const { registerIpc } = await import('./ipc')

const state = createInitialState({ now: 0, newId: () => 'x' })
const browser = fakeBrowser()
registerIpc(browser.self as never, { get: () => state, subscribe: () => () => {} } as never, {} as never, new Set([1]))

beforeEach(() => void (browser.calls.length = 0))

/** What reached the notices: the door also asks whether the window is locked. */
const turned = () => browser.calls.filter((call) => call.name !== 'isWindowLocked')

describe('turning the card notices', () => {
  it('passes the two turns on', () => {
    sendFrom(1, Channel.toastTurn, 4, 'next')
    sendFrom(1, Channel.toastTurn, 4, 'later')
    expect(turned()).toEqual([{ name: 'nextToast', args: [4] }, { name: 'laterToast', args: [4] }])
  })

  it('ignores anything else, and a page that is no surface of ours', () => {
    sendFrom(1, Channel.toastTurn, '4', 'next')
    sendFrom(1, Channel.toastTurn, 4, 'all')
    sendFrom(99, Channel.toastTurn, 4, 'next')
    expect(turned()).toEqual([])
  })
})
