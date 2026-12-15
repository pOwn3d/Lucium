// The menu of a page handed to the shell to draw (SPEC § 4.5, § 18.8): the same entries as the system's menu, Lucium's first and the extensions' after them,
// the editing entries done by the page's own commands, and the system's menu still shown when the shell draws none. A real ElectronPage over stand-ins
// (electron-page.test-support.ts). An extension's entry carries the 16 px icon the extension gave it; that the view draws it at 16 px: renderer/DrawnMenuSurface.test.ts.

import { describe, expect, it, vi } from 'vitest'
import { makePage, menus } from './electron-page.test-support'
import { extensionIcon } from './electron-page'
import { editShortcut, type DrawnEntry } from '@shared/page-menu'
import { platformOf } from '@shared/platform'
import { t } from '@shared/i18n'
import type { DrawnPageMenu } from './types'

const { extensionClick, EXTENSION_PNG } = vi.hoisted(() => ({ extensionClick: vi.fn(), EXTENSION_PNG: 'data:image/png;base64,iVBORw0KGgo=' }))
vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ app: { isEmojiPanelSupported: () => false, showEmojiPanel: vi.fn() } }))
vi.mock('electron-chrome-extensions', () => ({
  ElectronChromeExtensions: {
    fromSession: () => ({ api: { contextMenus: { menus: new Map([['abcdefghijklmnopabcdefghijklmnop', {}]]) } }, getContextMenuItems: () => [{ label: 'From an extension', click: extensionClick, icon: { isEmpty: () => false, toDataURL: () => EXTENSION_PNG } }] })
  }
}))
vi.mock('electron-chrome-web-store', () => ({}))

const labels = (entries: readonly DrawnEntry[]): Array<string | undefined> => entries.map((entry) => (entry.type === 'separator' ? '──' : entry.label))
const idOf = (entries: readonly DrawnEntry[], label: string): string => entries.find((entry) => entry.label === label)!.id

async function drawnPage(answer = true) {
  const drawMenu = vi.fn((_menu: DrawnPageMenu) => answer)
  const made = await makePage({ events: { drawMenu } })
  const editing = { cut: vi.fn(), copy: vi.fn(), paste: vi.fn(), selectAll: vi.fn(), focus: vi.fn() }
  Object.assign(made.wc, editing)
  return { ...made, drawMenu, editing }
}

