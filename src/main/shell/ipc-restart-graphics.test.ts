// « Relancer Lucium » of the Settings at the door of the main process: heard from our own surfaces only, and only while a change waits for it.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel, type LuciumApi } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { ipcHost, sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const { registerIpc } = await import('./ipc')
const { setSettingsRestart } = await import('./software-rendering')

const state = createInitialState({ now: 0, newId: () => 'x' })
let softwareDrawing = false
const store = { get: () => ({ ...state, settings: { ...state.settings, softwareDrawing } }), subscribe: () => () => {} } as never
const restart = vi.fn()
setSettingsRestart(restart)
registerIpc(fakeBrowser({}).self as never, store, {} as never, new Set([1]))

beforeEach(() => {
  restart.mockClear()
  softwareDrawing = false
})

describe('the channel of the restart from the Settings', () => {
  it('restarts while the way of drawing was changed since the launch', () => {
    softwareDrawing = true
    sendFrom(1, Channel.restartForGraphics)
    expect(restart).toHaveBeenCalledTimes(1)
  })

  it('does nothing while nothing waits', () => {
    sendFrom(1, Channel.restartForGraphics)
    expect(restart).not.toHaveBeenCalled()
  })

  it('is ignored from a page that is no surface of ours', () => {
    softwareDrawing = true
    sendFrom(99, Channel.restartForGraphics)
    expect(restart).not.toHaveBeenCalled()
  })

  it('is sent by the bridge of the interface with no argument', async () => {
    vi.stubGlobal('location', { search: '' })
    try {
      await import('../../preload/index')
      ipcHost.sent.length = 0
      ;(ipcHost.exposed.get('lucium') as LuciumApi).restartForGraphics()
      expect(ipcHost.sent).toEqual([{ kind: 'send', channel: Channel.restartForGraphics, args: [] }])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
