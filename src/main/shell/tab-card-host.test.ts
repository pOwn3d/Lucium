import type { MenuItemConstructorOptions } from 'electron'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TabCardHost, type TabCardDeps } from './tab-card-host'
import type { TabCardCommandEntry } from './tab-card-actions'

const BASE = 1
const VIEW = 2
const FLOAT = 3
const request = { tabId: 't1', top: 100, edge: 270, side: 'right' as const }

function setup(entries: TabCardCommandEntry[] = [{ id: 'pin', label: 'Pin', run: vi.fn() }, { id: 'close', label: 'Close', run: vi.fn() }]) {
  let commands: TabCardCommandEntry[] | null = entries
  const menus: Array<{ items: MenuItemConstructorOptions[]; closed: () => void }> = []
  const deps = {
    zoom: () => 1,
    contentSize: () => ({ width: 1200, height: 800 }),
    floating: () => ({ id: FLOAT, x: 5, y: 0 }),
    baseId: () => BASE,
    viewId: () => VIEW,
    commands: vi.fn((_id: string, _folder?: boolean) => commands),
    openTab: vi.fn(),
    changed: vi.fn(),
    hotEdge: vi.fn(),
    focusCard: vi.fn(),
    focusSidebar: vi.fn(),
    menu: vi.fn((items: MenuItemConstructorOptions[], _at: unknown, closed: () => void) => void menus.push({ items, closed })),
    share: vi.fn(),
    chooseActions: vi.fn(),
    chooseLabel: () => 'Choose'
  } satisfies TabCardDeps
  const host = new TabCardHost(deps)
  return { host, deps, menus, gone: () => (commands = null), run: (command: string, tabId = 't1', sender = VIEW) => host.run({ tabId, command, anchor: { x: 8, y: 200, width: 30, height: 30 } }, sender) }
}
const warn = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined)
afterEach(() => vi.restoreAllMocks())

describe('who may speak of the card', () => {
  it('takes a request from the sidebar of the window or its floating copy, and from no one else', () => {
    const said = warn()
    const { host } = setup()
    host.set(request, VIEW)
    expect(host.isOpen()).toBe(false)
    expect(said).toHaveBeenCalledTimes(1)
    host.set(request, BASE)
    expect(host.isOpen()).toBe(true)
    host.set({ ...request, tabId: 't2' }, FLOAT)
    expect(host.snapshot().tabCard?.tabId).toBe('t2')
  })

  it('takes the size, the pointer, the clicks and Escape from the view of the card alone', () => {
    warn()
    const card = setup()
    card.host.set(request, BASE)
    const before = card.host.bounds()
    card.host.setSize({ width: 280, height: 300 }, BASE)
    card.host.pointer(true, BASE)
    card.run('close', 't1', BASE)
    card.host.escape(BASE)
    expect([card.host.bounds(), card.host.snapshot().tabCard?.held, card.host.isOpen()]).toEqual([before, false, true])
    card.host.setSize({ width: 280, height: 300 }, VIEW)
    expect(card.host.bounds()?.height).not.toBe(before?.height)
  })

  it('runs no command for another tab than the one on the card', () => {
    const said = warn()
    const run = vi.fn()
    const card = setup([{ id: 'close', label: 'Close', run }])
    card.host.set(request, BASE)
    card.run('close', 't2')
    expect(run).not.toHaveBeenCalled()
    expect(said).toHaveBeenCalled()
  })
})

