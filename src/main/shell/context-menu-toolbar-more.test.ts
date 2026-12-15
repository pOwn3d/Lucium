// The menu of the button « Plus d'actions » (…) of the toolbar (context-menu-toolbar.ts `moreMenuItems`, kind `toolbar`): the QR code of the page, never the capture (it stays a shortcut, a menu entry of File and a command of the bar)
// (« Retoucher ce site », « Partager » and the other page actions are tiles of the site panel). The page it acts on is the tab on screen, read here from the state of the main process.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { Channel } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import type { SidebarState, TabItem } from '@shared/model'
import { fakeBrowser } from './browser-fake.test-support'
import { sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const shown: unknown[] = []
vi.mock('./context-menus', () => ({ showMenu: (target: unknown) => void shown.push(target), moveTabsToSpace: () => undefined }))
const { moreMenuItems } = await import('./context-menu-toolbar')
const { registerIpc } = await import('./ipc')

const tab = (patch: Partial<TabItem> = {}): TabItem => ({ id: 'a', spaceId: 's', url: 'https://exemple.fr/page', title: 'Exemple', pinned: false, createdAt: 1, lastActiveAt: 2, ...patch })

function stateWith(tabs: TabItem[], settings: Partial<SidebarState['settings']> = {}): SidebarState {
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const spaceId = base.activeSpaceId
  const placed = tabs.map((t) => ({ ...t, spaceId }))
  return { ...base, tabs: placed, activeTabBySpace: { ...base.activeTabBySpace, [spaceId]: placed[0]?.id ?? '' }, settings: { ...base.settings, ...settings } }
}

/** The entries as the menu draws them: the label, whether it is greyed, and what a click asks of the browser. */
function menu(target: { kind: 'toolbar'; id: 'more' }, state: SidebarState, own: Record<string, unknown> = {}) {
  const opened: unknown[] = []
  const browser = fakeBrowser({ isPrivate: () => false, openOverlay: (request: unknown) => void opened.push(request), ...own }).self
  const store = { get: () => state } as never
  const items = moreMenuItems(target, browser as never, store)
  return { items, opened, labels: items.map((item) => (item.type === 'separator' ? '—' : item.label)) }
}

beforeEach(() => {
  setLanguage('fr')
})

describe('the menu « Plus d’actions » of the toolbar', () => {
  it('holds the QR code of the page, and never the capture nor the actions that moved into the site panel', () => {
    const state = stateWith([tab()], { qrCode: true })
    expect(menu({ kind: 'toolbar', id: 'more' }, state).labels).toEqual(['Code QR de cette page'])
    // The request no longer carries a « folded » flag: a forged one changes nothing.
    expect(menu({ kind: 'toolbar', id: 'more', folded: true } as never, state).labels).toEqual(['Code QR de cette page'])
  })

  it('leaves the QR code out while its function is off, and so has nothing to show', () => {
    expect(menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()])).labels).toEqual([])
  })

  it('has no entry for an id it does not know, whatever the interface asks', () => {
    expect(menu({ kind: 'toolbar', id: 'other' as 'more' }, stateWith([tab()])).items).toEqual([])
  })
})

describe('the request for that menu, at the door of the main process (ipc.ts)', () => {
  const store = { get: () => createInitialState({ now: 0, newId: () => 'x' }), subscribe: () => () => {} } as never
  registerIpc(fakeBrowser({ namesLockedTarget: () => false }).self as never, store, {} as never, new Set([1]))

  it('is answered for the kind `toolbar`, and refused without an id', () => {
    shown.length = 0
    sendFrom(1, Channel.showMenu, { kind: 'toolbar', id: 'more' })
    sendFrom(1, Channel.showMenu, { kind: 'toolbar' })
    expect(shown).toEqual([{ kind: 'toolbar', id: 'more' }])
  })
})
