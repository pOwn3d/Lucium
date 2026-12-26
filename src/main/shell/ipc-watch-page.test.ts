// « Surveiller la page actuelle » of the Settings at the door of the main process: no argument, the page is read there, and a stranger is not heard.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel, type LuciumApi } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { ipcHost, sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const { registerIpc } = await import('./ipc')

const state = createInitialState({ now: 0, newId: () => 'x' })
const store = { get: () => state, subscribe: () => () => {} } as never
const watched: unknown[][] = []
const browser = fakeBrowser({ watchPage: async (...args: unknown[]) => void watched.push(args) })
registerIpc(browser.self as never, store, {} as never, new Set([1]))

beforeEach(() => {
  watched.length = 0
})

describe('the channel of « Surveiller la page actuelle »', () => {
  it('watches the whole page on screen, whatever the message carries', () => {
    sendFrom(1, Channel.watchCurrentPage, 'https://elsewhere.example/', true)
    expect(watched).toEqual([[false]])
  })

  it('is ignored from a page that is no surface of ours', () => {
    sendFrom(99, Channel.watchCurrentPage)
    expect(watched).toEqual([])
  })

  it('is sent by the bridge of the interface with no argument', async () => {
    vi.stubGlobal('location', { search: '' })
    try {
      await import('../../preload/index')
      ipcHost.sent.length = 0
      ;(ipcHost.exposed.get('lucium') as LuciumApi).watchCurrentPage()
      expect(ipcHost.sent).toEqual([{ kind: 'send', channel: Channel.watchCurrentPage, args: [] }])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
