// The tiles « Partager » and « Annoter la page » of the site panel at the door of the main process (ipc.ts): the interface of a window asks, with no argument, and
// the main process reads the page itself (the tab on screen), as the entries of « Plus d'actions » do. Nobody else may ask. The tiles of the panel: renderer/site-panel.test.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel, type LuciumApi } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { ipcHost, sendFrom } from './ipc-fake.test-support'

const done = vi.hoisted(() => ({ annotated: [] as string[], shared: [] as unknown[][] }))
vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
vi.mock('./page-annotate', () => ({ notifyAnnotateRequest: (source: string) => done.annotated.push(source) }))
vi.mock('./page-commands', async (importOriginal) => ({ ...(await importOriginal<object>()), sharePage: (...args: unknown[]) => done.shared.push(args) }))
const { registerIpc } = await import('./ipc')

const state = createInitialState({ now: 0, newId: () => 'x' })
const store = { get: () => state, subscribe: () => () => {} } as never
const win = {} as never
const browser = fakeBrowser({ annotationSource: () => 'source-of-this-window' })
registerIpc(browser.self as never, store, win, new Set([1]))

beforeEach(() => {
  done.annotated.length = 0
  done.shared.length = 0
})

describe('the tile « Annoter la page »', () => {
  it('starts or ends the annotation of the window that asked', () => {
    sendFrom(1, Channel.annotatePage)
    expect(done.annotated).toEqual(['source-of-this-window'])
  })

  it('is ignored from a page that is no surface of ours', () => {
    sendFrom(99, Channel.annotatePage)
    expect(done.annotated).toEqual([])
  })
})

describe('the tile « Partager »', () => {
  it('opens the share menu of the page on screen, for the window that asked, with its browser and the store of the main process', () => {
    sendFrom(1, Channel.shareSite)
    expect(done.shared).toEqual([[browser.self, store, win]])
  })

  it('is ignored from a page that is no surface of ours', () => {
    sendFrom(99, Channel.shareSite)
    expect(done.shared).toEqual([])
  })
})

describe('the wiring of the two tiles in the bridge of the interface', () => {
  it('sends each on its own channel, with no argument', async () => {
    vi.stubGlobal('location', { search: '' })
    try {
      await import('../../preload/index')
      const api = ipcHost.exposed.get('lucium') as LuciumApi
      ipcHost.sent.length = 0
      api.annotatePage()
      api.shareSite()
      expect(ipcHost.sent).toEqual([
        { kind: 'send', channel: Channel.annotatePage, args: [] },
        { kind: 'send', channel: Channel.shareSite, args: [] }
      ])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
