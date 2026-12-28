import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { DEFAULT_OLLAMA_CONFIG } from '@shared/ollama'

// docs/refonte/MENUS.md § 3: twelve menus (Page, Historique and Outils are new, Archive is gone), none past 22 entries, and every action of the old File,
// View and Archive menus still reachable, now in the menu MENUS.md names. The menu is the real one, with Electron's `Menu` replaced by a function that
// hands the template back.
vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))

import { APP_MENU_TITLES } from '@shared/app-menu-bar'
import { t } from '@shared/i18n'
import { buildMenu } from './menu'

interface Item {
  label?: string
  type?: string
  visible?: boolean
  role?: string
  submenu?: Item[]
}

const browser = new Proxy({ menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false }) } as Record<string, unknown>, {
  get: (target, prop: string) => (prop in target ? target[prop] : () => false)
})
const actions = new Proxy({ windows: () => [], extensions: () => [], closedWindows: () => [], sessionStart: 0, window: () => ({}), annotatePage: () => {}, shareWindow: () => {} } as Record<string, unknown>, {
  get: (target, prop: string) => (prop in target ? target[prop] : () => {})
})

const bar = (state: SidebarState): Item[] => buildMenu(browser as never, { get: () => state } as never, actions as never) as unknown as Item[]

function stateWith(patch: Partial<SidebarState['settings']> = {}): SidebarState {
  const base = createInitialState({ now: 1, newId: () => 'home' })
  const space = base.spaces[0]!
  return {
    ...base,
    tabs: [{ id: 't1', spaceId: space.id, url: 'https://example.com/', title: 'Example', pinned: false, createdAt: 1, lastActiveAt: 1 }],
    activeTabBySpace: { [space.id]: 't1' },
    settings: { ...base.settings, ...patch }
  }
}

/** Every optional function switched on: the longest each menu can be. */
const EVERYTHING = {
  webAppWindows: true,
  bookmarkManager: true,
  tabReminders: true,
  notes: true,
  passwordManager: true,
  cookieManager: true,
  jsonFormatter: true,
  pageWatch: true,
  translateLocal: true,
  qrCode: true,
  pdfWithSource: true,
  guestProfile: true,
  privateTabs: true,
  nameWindows: true,
  aiSummary: true,
  ollamaConfig: { ...DEFAULT_OLLAMA_CONFIG, enabled: true }
} as unknown as Partial<SidebarState['settings']>

const shown = (items: Item[] | undefined): Item[] => (items ?? []).filter((item) => item.visible !== false)
const entries = (items: Item[] | undefined): string[] => shown(items).filter((item) => item.type !== 'separator').map((item) => item.label ?? '')
const menu = (state: SidebarState, label: string): Item[] => bar(state).find((item) => item.label === label)?.submenu ?? []
const leafLabels = (items: Item[] | undefined): string[] => shown(items).flatMap((item) => (item.submenu ? leafLabels(item.submenu) : item.label ? [item.label] : []))

