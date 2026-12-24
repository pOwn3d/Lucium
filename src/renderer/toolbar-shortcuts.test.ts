// The tooltips of the toolbar say the shortcut of their command as Réglages › Raccourcis sets it: a shortcut changed there changes its tooltip, and a
// command left without a shortcut shows its text alone. They used to carry the default keys written out, which stayed after a change. The bar is
// drawn for real, in the window and in the strip of a split view; the tooltips are recorded as the buttons ask for them.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeState, Settings, TabItem } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { defaultTheme } from '@shared/theme'
import { toolbarKeys } from '@shared/keybindings'
import { sameToolbar, type ToolbarInputs } from '@shared/row-equality'
import { createInitialState } from '@shared/sidebar'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, tips: [] as Array<[string, string[] | undefined]> }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))
vi.mock('./Sidebar', () => ({ FLOATING: false, Sidebar: () => null }))
vi.mock('./tooltip', () => ({
  hideTooltip: () => undefined,
  tipProps: (text: string, keys?: string[]) => {
    holder.tips.push([text, keys])
    return {}
  }
}))

import { App } from './App'
import { Toolbar } from './Toolbar'
import { PaneBar } from './PaneBar'
import toolbarSource from './Toolbar.tsx?raw'

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }) })
  setLanguage('fr')
  holder.tips = []
})
afterEach(() => vi.unstubAllGlobals())

const tab = (id: string, spaceId = 's'): TabItem => ({ id, spaceId, url: `https://${id}.example/`, title: id, pinned: false, createdAt: 1, lastActiveAt: 2 })
const space = { id: 's', name: 'Travail', emoji: '💼', theme: defaultTheme(), profileId: 'default' } as never
const runtime: RuntimeState = { tabs: {}, canGoBack: false, canGoForward: false }

/** The tooltips of the window with one tab on screen (its sidebar hidden, so that the bar draws the button that shows it), by their text. */
function tipsOfWindow(settings: Partial<Settings> = {}, platform = 'darwin', loading = false): Map<string, string[] | undefined> {
  return new Map(windowOf(settings, platform, loading).tips)
}

/** The window drawn for one tab on screen: its markup and the tooltips recorded, for a system and a page that loads or not. */
function windowOf(settings: Partial<Settings> = {}, platform = 'darwin', loading = false): { markup: string; tips: Array<[string, string[] | undefined]> } {
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const spaceId = base.activeSpaceId
  const state = { ...base, tabs: [tab('a', spaceId)], activeTabBySpace: { ...base.activeTabBySpace, [spaceId]: 'a' }, settings: { ...base.settings, sidebarVisible: false, ...settings } }
  holder.snapshot = { state, runtime: { tabs: loading ? { a: { loading: true } } : {} }, extensions: [], downloads: [], windows: [], platform, annotateEnabled: true }
  holder.tips = []
  const markup = renderToStaticMarkup(createElement(App))
  return { markup, tips: holder.tips }
}