describe('the card of a closed folder', () => {
  const folder = { ...request, tabId: 'f1', folder: true as const }

  it('has no button, tells the sidebar it is a folder, and goes when the folder is not closed any more', () => {
    const card = setup([])
    card.host.set(folder, BASE)
    expect(card.deps.commands).toHaveBeenCalledWith('f1', true)
    expect(card.host.snapshot().tabCard).toMatchObject({ tabId: 'f1', folder: true, entries: [] })
    card.gone()
    expect(card.host.refresh()).toBe(true)
    expect(card.host.isOpen()).toBe(false)
  })

  it('shows the tab the view names and closes, and takes nothing else from the card of a folder', () => {
    const said = warn()
    const card = setup([])
    card.host.set(folder, BASE)
    card.host.run({ tabId: 'f1', command: 'close' }, VIEW)
    card.host.run({ tabId: 'f1', command: 'pin' }, VIEW)
    expect(card.deps.openTab).not.toHaveBeenCalled()
    expect(card.host.isOpen()).toBe(true)
    expect(said).toHaveBeenCalledTimes(2)
    card.host.run({ tabId: 'f1', command: 'open', target: 't7' }, BASE)
    expect(card.deps.openTab).not.toHaveBeenCalled()
    card.host.run({ tabId: 'f1', command: 'open', target: 't7' }, VIEW)
    expect(card.deps.openTab).toHaveBeenCalledWith('f1', 't7')
    expect(card.host.isOpen()).toBe(false)
  })

  it('refuses « open » on the card of a tab', () => {
    const said = warn()
    const card = setup()
    card.host.set(request, BASE)
    card.host.run({ tabId: 't1', command: 'open', target: 't2' }, VIEW)
    expect(card.deps.openTab).not.toHaveBeenCalled()
    expect(said).toHaveBeenCalled()
  })
})

describe('the life of the card', () => {
  it('runs a command once the card is gone, and tells the sidebar it went', () => {
    const run = vi.fn()
    const card = setup([{ id: 'pin', label: 'Pin', run }])
    card.host.set(request, BASE)
    run.mockImplementation(() => expect(card.host.isOpen()).toBe(false))
    card.run('pin')
    expect(run).toHaveBeenCalledOnce()
    expect(card.host.snapshot()).toEqual({ tabCardDismissed: { count: 1 } })
  })

  it('stays when the sidebar lets it go while the pointer is on it, and goes when the pointer leaves', () => {
    const { host } = setup()
    host.set(request, BASE)
    host.pointer(true, VIEW)
    host.set(null, BASE)
    expect(host.isOpen()).toBe(true)
    host.pointer(false, VIEW)
    expect(host.isOpen()).toBe(false)
  })

  it('goes at once when the sidebar lets go of a card nothing holds', () => {
    const { host } = setup()
    host.set(request, BASE)
    host.set(null, FLOAT)
    expect(host.isOpen()).toBe(true)
    host.set(null, BASE)
    expect(host.isOpen()).toBe(false)
  })

  it('gives the keyboard to the card for its own sidebar, and gives it back to the row on Escape', () => {
    const { host, deps } = setup()
    host.set(request, BASE)
    host.focus(FLOAT)
    expect(deps.focusCard).not.toHaveBeenCalled()
    host.focus(BASE)
    expect(deps.focusCard).toHaveBeenCalledOnce()
    expect(host.snapshot().tabCard).toMatchObject({ keyboard: true, held: true })
    host.escape(VIEW)
    expect(deps.focusSidebar).toHaveBeenCalledWith(false)
    expect(host.snapshot()).toEqual({ tabCardDismissed: { count: 1, tabId: 't1' } })
  })

  it('keeps the floating sidebar while the pointer is on its card', () => {
    const { host, deps } = setup()
    host.set(request, FLOAT)
    host.pointer(true, VIEW)
    host.pointer(false, VIEW)
    expect(deps.hotEdge.mock.calls).toEqual([[true], [false]])
  })

  it('goes with its tab', () => {
    const card = setup()
    card.host.set(request, BASE)
    card.gone()
    expect(card.host.refresh()).toBe(true)
    expect(card.host.isOpen()).toBe(false)
  })
})

