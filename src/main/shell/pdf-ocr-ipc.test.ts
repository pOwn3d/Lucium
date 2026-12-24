// The two channels of the scanned PDFs at the door of the main process (ipc.ts) and in the bridge of the interface.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel, type LuciumApi } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { invokeFrom, ipcHost, sendFrom } from './ipc-fake.test-support'

const door = vi.hoisted(() => ({ run: vi.fn(), text: vi.fn(() => ({ pages: ['a'], unclear: [], language: '' })) }))
vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
vi.mock('./pdf-ocr-actions', () => ({ runPdfOcrAction: door.run, pdfOcrText: door.text, createPdfOcr: () => null }))
const { registerIpc } = await import('./ipc')

const state = createInitialState({ now: 0, newId: () => 'x' })
const browser = fakeBrowser()
registerIpc(browser.self as never, { get: () => state, subscribe: () => () => {} } as never, {} as never, new Set([1]))

beforeEach(() => vi.clearAllMocks())

describe('the channels of a scanned PDF', () => {
  it('take an action and give the text to a surface of ours only', async () => {
    sendFrom(1, Channel.pdfOcrAction, 't', 'copy-page', 2)
    expect(door.run).toHaveBeenCalledWith(browser.self, 't', 'copy-page', 2)
    await expect(Promise.resolve(invokeFrom(1, Channel.pdfOcrText, 't'))).resolves.toEqual({ pages: ['a'], unclear: [], language: '' })
    vi.clearAllMocks()
    sendFrom(99, Channel.pdfOcrAction, 't', 'copy-all')
    // A stranger is answered nothing at all (ipc-scope.ts).
    await expect(Promise.resolve(invokeFrom(99, Channel.pdfOcrText, 't'))).resolves.toBeUndefined()
    expect(door.run).not.toHaveBeenCalled()
    expect(door.text).not.toHaveBeenCalled()
  })

  it('are the ones the bridge uses', async () => {
    vi.stubGlobal('location', { search: '' })
    try {
      await import('../../preload/index')
      const api = ipcHost.exposed.get('lucium') as LuciumApi
      ipcHost.sent.length = 0
      api.pdfOcrAction('t', 'start', 'fr')
      await api.pdfOcrText('t')
      expect(ipcHost.sent).toEqual([
        { kind: 'send', channel: Channel.pdfOcrAction, args: ['t', 'start', 'fr'] },
        { kind: 'invoke', channel: Channel.pdfOcrText, args: ['t'] }
      ])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