describe('the tooltips of the toolbar', () => {
  it('say the default shortcut of each command', () => {
    const tips = tipsOfWindow()
    expect(tips.get('Afficher la barre latérale')).toEqual(['⌘', 'S'])
    expect(tips.get('Précédent')).toEqual(['⌘', '['])
    expect(tips.get('Suivant')).toEqual(['⌘', ']'])
    expect(tips.get('Actualiser')).toEqual(['⌘', 'R'])
    expect(tips.get('Copier l’adresse')).toEqual(['⇧', '⌘', 'C'])
    expect(tips.get('Infos et protection du site')).toEqual(['⇧', '⌘', 'I'])
  })

  it('follow a shortcut changed in the Settings, and show none for a command left without one', () => {
    const tips = tipsOfWindow({ keyBindings: { back: 'CmdOrCtrl+Alt+Left', reload: 'F5', copyUrl: '', toggleSidebar: 'CmdOrCtrl+Shift+L', siteInfo: 'CmdOrCtrl+Alt+Y', addSplit: 'Ctrl+Alt+V' } })
    expect(tips.get('Précédent')).toEqual(['⌥', '⌘', '←'])
    expect(tips.get('Actualiser')).toEqual(['F5'])
    expect(tips.get('Copier l’adresse')).toBeUndefined()
    expect(tips.has('Copier l’adresse')).toBe(true)
    expect(tips.get('Afficher la barre latérale')).toEqual(['⇧', '⌘', 'L'])
    expect(tips.get('Infos et protection du site')).toEqual(['⌥', '⌘', 'Y'])
    // A command that was not touched keeps its own.
    expect(tips.get('Suivant')).toEqual(['⌘', ']'])
  })

  it('keep the fixed shortcut of « Annoter » (which is not one of the Settings) for the menus, though the bar has no button for it', () => {
    expect(toolbarKeys({ annotate: 'CmdOrCtrl+K' }, 'darwin').annotate).toEqual(['⌥', '⌘', 'M'])
  })

  it('follow the shortcuts in the bar of a pane of a split view and on the mark of the zoom', () => {
    const keys = toolbarKeys({ closeSplitPane: 'Ctrl+Alt+W', zoomReset: 'CmdOrCtrl+Alt+0' }, 'darwin')
    renderToStaticMarkup(createElement(PaneBar, { tab: tab('a'), runtime, focused: true, style: {}, keys, onSelect: () => undefined, onClose: () => undefined, onExpand: () => undefined }))
    renderToStaticMarkup(createElement(Toolbar, { space, current: tab('a'), runtime, sidebarVisible: true, fullUrl: false, draggable: false, zoomMark: '125 %', keys }))
    const tips = new Map(holder.tips)
    expect(tips.get('Fermer ce volet')).toEqual(['⌃', '⌥', 'W'])
    expect([...tips].find(([text]) => text.includes('125 %'))?.[1]).toEqual(['⌥', '⌘', '0'])
  })

  it('carry no key written out: every one comes from the shortcuts in force', () => {
    expect(toolbarSource.match(/tipProps\([^)]*\[\s*'[^']*'/g) ?? []).toEqual([])
    expect(toolbarSource.match(/['"][⌘⌥⌃⇧]['"]/g) ?? []).toEqual([])
  })
})

describe('the tooltips of the toolbar away from macOS', () => {
  // The keys are words there (« Ctrl », « Maj »): a capsule holds four characters, so they are drawn like the symbols of macOS.
  it('draw the shortcut as capsules, with no text added after the name', () => {
    for (const platform of ['linux', 'win32']) {
      const tips = tipsOfWindow({}, platform)
      expect(tips.get('Actualiser'), platform).toEqual(['Ctrl', 'R'])
      expect([...tips.keys()].filter((text) => /\(.*\)$/.test(text)), platform).toEqual([])
    }
  })

  it('follow a shortcut changed in the Settings, say the text alone for a command left without one, and the words after the text for a key too long', () => {
    const tips = tipsOfWindow({ keyBindings: { reload: 'CmdOrCtrl+Alt+R', copyUrl: '', addSplit: 'CmdOrCtrl+Return' } }, 'linux')
    expect(tips.get('Actualiser')).toEqual(['Ctrl', 'Alt', 'R'])
    expect(tips.get('Copier l’adresse')).toBeUndefined()
    expect(tips.has('Copier l’adresse')).toBe(true)
  })

  it('change nothing on macOS: the capsules, and the text alone', () => {
    const tips = tipsOfWindow({ keyBindings: { reload: 'CmdOrCtrl+R' } }, 'darwin')
    expect(tips.get('Actualiser')).toEqual(['⌘', 'R'])
    expect([...tips.keys()].filter((text) => /\(.*\)$/.test(text))).toEqual([])
  })
})

describe('the buttons of the bar (design handoff § 6.1)', () => {
  const label = (markup: string, text: string): boolean => markup.includes(`aria-label="${text}"`)

  it('turn « Actualiser » into « Arrêter » while the page loads, and back', () => {
    expect(label(windowOf({}, 'darwin', false).markup, 'Actualiser')).toBe(true)
    expect(label(windowOf({}, 'darwin', false).markup, 'Arrêter le chargement')).toBe(false)
    const loading = windowOf({}, 'darwin', true)
    expect(label(loading.markup, 'Arrêter le chargement')).toBe(true)
    expect(label(loading.markup, 'Actualiser')).toBe(false)
    // « Arrêter » has no shortcut to say.
    expect(new Map(loading.tips).get('Arrêter le chargement')).toBeUndefined()
  })

  it('keep the page actions out of the bar (they are tiles of the site panel) and draw « Extensions », « Plus d’actions » and the shield', () => {
    for (const platform of ['darwin', 'linux']) {
      const markup = windowOf({ notes: true, notesListButton: true, translateLocal: true }, platform).markup
      for (const text of ['Retoucher ce site', 'Partager', 'Annoter la page', 'Toutes les notes', 'Traduction de la page', 'Ajouter une vue scindée']) expect(label(markup, text), `${platform}: ${text}`).toBe(false)
      for (const text of ['Extensions', 'Infos et protection du site']) expect(label(markup, text), `${platform}: ${text}`).toBe(true)
    }
  })

  it('draws no button that a narrow window folds into « Plus d’actions »: nothing is folded any more', () => {
    const markup = windowOf({}, 'darwin').markup
    expect(markup).not.toContain('tb-fold')
    expect(windowOf({ qrCode: true }, 'darwin').markup).toMatch(/class="tb-button tb-more"/)
  })

  it('always draws « Plus d’actions » (its menu holds the page actions, SPEC § 19.9), and draws no « Capture » nobody added (board « fenetre-principale »: it is in that menu)', () => {
    expect(label(windowOf({}, 'darwin').markup, 'Plus d’actions')).toBe(true)
    expect(label(windowOf({ qrCode: true }, 'darwin').markup, 'Plus d’actions')).toBe(true)
    expect(windowOf({ qrCode: true }, 'darwin').markup).not.toMatch(/aria-label="Capturer la page/)
  })
})

describe('the bar and a change of shortcut', () => {
  it('is drawn again when the keys of a tooltip change, and not when they are the same', () => {
    const inputs: ToolbarInputs = { space: { profileId: 'default' }, current: undefined, runtime, sidebarVisible: true, fullUrl: false, draggable: false }
    expect(sameToolbar({ ...inputs, keys: toolbarKeys({}, 'darwin') }, { ...inputs, keys: toolbarKeys({}, 'darwin') })).toBe(true)
    expect(sameToolbar({ ...inputs, keys: toolbarKeys({}, 'darwin') }, { ...inputs, keys: toolbarKeys({ back: 'CmdOrCtrl+Alt+Left' }, 'darwin') })).toBe(false)
  })
})