describe('the keyboard leaving the card', () => {
  const taken = () => {
    const card = setup()
    card.host.set(request, BASE)
    card.host.focus(BASE)
    return card
  }

  it('closes a card the sidebar had let go of, when the focus leaves its view (a click in the page or the sidebar)', () => {
    const { host } = taken()
    host.set(null, BASE)
    expect(host.isOpen()).toBe(true)
    host.blur(VIEW)
    expect(host.isOpen()).toBe(false)
  })

  it('no longer holds the card once the focus is gone, so that the sidebar lets it go', () => {
    const { host } = taken()
    host.blur(VIEW)
    expect(host.snapshot().tabCard).toMatchObject({ keyboard: false, held: false })
    host.set(null, BASE)
    expect(host.isOpen()).toBe(false)
  })

  it('stays under the pointer, and keeps the keyboard while its own menu has the focus', () => {
    const under = taken()
    under.host.pointer(true, VIEW)
    under.host.set(null, BASE)
    under.host.blur(VIEW)
    expect(under.host.isOpen()).toBe(true)

    const menu = setup([{ id: 'move', label: 'Move…', submenu: [{ label: 'Work' }] }])
    menu.host.set(request, BASE)
    menu.host.focus(BASE)
    menu.run('move')
    menu.host.blur(VIEW)
    menu.menus[0]!.closed()
    expect(menu.host.snapshot().tabCard).toMatchObject({ keyboard: true, held: true })
  })

  it('believes the view of the card alone', () => {
    warn()
    const { host } = taken()
    host.set(null, BASE)
    host.blur(BASE)
    expect(host.isOpen()).toBe(true)
  })
})

describe('the menus of the card', () => {
  const many: TabCardCommandEntry[] = [...(['pin', 'sleep', 'copy', 'duplicate', 'reload', 'mute'] as const).map((id) => ({ id, label: id, run: vi.fn() })), { id: 'close', label: 'close', run: vi.fn() }]

  it('puts in the fifth place what has no button, then « Choisir les actions… », and holds the card meanwhile', () => {
    const card = setup(many)
    card.host.set(request, BASE)
    card.run('more')
    expect(card.menus[0]!.items.map((item) => item.label ?? item.type)).toEqual(['reload', 'mute', 'separator', 'Choose'])
    card.host.set(null, BASE)
    expect(card.host.snapshot().tabCard).toMatchObject({ menu: true, held: true })
    card.menus[0]!.closed()
    expect(card.host.isOpen()).toBe(false)
  })

  it('draws each entry of the fifth place with its icon', () => {
    const card = setup(many.map((entry) => ({ ...entry, glyph: entry.id === 'mute' ? ('muted' as const) : ('reload' as const) })))
    card.host.set(request, BASE)
    card.run('more')
    expect((card.menus[0]!.items as Array<{ type?: string; glyph?: string }>).map((item) => item.type ?? item.glyph)).toEqual(['reload', 'muted', 'separator', 'settings'])
  })

  it('closes the card for an entry chosen in the menu, and opens the setting from the last one', () => {
    const card = setup(many)
    card.host.set(request, BASE)
    card.run('more')
    ;(card.menus[0]!.items.at(-1)!.click as () => void)()
    expect(card.host.isOpen()).toBe(false)
    expect(card.deps.chooseActions).toHaveBeenCalledOnce()
  })

  it('opens the submenu of a command under its button, and runs the chosen entry after closing the card', () => {
    const click = vi.fn()
    const card = setup([{ id: 'move', label: 'Move…', submenu: [{ label: 'Work', click }] }])
    card.host.set(request, BASE)
    card.run('move')
    ;(card.menus[0]!.items[0]!.click as () => void)()
    expect([click.mock.calls.length, card.host.isOpen()]).toEqual([1, false])
  })

  it('hands the share menu its item', () => {
    const item = { urls: ['https://a.example/'] }
    const card = setup([{ id: 'share', label: 'Share…', share: item }])
    card.host.set(request, BASE)
    card.run('share')
    expect(card.deps.share).toHaveBeenCalledWith(item, expect.objectContaining({ x: expect.any(Number) }))
  })
})
