import { describe, expect, it, vi } from 'vitest'
import { appMenuTemplate, popupApplicationMenu } from './app-menu-popup'

describe('the menu of the application as a popup', () => {
  it('opens the installed menu on the window, at the point given', () => {
    const popup = vi.fn()
    const win = { id: 7 }
    expect(popupApplicationMenu({ popup }, win, { x: 12, y: 42 })).toBe(true)
    expect(popup).toHaveBeenCalledExactlyOnceWith({ window: win, x: 12, y: 42 })
  })

  it('has the system say when its popup closes, where the menu is not drawn', () => {
    const popup = vi.fn()
    const closed = vi.fn()
    popupApplicationMenu({ popup }, 'w', { x: 1, y: 2 }, { closed })
    expect(popup).toHaveBeenCalledExactlyOnceWith({ window: 'w', x: 1, y: 2, callback: closed })
  })

  it('opens nothing, and says so, when no menu is installed', () => {
    expect(popupApplicationMenu(null, {}, { x: 0, y: 0 })).toBe(false)
  })
})

describe('one menu of the bar, and the menu drawn by Lucium', () => {
  const at = { x: 3, y: 30 }

  it('opens the menu at the place asked for, and nothing at a place that has none', () => {
    const file = vi.fn()
    const all = vi.fn()
    const menu = { popup: all, items: [{ submenu: null }, { submenu: { popup: file, items: [] } }] }
    expect(popupApplicationMenu(menu, 'w', at, { index: 1 })).toBe(true)
    expect(file).toHaveBeenCalledExactlyOnceWith({ window: 'w', x: 3, y: 30 })
    expect(popupApplicationMenu(menu, 'w', at, { index: 0 })).toBe(false)
    expect(popupApplicationMenu(menu, 'w', at, { index: 7 })).toBe(false)
    expect(all).not.toHaveBeenCalled()
  })

  it('draws it by Lucium when it can, and only then', () => {
    const popup = vi.fn()
    const menu = { popup, items: [{ label: 'Fichier' }] }
    expect(popupApplicationMenu(menu, 'w', at, { draw: () => true })).toBe(true)
    expect(popup).not.toHaveBeenCalled()
    expect(popupApplicationMenu(menu, 'w', at, { draw: () => false })).toBe(true)
    expect(popup).toHaveBeenCalledOnce()
  })

  // The roles of the system act on the window and on who has the keyboard: without them « Copier » chosen in the drawn menu would do nothing.
  it('chooses an entry as the system would, with the window and who has the keyboard, and keeps the keys of the roles', () => {
    const click = vi.fn()
    const [edit] = appMenuTemplate([{ label: 'Édition', submenu: { items: [{ label: 'Copier', role: 'copy', enabled: false, getDefaultRoleAccelerator: () => 'CommandOrControl+C', click }] } }], 'window', 'contents')
    const [copy] = edit!.submenu as Array<{ accelerator?: string; enabled?: boolean; click: () => void }>
    expect(copy).toMatchObject({ accelerator: 'CommandOrControl+C', enabled: false })
    copy!.click()
    expect(click).toHaveBeenCalledExactlyOnceWith({}, 'window', 'contents')
  })
})