describe('the menu bar of MENUS.md § 3', () => {
  it('has the twelve menus, in order: Page and Outils are new, Archive is Historique', () => {
    const labels = bar(stateWith()).map((item) => item.label)
    // The titles the interface draws where the system's bar is not used (Linux) open the menu at the same place.
    expect(labels).toEqual(APP_MENU_TITLES.map((title) => t(title)))
    expect(labels).toEqual(['Lucium', 'Fichier', 'Édition', 'Affichage', 'Espaces', 'Onglets', 'Page', 'Historique', 'Outils', 'Extensions', 'Fenêtre', 'Aide'])
    expect(labels).not.toContain('Archive')
  })

  it('keeps every menu within 22 entries, whatever is switched on', () => {
    for (const state of [stateWith(), stateWith(EVERYTHING)]) {
      for (const top of bar(state)) {
        // The roles of the system (Édition, Fenêtre without names) are the system's own list.
        if (top.role) continue
        expect(entries(top.submenu).length, `${top.label}: ${entries(top.submenu).join(' | ')}`).toBeLessThanOrEqual(22)
      }
    }
  })

  it('has a File menu of new tabs and windows, sessions and closing only (19 entries)', () => {
    expect(entries(menu(stateWith(), 'Fichier'))).toEqual([
      'Nouvel onglet…',
      'Nouvelle fenêtre',
      'Nouvelle fenêtre privée',
      'Nouvel onglet privé',
      'Nouvelle mini-fenêtre',
      'Plus de fenêtres',
      'Ouvrir la barre de commandes',
      'Ouvrir un fichier…',
      'Rouvrir le dernier onglet fermé',
      'Rouvrir une fenêtre fermée',
      'Sessions…',
      'Enregistrer la session…',
      'Nouveau profil…',
      'Archiver l’onglet',
      'Fermer la fenêtre'
    ])
    expect(leafLabels(menu(stateWith(EVERYTHING), 'Fichier').filter((item) => item.label === 'Plus de fenêtres'))).toEqual(['Fenêtre vierge', 'Nouvelle fenêtre invité'])
  })

  it('puts what is done with the page on screen in Page', () => {
    const page = leafLabels(menu(stateWith(EVERYTHING), 'Page'))
    for (const label of ['Capturer…', 'Capturer la partie visible', 'Capturer la page entière', 'Capturer en mode portrait', 'Annoter cette page', 'Enregistrer la page sous…', 'Enregistrer la page en Markdown…', 'Enregistrer en PDF avec l’adresse…', 'Imprimer…', 'Surveiller cette page', 'Surveiller une zone de la page…', 'Lire plus tard', 'Ajouter aux signets', 'Ouvrir comme application']) {
      expect(page, label).toContain(label)
    }
    // The submenus MENUS.md names.
    const direct = entries(menu(stateWith(EVERYTHING), 'Page'))
    for (const label of ['Capturer', 'Enregistrer sous', 'Surveiller']) expect(direct, label).toContain(label)
  })

  it('names the history of the person in Historique, back and forward first', () => {
    const history = entries(menu(stateWith(), 'Historique'))
    expect(history.slice(0, 2)).toEqual(['Page précédente', 'Page suivante'])
    expect(history).toEqual(expect.arrayContaining(['Afficher l’historique', 'Afficher l’archive…', 'Afficher les téléchargements', 'Bibliothèque de fichiers', 'Vider l’archive', 'Effacer l’historique de navigation…', 'Exporter l’historique…']))
  })

  it('gathers the notes, the passwords and the data of the site in Outils', () => {
    const tools = leafLabels(menu(stateWith(EVERYTHING), 'Outils'))
    for (const label of ['Notes', 'Nouvelle note', 'Signets', 'Mots de passe', 'Infos et réglages du site', 'Retoucher ce site…', 'Cookies par site', 'Effacer les données du site…', 'Effacer les données du site maintenant', 'Tout effacer…', 'Nouvelle identité…', 'Formateur JSON', 'Gestionnaire de tâches']) {
      expect(tools.some((entry) => entry.startsWith(label)), label).toBe(true)
    }
  })

  it('leaves no action of the old File, View and Archive menus out, and names the window in Fenêtre', () => {
    const all = (state: SidebarState) => bar(state).flatMap((top) => leafLabels(top.submenu))
    const labels = all(stateWith(EVERYTHING))
    for (const label of ['Nommer la fenêtre…', 'Partager une fenêtre annotée', 'Exporter la page en Markdown…', 'Liste de lecture', 'Exporter l’historique…', 'Effacer les cookies et actualiser']) {
      expect(labels.some((entry) => entry.startsWith(label)), label).toBe(true)
    }
    expect(entries(menu(stateWith(EVERYTHING), 'Fenêtre'))).toContain('Nommer la fenêtre…')
    expect(entries(menu(stateWith(EVERYTHING), 'Fichier'))).not.toContain('Nommer la fenêtre…')
    expect(entries(menu(stateWith(EVERYTHING), 'Affichage'))).not.toContain('Infos et réglages du site')
  })
})

describe('« Navigation au curseur » (MENUS.md § Affichage)', () => {
  const caret = (state: SidebarState, label: string) => menu(state, label).find((item) => item.label === 'Navigation au curseur') as (Item & { checked?: boolean; accelerator?: string }) | undefined

  it('left the Edit menu', () => {
    expect(caret(stateWith(), 'Édition')).toBeUndefined()
  })
  it('is in the View menu, right after « Aperçu mobile », a checkbox that follows the setting, with its key', () => {
    const labels = entries(menu(stateWith(), 'Affichage'))
    expect(labels[labels.indexOf('Aperçu mobile') + 1]).toBe('Navigation au curseur')
    expect(caret(stateWith(), 'Affichage')).toMatchObject({ type: 'checkbox', checked: false, accelerator: 'F7' })
    expect(caret(stateWith({ caretBrowsing: true }), 'Affichage')?.checked).toBe(true)
  })
})

describe('the two reload entries of Affichage', () => {
  const clicked = (label: string): unknown[][] => {
    const calls: unknown[][] = []
    const spied = new Proxy({ menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false }), reloadAllTabs: (...args: unknown[]) => (calls.push(args), Promise.resolve()) } as Record<string, unknown>, {
      get: (target, prop: string) => (prop in target ? target[prop] : () => false)
    })
    const items = buildMenu(spied as never, { get: () => stateWith() } as never, actions as never) as unknown as Array<Item & { click?: () => void }>
    const view = items.find((item) => item.label === 'Affichage')!.submenu as Array<Item & { click?: () => void }>
    view.find((item) => item.label === label)!.click!()
    return calls
  }

  // « cet espace » that reloads every space would wake the tabs of all of them: the arguments are what tells the two apart.
  it('reloads the tabs of the space on screen from « de cet espace », and those of every space from the other', () => {
    expect(clicked('Actualiser les onglets de cet espace')).toEqual([[undefined, undefined, true]])
    expect(clicked('Actualiser tous les onglets de tous les espaces')).toEqual([[]])
  })
})
