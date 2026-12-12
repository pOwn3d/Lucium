// « Aperçu mobile » at the door of the main process (ipc.ts): the interface names a tab by its id, and nothing else reaches the window.
// What the window does with it: phone-preview-wiring.test.ts.

import { describe, expect, it, vi } from 'vitest'
import { Channel, type LuciumApi } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { ipcHost, sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const { registerIpc } = await import('./ipc')

const state = createInitialState({ now: 0, newId: () => 'x' })
const asked: unknown[] = []
registerIpc(fakeBrowser({ namesLockedTarget: () => false, togglePhonePreview: (id: unknown) => void asked.push(id) }).self as never, { get: () => state, subscribe: () => () => {} } as never, {} as never, new Set([1]))

describe('the request for « Aperçu mobile »', () => {
  it('is handed to the window with the tab id', () => {
    asked.length = 0
    sendFrom(1, Channel.togglePhonePreview, 'tab-1')
    expect(asked).toEqual(['tab-1'])
  })

  it('is refused without a tab id: the window would take the tab on screen for a missing one', () => {
    asked.length = 0
    for (const id of [undefined, null, 7, {}, ['tab-1']]) sendFrom(1, Channel.togglePhonePreview, id)
    expect(asked).toEqual([])
  })

  it('is sent by the bridge of the interface on its own channel', async () => {
    vi.stubGlobal('location', { search: '' })
    try {
      await import('../../preload/index')
      ipcHost.sent.length = 0
      ;(ipcHost.exposed.get('lucium') as LuciumApi).togglePhonePreview('tab-1')
      expect(ipcHost.sent).toEqual([{ kind: 'send', channel: Channel.togglePhonePreview, args: ['tab-1'] }])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
