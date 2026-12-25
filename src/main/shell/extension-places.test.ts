import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SidebarState } from '@shared/model'
import type { Engine } from '../engine/types'

const focused = vi.hoisted(() => ({ id: undefined as number | undefined }))
vi.mock('electron', () => ({ BrowserWindow: { getFocusedWindow: () => (focused.id === undefined ? null : { id: focused.id }) } }))

const { placeButtons, placeCommandTarget, placeMenu, placeTabOf, PlacePopovers, registerPlaceWindows } = await import('./extension-places')

const A = 'a'.repeat(32)
const B = 'b'.repeat(32)
const extensions = [A, B].map((id, i) => ({ id, name: `Ext ${i}`, enabled: true, profileId: 'default' }))
let tab: number | undefined = 7
const engine = { listExtensions: () => extensions, tabNumberOf: () => tab, mayActOnTab: (id: string) => id === A } as unknown as Engine
const stateWith = (extensionPlaces: Record<string, string[]>) => () => ({ settings: { extensionPlaces, unpinnedExtensions: [] } }) as unknown as SidebarState
const window = { pageId: 'little-1', profileId: 'default', place: 'little' as const, url: 'https://x.example/', title: 'X' }

beforeEach(() => {
  focused.id = undefined
  tab = 7
})

describe('the extension buttons of a mini window or a web application', () => {
  it('offers nothing until an extension is ticked for this kind of window', () => {
    expect(placeButtons({ engine, state: stateWith({}) }, window)).toBeUndefined()
    expect(placeButtons({ engine, state: stateWith({ [A]: ['app'] }) }, window)).toBeUndefined()
  })

  it('offers the ticked ones with the number of the tab and the partition of the page', () => {
    expect(placeButtons({ engine, state: stateWith({ [A]: ['little'] }) }, window)).toEqual({ partition: 'persist:profile-default', tab: 7, pinned: [A], offered: [A] })
  })

  it('offers nothing on a page that is no tab for extensions (private, container)', () => {
    tab = undefined
    expect(placeButtons({ engine, state: stateWith({ [A]: ['little'] }) }, window)).toBeUndefined()
  })

  it('says for each offered extension whether it can act on the site', () => {
    expect(placeMenu({ engine, state: stateWith({ [A]: ['little'], [B]: ['little'] }) }, window).map((row) => [row.id, row.active])).toEqual([[A, true], [B, false]])
  })

  it('draws its popover over the window, refuses an extension it does not offer, and takes it down', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const view = { webContents: { id: 9, focus: vi.fn(), send: vi.fn(), close: vi.fn(), isDestroyed: () => false }, setBounds: vi.fn() }
    const win = { isDestroyed: () => false, getContentBounds: () => ({ width: 800, height: 600 }), contentView: { addChildView: vi.fn(), removeChildView: vi.fn() } }
    const trusted = new Set<number>()
    const manage = vi.fn()
    const popovers = new PlacePopovers({ engine, state: stateWith({ [A]: ['little'] }), trusted, createView: () => view as never, manage })
    const run = (command: string) => popovers.handle(command, window, win as never, {} as never)
    expect(run('back')).toBe(false)
    run('extensions-menu')
    expect(win.contentView.addChildView).toHaveBeenCalledWith(view)
    expect(popovers.owns('little-1', 9)).toBe(true)
    expect(trusted.has(9)).toBe(true)
    run(`extension-open:${B}`)
    expect(popovers.owns('little-1', 9)).toBe(true)
    run('extensions-manage')
    expect(manage).toHaveBeenCalledOnce()
    expect(popovers.owns('little-1', 9)).toBe(false)
    expect(trusted.has(9)).toBe(false)
  })

  it('hands a shortcut the page of the window in front, and no page when the extension is not offered there', () => {
    const forget = registerPlaceWindows((id) => (id === 3 ? window : undefined))
    const on = { engine, state: stateWith({ [A]: ['little'] }) }
    expect(placeCommandTarget(on, A)).toBeUndefined()
    focused.id = 3
    expect(placeCommandTarget(on, A)).toEqual({ profileId: 'default', windowId: 3, tab: { id: 7, url: 'https://x.example/', title: 'X' } })
    expect(placeCommandTarget(on, B)).toEqual({ profileId: 'default', windowId: 3, tab: undefined })
    forget()
  })

  it('tells the extension runtime of the window only when it offers an extension, and only to the profile of its page', () => {
    const forget = registerPlaceWindows((id) => (id === 3 ? window : undefined))
    const on = { engine, state: stateWith({ [A]: ['little'] }) }
    expect(placeTabOf(on, 3, 'default')).toBe(7)
    expect(placeTabOf(on, 3, 'work')).toBeUndefined()
    expect(placeTabOf(on, 4)).toBeUndefined()
    expect(placeTabOf({ engine, state: stateWith({}) }, 3)).toBeUndefined()
    forget()
    expect(placeTabOf(on, 3)).toBeUndefined()
  })
})
