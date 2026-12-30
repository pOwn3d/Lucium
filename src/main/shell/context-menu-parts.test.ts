// The right-click menus of the header « Aujourd'hui », the row « Nouvel onglet » and the buttons of the foot (context-menu-parts.ts, MENUS.md § 1.9 to 1.11),
// the four entries that lead to the Settings, the history panel or the captures folder, and the request for them at the door of the main process.
// Design answers of 15 December (SPEC § 23, 15).

import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { Channel, SIDEBAR_PARTS, type MenuTarget } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser } from './browser-fake.test-support'
import { sendFrom } from './ipc-fake.test-support'

const locked = vi.hoisted(() => ({ view: undefined as { appLocked: boolean; lockedSpaces: string[] } | undefined }))
vi.mock('../lock-service', async (original) => ({ ...(await original<object>()), getLockService: () => (locked.view ? { view: () => locked.view } : null) }))
const captures = vi.hoisted(() => ({ opened: 0, answer: '' }))
vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
vi.mock('./file-library-ipc', () => ({ openCapturesFolder: async () => (captures.opened++, captures.answer), registerFileLibraryIpc: () => undefined }))
const shown: unknown[] = []
vi.mock('./context-menus', () => ({ showMenu: (target: unknown) => void shown.push(target), moveTabsToSpace: () => undefined }))
const { partMenuItems } = await import('./context-menu-parts')
const { askAndClearArchive, setClearArchiveStarter } = await import('./clear-archive')
const { setClearEverythingStarter } = await import('./clear-everything')
const { isDangerEntry } = await import('./context-menu-kit')
const { registerIpc } = await import('./ipc')

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
const part = (id: Extract<MenuTarget, { kind: 'part' }>['id']): Extract<MenuTarget, { kind: 'part' }> => ({ kind: 'part', id })

function menu(id: Extract<MenuTarget, { kind: 'part' }>['id'], own: Record<string, unknown> = {}, archived = 0) {
  const opened: unknown[] = []
  const toasts: string[] = []
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const browser = fakeBrowser({ isPrivate: () => false, openOverlay: (request: unknown) => void opened.push(request), showToast: (text: string) => void toasts.push(text), ...own }).self
  if (archived > 0) state.archive = Array.from({ length: archived }, (_, index) => ({ id: `a${index}`, spaceId: state.spaces[0]!.id }) as never)
  const items = partMenuItems(part(id), browser as never, { get: () => state } as never)
  const click = (label: string) => items.find((item) => item.label === label)!.click!({} as never, undefined, {} as never)
  return { items, opened, toasts, click, labels: items.map((item) => (item.type === 'separator' ? '—' : item.label)), state }
}

/** The places of the button « Bibliothèque ». */
const PLACES = ['Archive', 'Historique', 'Liste de lecture', 'Fichiers', '—', 'Ouvrir le dossier des captures']

beforeEach(() => {
  setLanguage('fr')
  captures.opened = 0
  captures.answer = ''
  locked.view = undefined
})

describe('« Changer le délai d’archivage… » (the header « Aujourd’hui »)', () => {
  it('opens Réglages › Profils on the line « Archiver les onglets d’Aujourd’hui inactifs »', () => {
    const { labels, click, opened } = menu('today')
    expect(labels).toContain('Changer le délai d’archivage…')
    click('Changer le délai d’archivage…')
    expect(opened).toEqual([{ panel: 'settings', pane: 'profiles', anchor: 'autoarchive' }])
  })
  it('also keeps the actions of the header: new tab, new folder, tidy, archive all', () => {
    expect(menu('today').labels).toEqual(['Nouvel onglet', 'Nouveau dossier', '—', 'Actualiser les onglets de cet espace', 'Actualiser tous les onglets de tous les espaces', '—', 'Ranger les onglets…', 'Fermer les onglets d’Aujourd’hui', '—', 'Changer le délai d’archivage…'])
  })
  it('reloads this space, or every space, waking the sleeping tabs as the buttons of the header do', () => {
    const reloadAllTabs = vi.fn(async () => undefined)
    const { click } = menu('today', { reloadAllTabs })
    click('Actualiser les onglets de cet espace')
    click('Actualiser tous les onglets de tous les espaces')
    expect(reloadAllTabs.mock.calls).toEqual([[undefined, true, true], [undefined, true]])
  })

  it('says it when a run cannot start', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { click, toasts } = menu('today', { reloadAllTabs: async () => Promise.reject(new Error('boom')) })
    click('Actualiser les onglets de cet espace')
    await vi.waitFor(() => expect(toasts).toHaveLength(1))
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })
})

