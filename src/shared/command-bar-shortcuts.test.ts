// A line of the command bar says the shortcut of its command as it is set now. The key used to be part of the text: « Capturer une zone » read
// ⌥⌘Z, a key that never was its shortcut (⇧⌘2 is), and every other one stayed after a change in Réglages › Raccourcis.

import { describe, expect, it } from 'vitest'
import { actionKeys, rankCandidates, type CommandAction } from './command-bar'
import { COMMANDS, effectiveAccelerator, formatAccelerator } from './keybindings'
import { en } from './i18n-en'
import { fr } from './i18n-fr'
import { createInitialState, reduce, type Ctx } from './sidebar'
import type { SidebarState } from './model'
import type { PlatformId } from './platform'
import source from './command-bar-shortcuts.ts?raw'

let n = 0
const ctx: Ctx = { now: 1, newId: () => `id${++n}` }
const withTab = (): SidebarState => reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://exemple.org/' }, ctx)
const bound = (state: SidebarState, keyBindings: Record<string, string>): SidebarState => reduce(state, { type: 'settings/update', patch: { keyBindings } }, ctx)
/** What the line of the command draws at its right: its keys, or '' for a line with none. No line says « Action » after its name (SPEC § 19.8). */
const detailOf = (state: SidebarState, query: string, action: CommandAction, platform: PlatformId | null = 'darwin'): string | undefined => {
  const row = rankCandidates(query, state, [], [], [], platform ? { platform } : {}).find((c) => c.kind === 'action' && c.action === action)
  if (row?.kind !== 'action') return undefined
  expect(row.detail, `${action} says nothing after its name`).toBe('')
  return row.keys ?? ''
}

describe('the shortcut a line of the command bar shows', () => {
  // The keys follow the system the bar is drawn for: the Command key and its symbols do not exist away from macOS, where the main modifier is Ctrl.
  it('is drawn with Ctrl and words away from macOS, and with no key at all when the system is not known', () => {
    expect(detailOf(withTab(), 'rechercher dans la page', 'find', 'linux')).toBe('Ctrl+F')
    expect(detailOf(withTab(), 'capturer une zone', 'capture-region', 'win32')).toBe('Ctrl+Maj+2')
    expect(detailOf(withTab(), 'rechercher dans la page', 'find', null)).toBe('')
    for (const platform of ['linux', 'win32'] as const) {
      for (const action of ['find', 'capture', 'capture-region', 'capture-full', 'archive', 'site-info', 'settings'] as const) {
        expect(detailOf(withTab(), action === 'settings' ? 'réglages' : action === 'site-info' ? 'infos et réglages du site' : action === 'archive' ? 'ouvrir l’archive' : action === 'capture' ? 'capturer la partie visible' : action === 'capture-region' ? 'capturer une zone' : action === 'capture-full' ? 'capturer la page entière' : 'rechercher dans la page', action, platform) ?? '', `${action} on ${platform}`).not.toMatch(/[⌘⌥⌃⇧]/)
      }
    }
  })

  it('is the real one of « Capturer une zone », ⇧⌘2', () => {
    expect(effectiveAccelerator('captureRegion', {})).toBe('CmdOrCtrl+Shift+2')
    expect(detailOf(withTab(), 'capturer une zone', 'capture-region')).toBe('⇧⌘2')
  })

  it('is the default one of each command that shows a key', () => {
    const state = withTab()
    expect(detailOf(state, 'rechercher dans la page', 'find')).toBe('⌘F')
    expect(detailOf(state, 'capturer la partie visible', 'capture')).toBe('⌥⌘S')
    expect(detailOf(state, 'capturer la page entière', 'capture-full')).toBe('⌥⇧⌘S')
    expect(detailOf(state, 'ouvrir l’archive', 'archive')).toBe('⌥⌘A')
    expect(detailOf(state, 'infos et réglages du site', 'site-info')).toBe('⇧⌘I')
    expect(detailOf(state, 'réglages', 'settings')).toBe('⌘,')
    expect(detailOf(state, 'effacer les données du site', 'clear-site-data')).toBe('⇧⌘X')
  })

  it('follows a shortcut changed in the Settings', () => {
    const state = bound(withTab(), { find: 'CmdOrCtrl+Alt+K', captureRegion: 'CmdOrCtrl+Shift+7', clearSiteData: 'CmdOrCtrl+Alt+Shift+K' })
    expect(detailOf(state, 'rechercher dans la page', 'find')).toBe('⌥⌘K')
    expect(detailOf(state, 'capturer une zone', 'capture-region')).toBe('⇧⌘7')
    expect(detailOf(state, 'effacer les données du site', 'clear-site-data')).toBe('⌥⇧⌘K')
  })

  it('is left out for a command the user left without a shortcut', () => {
    const state = bound(withTab(), { find: '', settings: '' })
    expect(detailOf(state, 'rechercher dans la page', 'find')).toBe('')
    expect(detailOf(state, 'réglages', 'settings')).toBe('')
    expect(actionKeys('edit-space', state, 'darwin').keys ?? '').toBe('')
  })
})

describe('the texts of the command bar', () => {
  const symbols = /[⌘⌥⌃⇧]/

  it('carry no key of a command that can be changed: the key comes from the shortcuts in force', () => {
    for (const catalogue of [fr, en]) {
      const written = Object.entries(catalogue).filter(([key, text]) => key.startsWith('cmd.action') && symbols.test(String(text)))
      expect(written).toEqual([])
    }
    expect(source.match(/t\('cmd\.action-[a-z0-9-]+'\)/g)?.filter((call) => call !== "t('cmd.action-raccourci')") ?? []).toEqual([])
    expect(source).not.toMatch(/t\('cmd\.action'\)/)
  })

  it('name a shortcut that exists, for every command of the bar that has one', () => {
    // Every id of ACTION_SHORTCUT is a command of the table (a renamed command would leave its line without its key).
    const ids = [...source.slice(source.indexOf('const ACTION_SHORTCUT'), source.indexOf('export function actionShortcut')).matchAll(/: '([A-Za-z0-9]+)'/g)].map((match) => match[1]!)
    expect(ids.length).toBeGreaterThan(30)
    const known = new Set(COMMANDS.map((command) => command.id))
    expect(ids.filter((id) => !known.has(id))).toEqual([])
    expect(formatAccelerator('CmdOrCtrl+Shift+2', 'darwin')).toBe('⇧⌘2')
  })
})

describe('the lines of the space and of Today', () => {
  it('shows the key of « Fermer les onglets d’Aujourd’hui », in the list the bar opens with and when it is typed', () => {
    for (const query of ['', 'tout archiver']) expect(detailOf(withTab(), query, 'clear-today'), query).toBe('⇧⌘K')
    expect(detailOf(bound(withTab(), { clearToday: 'CmdOrCtrl+Alt+K' }), 'tout archiver', 'clear-today')).toBe('⌥⌘K')
  })

  it('finds « Personnaliser l’espace » by the colour and the profile it holds, not in a private window', () => {
    const found = (query: string, privateWindow = false) => rankCandidates(query, withTab(), [], [], [], { private: privateWindow }).some((c) => c.kind === 'action' && c.action === 'edit-space')
    for (const query of ['couleur', 'profil', 'coul']) expect(found(query), query).toBe(true)
    expect(found('couleur', true)).toBe(false)
    expect(found('zzz')).toBe(false)
  })
})
