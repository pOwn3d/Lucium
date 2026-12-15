// The kinds of menu the interface may ask for (ipc.ts, MENU_KINDS): the menu of the contrast button went with the button (it is now a row of the site panel and an
// entry of the split pane menu), so a request for the kind `readable` reaches nothing, as any made-up kind does.

import { describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const shown: unknown[] = []
vi.mock('./context-menus', () => ({ showMenu: (target: unknown) => void shown.push(target), moveTabsToSpace: () => undefined }))
const { registerIpc } = await import('./ipc')

const state = createInitialState({ now: 0, newId: () => 'x' })
const store = { get: () => state, subscribe: () => () => {} } as never
registerIpc(fakeBrowser().self as never, store, {} as never, new Set([1]))

describe('the request for a menu', () => {
  it('is answered for a kind that still has a menu', () => {
    shown.length = 0
    sendFrom(1, Channel.showMenu, { kind: 'split', id: 'tab-1' })
    expect(shown).toEqual([{ kind: 'split', id: 'tab-1' }])
  })

  it('is refused for the kind `readable` of the removed contrast button, and for a kind that is not a menu', () => {
    shown.length = 0
    for (const target of [{ kind: 'readable', id: 'tab-1' }, { kind: 'nothing', id: 'tab-1' }]) sendFrom(1, Channel.showMenu, target)
    expect(shown).toEqual([])
  })
})