describe('the reloads of the header « Aujourd’hui » (refonte, T13)', () => {
  const NAMES = ['Actualiser les onglets de cet espace', 'Actualiser tous les onglets de tous les espaces']

  it('offers the two reloads of the sidebar buttons whether the setting draws them or not, and runs the scope each one names', () => {
    const runs: unknown[][] = []
    const own = { reloadAllTabs: async (...args: unknown[]) => void runs.push(args) }
    const off = menu('today', own)
    expect(off.labels.filter((label) => NAMES.includes(label as string))).toEqual(NAMES)
    const state = createInitialState({ now: 1, newId: () => 'id' })
    state.settings.showReloadAllButton = true
    const items = partMenuItems(part('today'), fakeBrowser({ isPrivate: () => false, ...own }).self as never, { get: () => state } as never)
    expect(items.map((item) => item.label).filter((label) => NAMES.includes(label as string))).toEqual(NAMES)
    for (const name of NAMES) items.find((item) => item.label === name)!.click!({} as never, undefined, {} as never)
    expect(runs).toEqual([[undefined, true, true], [undefined, true]])
  })
  it('says so on screen when a reload fails', async () => {
    const state = createInitialState({ now: 1, newId: () => 'id' })
    state.settings.showReloadAllButton = true
    const toasts: string[] = []
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const browser = fakeBrowser({ isPrivate: () => false, reloadAllTabs: () => Promise.reject(new Error('boom')), showToast: (text: string) => void toasts.push(text) }).self
    const items = partMenuItems(part('today'), browser as never, { get: () => state } as never)
    items.find((item) => item.label === NAMES[0])!.click!({} as never, undefined, {} as never)
    await vi.waitFor(() => expect(toasts).toEqual([t('ipc.les-onglets-n-ont-pas-pu-etre-actualises')]))
    expect(logged).toHaveBeenCalledWith('[menu] cannot reload the tabs:', 'boom')
    logged.mockRestore()
  })
})

describe('« Effacer une période… » (the button « Bibliothèque »)', () => {
  it('opens the history panel with the menu of the spans already open, after the places', () => {
    const { labels, click, opened } = menu('library')
    expect(labels).toEqual([...PLACES, '—', 'Effacer une période…', 'Vider l’archive', 'Tout effacer…'])
    click('Effacer une période…')
    expect(opened).toEqual([{ panel: 'history', clearRange: true }])
  })
})

describe('« Vider l’archive » (the button « Bibliothèque »)', () => {
  const entry = (own: Record<string, unknown> = {}, archived = 0) => menu('library', own, archived).items.find((item) => item.label === 'Vider l’archive')!

  it('is greyed out while the archive is empty, and in a private window, as in the menu Page', () => {
    expect(entry().enabled).toBe(false)
    expect(entry({}, 2).enabled).toBe(true)
    expect(entry({ isPrivate: () => true }, 2).enabled).toBe(false)
  })
  it('is greyed out when all it holds belongs to a locked space, as in the menu Page', () => {
    const id = createInitialState({ now: 1, newId: () => 'id' }).spaces[0]!.id
    locked.view = { appLocked: false, lockedSpaces: [id] }
    expect(entry({}, 2).enabled).toBe(false)
  })
  it('starts the confirmation the menu Page installs, and empties nothing by itself', () => {
    const started = vi.fn()
    const dispatched = vi.fn()
    setClearArchiveStarter(started)
    menu('library', { dispatch: dispatched }, 2).click('Vider l’archive')
    expect(started).toHaveBeenCalledTimes(1)
    expect(dispatched).not.toHaveBeenCalled()
    setClearArchiveStarter(null)
  })
  it('says so in the journal when no menu is installed to ask', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    menu('library', {}, 2).click('Vider l’archive')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('empty the archive'))
    warn.mockRestore()
  })
  it('empties only on « Vider », the default and Escape being « Annuler »', () => {
    for (const answer of [1, 0]) {
      const clear = vi.fn()
      const ask = vi.fn(() => answer)
      askAndClearArchive({ count: 2, ask, clear })
      expect(ask).toHaveBeenCalledWith({ type: 'warning', buttons: ['Vider', 'Annuler'], defaultId: 1, cancelId: 1, message: t('app.vider-l-archive'), detail: expect.stringContaining('2') })
      expect(clear).toHaveBeenCalledTimes(answer === 0 ? 1 : 0)
    }
  })
  it('is the one confirmation of the application: the menu bar installs it for the right click', () => {
    const wiring = read('./app-menu-wiring.ts')
    expect(wiring).toContain('setClearArchiveStarter(clearArchive)')
    expect(wiring).toMatch(/^ {8}clearArchive,$/m)
    expect(wiring).not.toContain('app.vider-l-archive')
  })
})

describe('« Tout effacer… » (the button « Bibliothèque »)', () => {
  const entry = (own: Record<string, unknown> = {}) => menu('library', own).items.find((item) => item.label === 'Tout effacer…')!

  it('starts « Tout effacer » through the same flow as the menu Outils', () => {
    const started = vi.fn()
    setClearEverythingStarter(started)
    menu('library').click('Tout effacer…')
    expect(started.mock.calls).toEqual([['everything']])
    setClearEverythingStarter(null)
  })
  it('is greyed out in a private window, which keeps nothing', () => {
    expect(entry().enabled).toBe(true)
    expect(entry({ isPrivate: () => true }).enabled).toBe(false)
  })
})

