// The button « Contraste de la page » at the door of the main process (ipc.ts): the interface may ask for its menu by the kind `readable` and a tab id, like the other
// menus of the shell, and for no kind that is not a menu. What the menu holds: readable-menu.test.ts.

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
let locked: string[] = []
registerIpc(fakeBrowser({ namesLockedTarget: (target: { id: string }) => locked.includes(target.id) }).self as never, store, {} as never, new Set([1]))

describe('the request for the menu of the button « Contraste de la page »', () => {
  it('is answered for a tab id, as the menus of the sidebar and of the split view are', () => {
    shown.length = 0
    sendFrom(1, Channel.showMenu, { kind: 'readable', id: 'tab-1' })
    expect(shown).toEqual([{ kind: 'readable', id: 'tab-1' }])
  })

  it('is refused without a tab id, and for a kind that is not a menu', () => {
    shown.length = 0
    for (const target of [{ kind: 'readable' }, { kind: 'readable', id: 7 }, { kind: 'nothing', id: 'tab-1' }, { id: 'tab-1' }, null]) sendFrom(1, Channel.showMenu, target)
    expect(shown).toEqual([])
  })

  it('is not answered for a tab a lock hides', () => {
    shown.length = 0
    locked = ['tab-1']
    sendFrom(1, Channel.showMenu, { kind: 'readable', id: 'tab-1' })
    locked = []
    expect(shown).toEqual([])
  })
})
