// The menu of the button « Plus d'actions » (…) of the toolbar (context-menu-toolbar.ts `moreMenuItems`, kind `toolbar`): in a narrow window it holds the two
// buttons that left the bar, « Retoucher ce site » and « Partager »; with them or without, the capture and the QR code of the page. The request only says whether the
// bar is folded: the page it acts on is the tab on screen, read here from the state of the main process.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { Channel } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import type { SidebarState, TabItem } from '@shared/model'
import { fakeBrowser } from './browser-fake.test-support'
import { sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const asked = { shareMenu: true, shared: [] as unknown[] }
vi.mock('./share-menu', () => ({ hasShareMenu: () => asked.shareMenu, popupShareMenu: (item: unknown) => void asked.shared.push(item) }))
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
function menu(target: { kind: 'toolbar'; id: 'more'; folded?: boolean }, state: SidebarState, own: Record<string, unknown> = {}) {
  const opened: unknown[] = []
  const browser = fakeBrowser({ isPrivate: () => false, openOverlay: (request: unknown) => void opened.push(request), ...own }).self
  const store = { get: () => state } as never
  const items = moreMenuItems(target, browser as never, store, {} as never)
  return { items, opened, labels: items.map((item) => (item.type === 'separator' ? '—' : item.label)) }
}

beforeEach(() => {
  setLanguage('fr')
  asked.shareMenu = true
  asked.shared = []
})

describe('the menu « Plus d’actions » of the toolbar', () => {
  it('holds « Retoucher ce site… » and « Partager… » only in a narrow window, where they left the bar', () => {
    const state = stateWith([tab()], { qrCode: true })
    expect(menu({ kind: 'toolbar', id: 'more', folded: true }, state).labels).toEqual(['Retoucher ce site…', 'Partager…', '—', 'Capturer…', 'Code QR de cette page'])
    expect(menu({ kind: 'toolbar', id: 'more' }, state).labels).toEqual(['Capturer…', 'Code QR de cette page'])
    expect(menu({ kind: 'toolbar', id: 'more', folded: false }, state).labels).toEqual(['Capturer…', 'Code QR de cette page'])
  })

  it('leaves « Partager… » out where the system has no share menu, and the QR code out while its function is off', () => {
    asked.shareMenu = false
    expect(menu({ kind: 'toolbar', id: 'more', folded: true }, stateWith([tab()])).labels).toEqual(['Retoucher ce site…', '—', 'Capturer…'])
  })

  it('tweaks the site of the tab on screen, and shares its address', () => {
    const { items, opened } = menu({ kind: 'toolbar', id: 'more', folded: true }, stateWith([tab()]))
    items[0]!.click!({} as never, undefined, {} as never)
    expect(opened).toEqual([{ panel: 'boost', host: 'exemple.fr' }])
    items[1]!.click!({} as never, undefined, {} as never)
    expect(asked.shared).toEqual([{ urls: ['https://exemple.fr/page'] }])
  })

  it('greys « Retoucher ce site… » for a private tab and in a private window, and « Partager… » for a page that is not on the web', () => {
    expect(menu({ kind: 'toolbar', id: 'more', folded: true }, stateWith([tab({ private: true })])).items[0]!.enabled).toBe(false)
    expect(menu({ kind: 'toolbar', id: 'more', folded: true }, stateWith([tab()]), { isPrivate: () => true }).items[0]!.enabled).toBe(false)
    const local = menu({ kind: 'toolbar', id: 'more', folded: true }, stateWith([tab({ url: 'about:blank' })]))
    expect(local.items[1]!.enabled).toBe(false)
    expect(local.items[0]!.enabled).toBe(false)
  })

  it('has no entry for an id it does not know, whatever the interface asks', () => {
    expect(menu({ kind: 'toolbar', id: 'other' as 'more', folded: true }, stateWith([tab()])).items).toEqual([])
  })
})

describe('the request for that menu, at the door of the main process (ipc.ts)', () => {
  const store = { get: () => createInitialState({ now: 0, newId: () => 'x' }), subscribe: () => () => {} } as never
  registerIpc(fakeBrowser({ namesLockedTarget: () => false }).self as never, store, {} as never, new Set([1]))

  it('is answered for the kind `toolbar`, and refused without an id', () => {
    shown.length = 0
    sendFrom(1, Channel.showMenu, { kind: 'toolbar', id: 'more', folded: true })
    sendFrom(1, Channel.showMenu, { kind: 'toolbar' })
    expect(shown).toEqual([{ kind: 'toolbar', id: 'more', folded: true }])
  })
})
