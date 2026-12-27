// The menu of a page handed to the shell to draw (SPEC § 4.5, § 18.8): the same entries as the system's menu, Lucium's first and the extensions' after them,
// the editing entries done by the page's own commands, and the system's menu still shown when the shell draws none. A real ElectronPage over stand-ins
// (electron-page.test-support.ts). An extension's entry carries the 16 px icon the extension gave it; that the view draws it at 16 px: renderer/DrawnMenuSurface.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePage, menus } from './electron-page.test-support'
import { extensionIcon } from './electron-page'
import { editShortcut, type DrawnEntry } from '@shared/page-menu'
import { platformOf } from '@shared/platform'
import { t } from '@shared/i18n'
import type { DrawnPageMenu } from './types'

const { extensionClick, EXTENSION_PNG, emoji, popup } = vi.hoisted(() => ({
  extensionClick: vi.fn(),
  EXTENSION_PNG: 'data:image/png;base64,iVBORw0KGgo=',
  // `supported` is what macOS says of its emoji panel; `show` is the panel itself; `popup` is the system's menu opened on a place.
  emoji: { supported: false, show: vi.fn() },
  popup: vi.fn()
}))
vi.mock('electron', async () => {
  const support = await import('./electron-page.test-support')
  return support.electronStub({
    app: { isEmojiPanelSupported: () => emoji.supported, showEmojiPanel: emoji.show },
    Menu: { buildFromTemplate: (items: never) => (support.menus.push(items), { popup }) }
  })
})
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
    expect(menu.within).toEqual({ left: 200, top: 50, right: 1100, bottom: 750 })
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
    expect(extensionIcon({ icon: '/Users/someone/icone.png' })).toEqual({})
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

// The block of the system, last in the menu, on macOS only (SPEC § 18.8): what macOS adds to a menu of its own (AutoFill, Services, Writing Tools) cannot be
// drawn, so « Menu du système… » opens the system's menu at the place of the click, and the emoji panel and the dictionary are macOS's own.
describe('the block of the system in the drawn menu', () => {
  const realPlatform = process.platform
  const onPlatform = (platform: NodeJS.Platform): void => {
    Object.defineProperty(process, 'platform', { value: platform })
  }
  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: realPlatform })
    emoji.supported = false
    emoji.show.mockClear()
    popup.mockClear()
  })
  const click = { linkURL: '', srcURL: '', mediaType: 'none', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20 }
  const SYSTEM = t('menu.menu-du-systeme')
  const EMOJI = t('menu.emoji-et-symboles')

  it('ends the menu of a field with a separator, the emoji panel and « Menu du système… » on macOS', async () => {
    onPlatform('darwin')
    emoji.supported = true
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { ...click, isEditable: true, selectionText: '', frame: wc.mainFrame })
    expect(labels(drawMenu.mock.calls[0]![0].entries).slice(-3)).toEqual(['──', EMOJI, SYSTEM])
  })

  it('ends the menu of a selection with a separator and « Menu du système… », with no emoji panel, on macOS', async () => {
    onPlatform('darwin')
    emoji.supported = true
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { ...click, isEditable: false, selectionText: 'some text', frame: wc.mainFrame })
    const shown = labels(drawMenu.mock.calls[0]![0].entries)
    expect(shown.slice(-2)).toEqual(['──', SYSTEM])
    expect(shown).not.toContain(EMOJI)
  })

  it('has no « Menu du système… » on a page with neither a field nor a selection', async () => {
    onPlatform('darwin')
    emoji.supported = true
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { ...click, isEditable: false, selectionText: '  ', frame: wc.mainFrame })
    const shown = labels(drawMenu.mock.calls[0]![0].entries)
    expect(shown).not.toContain(SYSTEM)
    expect(shown).not.toContain(EMOJI)
  })

  it('has no emoji panel when macOS says it has none', async () => {
    onPlatform('darwin')
    emoji.supported = false
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { ...click, isEditable: true, selectionText: '', frame: wc.mainFrame })
    const shown = labels(drawMenu.mock.calls[0]![0].entries)
    expect(shown).not.toContain(EMOJI)
    expect(shown).toContain(SYSTEM)
  })

  it('opens the system’s menu on the frame of the click when « Menu du système… » is chosen, the editing entries of a field in it', async () => {
    onPlatform('darwin')
    const { wc, drawMenu } = await drawnPage()
    const before = menus.length
    wc.emit('context-menu', {}, { ...click, isEditable: true, selectionText: '', frame: wc.mainFrame })
    // The drawn menu is no native menu: nothing is built until the entry is chosen.
    expect(menus.length).toBe(before)
    const menu = drawMenu.mock.calls[0]![0]
    menu.choose(idOf(menu.entries, SYSTEM))
    expect(menus.length).toBe(before + 1)
    expect(menus.at(-1)!.map((item) => item.role)).toEqual(['cut', 'copy', 'paste', 'selectAll'])
    expect(popup).toHaveBeenCalledOnce()
    // `toBe`: the frame of a page lists itself, a deep comparison would never end.
    expect((popup.mock.calls[0]![0] as { frame: unknown }).frame).toBe(wc.mainFrame)
  })

  it('puts only « Copier » in the system’s menu of a selection', async () => {
    onPlatform('darwin')
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { ...click, isEditable: false, selectionText: 'some text', frame: wc.mainFrame })
    const menu = drawMenu.mock.calls[0]![0]
    menu.choose(idOf(menu.entries, SYSTEM))
    expect(menus.at(-1)!.map((item) => item.role)).toEqual(['copy'])
  })

  it('opens the emoji panel of macOS when « Émoji et symboles » is chosen', async () => {
    onPlatform('darwin')
    emoji.supported = true
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { ...click, isEditable: true, selectionText: '', frame: wc.mainFrame })
    const menu = drawMenu.mock.calls[0]![0]
    menu.choose(idOf(menu.entries, EMOJI))
    expect(emoji.show).toHaveBeenCalledOnce()
  })

  it('looks the selection up in the dictionary of macOS, at the head of the copy group', async () => {
    onPlatform('darwin')
    const { wc, drawMenu } = await drawnPage()
    const showDefinitionForSelection = vi.fn()
    Object.assign(wc, { showDefinitionForSelection })
    wc.emit('context-menu', {}, { ...click, isEditable: false, selectionText: 'bonjour', frame: wc.mainFrame })
    const menu = drawMenu.mock.calls[0]![0]
    const label = t('menu.chercher-dans-le-dictionnaire', { preview: 'bonjour' })
    expect(labels(menu.entries)[0]).toBe(label)
    menu.choose(idOf(menu.entries, label))
    expect(showDefinitionForSelection).toHaveBeenCalledOnce()
  })

  it.each(['win32', 'linux'] as const)('has no block of the system, no emoji panel and no dictionary on %s', async (platform) => {
    onPlatform(platform)
    emoji.supported = true
    const { wc, drawMenu } = await drawnPage()
    wc.emit('context-menu', {}, { ...click, isEditable: true, selectionText: '', frame: wc.mainFrame })
    wc.emit('context-menu', {}, { ...click, isEditable: false, selectionText: 'bonjour', frame: wc.mainFrame })
    for (const [menu] of drawMenu.mock.calls) {
      const shown = labels(menu.entries)
      expect(shown).not.toContain(SYSTEM)
      expect(shown).not.toContain(EMOJI)
      expect(shown).not.toContain(t('menu.chercher-dans-le-dictionnaire', { preview: 'bonjour' }))
    }
  })
})
