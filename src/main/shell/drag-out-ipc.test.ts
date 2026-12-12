// The channel of the drag as a window registers it (registerIpc) and as the bridge of the interface sends it (the preload script): the id alone
// crosses, and only from a page of the window.
import { describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import type { LuciumApi } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { ipcHost, sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const { registerIpc } = await import('./ipc')

describe('the channel that drags a download out', () => {
  it('reaches the browser of the window with the id, and nothing from another sender does', () => {
    const state = createInitialState({ now: 0, newId: () => 'x' })
    const dragDownload = vi.fn(async () => {})
    const { self } = fakeBrowser()
    Object.assign(self as object, { dragDownload })
    registerIpc(self as never, { get: () => state, subscribe: () => () => {} } as never, {} as never, new Set([1]))
    sendFrom(1, Channel.dragDownload, 'dl-1')
    sendFrom(99, Channel.dragDownload, 'dl-2')
    expect(dragDownload.mock.calls).toEqual([['dl-1']])
  })

  it('is exposed to the interface as dragDownload', async () => {
    vi.stubGlobal('location', { search: '' })
    await import('../../preload/index')
    const api = ipcHost.exposed.get('lucium') as LuciumApi
    ipcHost.sent.length = 0
    api.dragDownload('dl-1')
    expect(ipcHost.sent).toEqual([{ kind: 'send', channel: Channel.dragDownload, args: ['dl-1'] }])
    vi.unstubAllGlobals()
  })
})