describe('the destructive entries of the foot (MENUS.md, rule 6)', () => {
  it('are written in danger, and they alone', () => {
    expect(menu('library', {}, 2).items.filter(isDangerEntry).map((item) => item.label)).toEqual(['Vider l’archive', 'Tout effacer…'])
    expect(menu('places', {}, 2).items.filter(isDangerEntry)).toEqual([])
  })
})

describe('« Ouvrir le dossier des captures » (the library button)', () => {
  it('opens the captures folder, the same call as the button at the foot of the library', () => {
    const { click } = menu('library')
    click('Ouvrir le dossier des captures')
    expect(captures.opened).toBe(1)
    expect(read('./file-library-ipc.ts')).toContain('openCapturesFolder\n')
  })
  it('says so when the folder cannot be opened, and does not swallow the failure', async () => {
    captures.answer = 'no such application'
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { click, toasts } = menu('library')
    click('Ouvrir le dossier des captures')
    await vi.waitFor(() => expect(toasts).toEqual(['Le dossier des captures n’a pas pu être ouvert.']))
    expect(error).toHaveBeenCalledWith(expect.stringContaining('no such application'))
    error.mockRestore()
  })
})

describe('« Réglages des téléchargements… » (the downloads button)', () => {
  it('opens Réglages › Téléchargements, after the panel and the library', () => {
    const { labels, click, opened } = menu('downloads')
    expect(labels).toEqual(['Afficher les téléchargements', 'Fichiers', '—', 'Réglages des téléchargements…'])
    click('Réglages des téléchargements…')
    expect(opened).toEqual([{ panel: 'settings', pane: 'files', anchor: 'downloads' }])
  })
})

describe('the other parts', () => {
  it('« Bibliothèque » opens each place that keeps what was seen, under its name and with the shortcut of its command', () => {
    const { labels, items, click, opened } = menu('places')
    expect(labels).toEqual(PLACES)
    for (const label of PLACES.slice(0, 4)) click(label)
    expect(opened).toEqual([{ panel: 'archive' }, { panel: 'history' }, { panel: 'readlater' }, { panel: 'filelibrary' }])
    // Shown only: the menu bar answers the key.
    expect(items.find((item) => item.label === 'Historique')).toMatchObject({ accelerator: expect.any(String), registerAccelerator: false })
  })
  it('the row « Nouvel onglet » and the new space have their entries', () => {
    expect(menu('newtab').labels).toContain('Nouvelle mini-fenêtre')
    expect(menu('newspace').labels).toEqual(['Nouvel espace…', 'Gérer les espaces…'])
  })
  it('are bound to the interface by the right click of each one, and the foot by one handler', () => {
    const sidebar = read('../../renderer/Sidebar.tsx')
    // The Menu key and Shift+F10 open the same menus (onKeyDown), so each part is bound twice: the right click and the key.
    expect(sidebar).toMatch(/className="today-head"\s+onContextMenu=\{\(event\) => showPartMenu\(event, 'today'\)\}\s+onKeyDown=\{\(event\) => opensMenu\(event\) && showPartMenu\(event, 'today'\)\}/)
    expect(sidebar).toContain(`onContextMenu={(event) => showPartMenu(event, 'newtab')}`)
    expect(sidebar).toContain(`onKeyDown={(event) => opensMenu(event) && showPartMenu(event, 'newtab')}`)
    expect(sidebar).toContain(`<div className="footer-tools" data-tip-above="" onContextMenu={(event) => showFootMenu(event)} onKeyDown={(event) => opensMenu(event) && showFootMenu(event)}>`)
    for (const button of ['footer-library', 'footer-downloads', 'footer-new-space']) expect(sidebar).toContain(button)
  })
})

describe('the request for these menus, at the door of the main process (ipc.ts)', () => {
  const store = { get: () => createInitialState({ now: 0, newId: () => 'x' }), subscribe: () => () => {} } as never
  registerIpc(fakeBrowser({ namesLockedTarget: () => false }).self as never, store, {} as never, new Set([1]))

  it('is answered for each part of the sidebar, and refused for a name it does not know', () => {
    shown.length = 0
    for (const id of SIDEBAR_PARTS) sendFrom(1, Channel.showMenu, { kind: 'part', id })
    sendFrom(1, Channel.showMenu, { kind: 'part', id: 'anything' })
    expect(shown).toEqual(SIDEBAR_PARTS.map((id) => ({ kind: 'part', id })))
  })
})

describe('the request that opens the history panel with the spans open', () => {
  it('takes `clearRange: true` or nothing, and nothing else', async () => {
    const { validOverlay } = await import('./ipc')
    const store = { get: () => createInitialState({ now: 0, newId: () => 'x' }) }
    expect(validOverlay({ panel: 'history' }, store)).toBe(true)
    expect(validOverlay({ panel: 'history', clearRange: true }, store)).toBe(true)
    expect(validOverlay({ panel: 'history', clearRange: 'yes' }, store)).toBe(false)
    expect(validOverlay({ panel: 'history', clearRange: false }, store)).toBe(false)
  })
})