describe('the menu of a page drawn by Lucium', () => {
  it('is handed to the shell instead of the system’s menu, at the place of the pointer in the window', async () => {
    const { wc, drawMenu } = await drawnPage()
    const before = menus.length
    wc.emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', isEditable: false, selectionText: '', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20, frame: wc.mainFrame })
    expect(menus.length).toBe(before)
    const menu = drawMenu.mock.calls[0]![0]
    // The page's view is at (200, 50) in the window.
    expect(menu.at).toEqual({ x: 210, y: 70 })
    expect(menu.label).toBe(t('menu.menu-de-la-page'))
  })

  it('has Lucium’s entries first and the extensions’ after them, past a separator', async () => {
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', isEditable: false, selectionText: '', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20, frame: wc.mainFrame })
    // Off macOS there is no block of the system: the extensions' entry is the last one.
    if (process.platform === 'darwin') return
    expect(labels(drawMenu.mock.calls[0]![0].entries).slice(-3)).toEqual([t('engine.inspecter-l-element'), '──', 'From an extension'])
  })

  it('does the editing entries of a field by the page’s own commands, with the keyboard given back to the page first', async () => {
    const { wc, drawMenu, editing } = await drawnPage()
    wc.emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', isEditable: true, selectionText: '', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20, frame: wc.mainFrame })
    const menu = drawMenu.mock.calls[0]![0]
    for (const [label, command] of [[t('menu.couper'), editing.cut], [t('menu.copier'), editing.copy], [t('menu.coller'), editing.paste], [t('menu.tout-selectionner'), editing.selectAll]] as const) {
      editing.focus.mockClear()
      menu.choose(idOf(menu.entries, label))
      expect(command, label).toHaveBeenCalledOnce()
      expect(editing.focus, label).toHaveBeenCalled()
    }
    // Their keys are written at the right, the way the system writes them (MENUS.md, rule 5).
    expect(menu.entries.find((entry) => entry.label === t('menu.copier'))?.shortcut).toBe(editShortcut('copy', platformOf(process.platform)))
    expect(menu.entries.find((entry) => entry.label === t('engine.inspecter-l-element'))?.shortcut).toBeUndefined()
  })

  it('does an entry of an extension by its own click', async () => {
    const { wc, drawMenu } = await drawnPage()
    extensionClick.mockClear()
    wc.emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', isEditable: false, selectionText: '', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20, frame: wc.mainFrame })
    const menu = drawMenu.mock.calls[0]![0]
    menu.choose(idOf(menu.entries, 'From an extension'))
    expect(extensionClick).toHaveBeenCalledOnce()
  })

  it('shows the 16 px icon the extension gave its entry, and none on Lucium’s entries', async () => {
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', isEditable: false, selectionText: '', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20, frame: wc.mainFrame })
    const entries = drawMenu.mock.calls[0]![0].entries
    expect(entries.filter((entry) => entry.iconUrl !== undefined).map((entry) => [entry.label, entry.iconUrl])).toEqual([['From an extension', EXTENSION_PNG]])
  })

  it('takes the icon of an extension’s entry from its picture only: none for no picture, an empty one, or a path in place of a picture', () => {
    const picture = (empty: boolean) => ({ isEmpty: () => empty, toDataURL: () => EXTENSION_PNG }) as never
    expect(extensionIcon({ icon: picture(false) })).toEqual({ iconUrl: EXTENSION_PNG })
    expect(extensionIcon({})).toEqual({})
    expect(extensionIcon({ icon: picture(true) })).toEqual({})
    expect(extensionIcon({ icon: '/Users/quelqu-un/icone.png' })).toEqual({})
  })

  it('offers the spelling suggestions of a misspelled word, done by the page', async () => {
    const { wc, drawMenu } = await drawnPage()
    const replaceMisspelling = vi.fn()
    Object.assign(wc, { replaceMisspelling })
    wc.emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', isEditable: true, selectionText: '', misspelledWord: 'bonjuor', dictionarySuggestions: ['bonjour'], x: 10, y: 20, frame: wc.mainFrame })
    const menu = drawMenu.mock.calls[0]![0]
    menu.choose(idOf(menu.entries, 'bonjour'))
    expect(replaceMisspelling).toHaveBeenCalledWith('bonjour')
  })

  it('offers three corrections at most (MENUS.md § 2.5)', async () => {
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', isEditable: true, selectionText: '', misspelledWord: 'bnjr', dictionarySuggestions: ['un', 'deux', 'trois', 'quatre', 'cinq'], x: 10, y: 20, frame: wc.mainFrame })
    const shown = labels(drawMenu.mock.calls[0]![0].entries)
    expect(shown.slice(0, 4)).toEqual(['un', 'deux', 'trois', '──'])
    expect(shown).not.toContain('quatre')
  })

  it('hides Précédent and Suivant when there is no page to go to, and offers each when there is (MENUS.md § 2.1)', async () => {
    const { wc, drawMenu } = await drawnPage()
    const page = { linkURL: '', srcURL: '', mediaType: 'none', isEditable: false, selectionText: '', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20, frame: wc.mainFrame }
    wc.emit('context-menu', {}, page)
    expect(labels(drawMenu.mock.calls[0]![0].entries)).not.toContain(t('toolbar.precedent'))
    expect(labels(drawMenu.mock.calls[0]![0].entries)).not.toContain(t('toolbar.suivant'))
    Object.assign(wc.navigationHistory, { canGoBack: () => true, canGoForward: () => true })
    wc.emit('context-menu', {}, page)
    const menu = drawMenu.mock.calls[1]![0]
    expect(labels(menu.entries).slice(0, 2)).toEqual([t('toolbar.precedent'), t('toolbar.suivant')])
    menu.choose(idOf(menu.entries, t('toolbar.precedent')))
    expect(wc.navigationHistory.goBack).toHaveBeenCalledOnce()
  })

  it('gives the keyboard back to the page when it goes without a choice', async () => {
    const { wc, drawMenu, editing } = await drawnPage()
    wc.emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', isEditable: false, selectionText: '', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20, frame: wc.mainFrame })
    drawMenu.mock.calls[0]![0].dismissed()
    expect(editing.focus).toHaveBeenCalled()
  })

  it('is the system’s menu, with the same entries, when the shell draws none', async () => {
    const { wc, drawMenu } = await drawnPage(false)
    const before = menus.length
    wc.emit('context-menu', {}, { linkURL: '', srcURL: '', mediaType: 'none', isEditable: false, selectionText: '', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20, frame: wc.mainFrame })
    expect(drawMenu).toHaveBeenCalledOnce()
    expect(menus.length).toBe(before + 1)
    expect(menus.at(-1)!.map((item) => item.label)).toContain('From an extension')
  })
})
