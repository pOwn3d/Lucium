import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { lockedView } from './lock-state'
import { t } from '@shared/i18n'

// The menu is the real one, with Electron's `Menu` replaced by a function that hands the template back (menu.ts only describes entries).
vi.mock('electron', () => {
  // Anything the menu's imports ask of Electron at load time is an inert function (never a thenable: the module is awaited).
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

// The menu bar of macOS on every runner: these checks read its roles and its shortcuts (the ones the application is published with). Another system has its
// own (shared/platform.ts, NON_MAC_DEFAULTS; platform/menu.test.ts adapts the template), which the tests of the platform layer play on their own.
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))

import { buildMenu } from './menu'

interface Item {
  label?: string
  type?: string
  enabled?: boolean
  visible?: boolean
  accelerator?: string
  registerAccelerator?: boolean
  toolTip?: string
  submenu?: Item[]
}

function leaves(items: Item[], path: string[] = []): Array<Item & { path: string }> {
  return items.flatMap((item) => {
    const here = [...path, item.label ?? '']
    return item.submenu ? leaves(item.submenu, here) : [{ ...item, path: here.join(' › ') }]
  })
}

/** A browser that is never asked anything of consequence: the menu only describes what a click will do. */
const browser = new Proxy({ menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false }) } as Record<string, unknown>, {
  get: (target, prop: string) => (prop in target ? target[prop] : () => false)
})

const actions = new Proxy({ windows: () => [], extensions: () => [], closedWindows: () => [], sessionStart: 0, window: () => ({}) } as Record<string, unknown>, {
  get: (target, prop: string) => (prop in target ? target[prop] : () => {})
})

function menuOf(state: SidebarState): Array<Item & { path: string }> {
  const store = { get: () => state } as unknown as Parameters<typeof buildMenu>[1]
  return leaves(buildMenu(browser as never, store, actions as never) as unknown as Item[])
}

function withTab(): SidebarState {
  const base = createInitialState({ now: 1, newId: () => 'home' })
  const space = base.spaces[0]!
  return {
    ...base,
    tabs: [{ id: 't1', spaceId: space.id, url: 'https://example.com/', title: 'Example', pinned: false, createdAt: 1, lastActiveAt: 1 }],
    activeTabBySpace: { [space.id]: 't1' }
  }
}
const withoutTab = (): SidebarState => createInitialState({ now: 1, newId: () => 'home' })

/** The entries that act on the tab on screen: nothing to act on, nothing to click (they are greyed out, and their shortcuts do nothing). */
const TAB_ENTRIES = [
  'Fichier › Fermer l’onglet',
  'Page › Capturer › Capturer…',
  'Page › Capturer › Capturer la page entière',
  'Page › Capturer › Capturer la partie visible',
  'Page › Capturer › Capturer en mode portrait',
  'Page › Enregistrer sous › Enregistrer la page sous…',
  'Page › Imprimer…',
  'Édition › Copier l’adresse',
  'Édition › Copier l’adresse en Markdown',
  'Édition › Copier l’adresse en citation',
  'Édition › Rechercher…',
  'Édition › Trouver et remplacer',
  'Édition › Plus de recherche › Utiliser la sélection pour rechercher',
  'Édition › Plus de recherche › Aller à la sélection',
  'Affichage › Actualiser la page',
  'Affichage › Actualisation forcée',
  'Affichage › Plus d’actualisation › Vider le cache du site et actualiser',
  'Affichage › Plus d’actualisation › Effacer les cookies et actualiser',
  'Affichage › Plus d’actualisation › Vider tout le cache et actualiser',
  'Affichage › Taille réelle',
  'Affichage › Zoom avant',
  'Affichage › Zoom arrière',
  'Affichage › Développeur › Outils de développement',
  'Affichage › Développeur › Inspecter les éléments',
  'Affichage › Développeur › Console JavaScript',
  'Affichage › Développeur › Inspecteur réseau',
  'Page › Infos et réglages du site',
  'Page › Retoucher ce site…',
  'Onglets › Épingler l’onglet',
  'Onglets › Révéler l’onglet dans la barre latérale',
  'Page › Données du site › Effacer les données du site…',
  'Page › Données du site › Effacer les données du site maintenant'
]

describe('the menu bar greys out what has nothing to act on', () => {
  const entry = (menu: ReturnType<typeof menuOf>, path: string) => menu.find((item) => item.path === path)

  it.each(TAB_ENTRIES)('%s: greyed out without a tab on screen, available with one', (path) => {
    expect(entry(menuOf(withoutTab()), path), `${path} is missing`).toBeDefined()
    expect(entry(menuOf(withoutTab()), path)?.enabled, `${path} without a tab`).toBe(false)
    expect(entry(menuOf(withTab()), path)?.enabled, `${path} with a tab`).not.toBe(false)
  })

  it('keeps what does not depend on a tab available without one', () => {
    const menu = menuOf(withoutTab())
    for (const path of ['Fichier › Nouvel onglet…', 'Fichier › Nouvelle fenêtre', 'Fichier › Ouvrir la barre de commandes', 'Lucium › Réglages…', 'Historique › Afficher l’historique', 'Onglets › Espaces › Nouvel espace…']) {
      expect(entry(menu, path)?.enabled, path).not.toBe(false)
    }
  })

  it('has the same entries greyed out for a locked space on screen as for an empty one: its tab is not in the menu’s reach', () => {
    const state = withTab()
    const locked = menuOf(lockedView({ get: () => state }, () => ({ appLocked: false, lockedSpaces: [state.activeSpaceId] })).get())
    for (const path of TAB_ENTRIES) expect(entry(locked, path)?.enabled, path).toBe(false)
  })

  it('greys out « Nouveau dossier » and « Nouveau dossier en direct » while the space on screen is locked, and says why under the pointer', () => {
    const state = { ...withTab(), settings: { ...withTab().settings, liveFolders: true } }
    const store = { get: () => state } as unknown as Parameters<typeof buildMenu>[1]
    const built = (lockedSpaces: string[]) => leaves(buildMenu(browser as never, store, actions as never, { lockedSpaces }) as unknown as Item[])
    const paths = ['Onglets › Nouveau dossier…', 'Onglets › Nouveau dossier en direct…']
    for (const path of paths) {
      expect(entry(built([]), path), path).toMatchObject({ enabled: true })
      expect(entry(built([]), path)?.toolTip, path).toBeUndefined()
      // Another space locked: the folder lands in the one on screen, which is free.
      expect(entry(built(['elsewhere']), path), path).toMatchObject({ enabled: true })
      expect(entry(built([state.activeSpaceId]), path), path).toMatchObject({ enabled: false, toolTip: t('lock.deverrouillez-l-espace-d-abord') })
    }
  })

  it('keeps the reload commands of View together: « Notifications récentes » is beside the things the window shows, not among them', () => {
    const view = menuOf(withTab()).filter((item) => item.path.startsWith('Affichage › ') && item.path.split(' › ').length === 2).map((item) => item.label)
    const at = (label: string): number => view.indexOf(label)
    expect(at('Notifications récentes')).toBeGreaterThan(-1)
    expect(view.slice(at('Actualiser la page'), at('Actualisation forcée') + 1)).toEqual(['Actualiser la page', 'Actualiser les onglets de cet espace', 'Actualiser tous les onglets de tous les espaces', 'Actualisation forcée'])
    // The rarer reloads and stopping are in « Plus d’actualisation » (MENUS.md § 3).
    const more = menuOf(withTab()).filter((item) => item.path.startsWith('Affichage › Plus d’actualisation › ')).map((item) => item.label)
    expect(more).toEqual(['Vider le cache du site et actualiser', 'Effacer les cookies et actualiser', 'Vider tout le cache et actualiser', 'Arrêter le chargement'])
    expect(at('Notifications récentes')).toBeLessThan(at('Actualiser la page'))
  })

  // Two entries that did not do what they said: « Effacer les données du domaine » of the Extensions menu cleared the site of the page, which
  // Outils already offers under its own name, and « Afficher sur un autre écran… » could only say that Electron has no Cast router.
  it('offers the clearing of a site in Outils only, and nothing in View that would send the page to another screen', () => {
    const menu = menuOf(withTab())
    expect(menu.filter((item) => item.visible !== false && /^Effacer les données/.test(item.label ?? '')).map((item) => item.path)).toEqual(['Page › Données du site › Effacer les données du site…', 'Page › Données du site › Effacer les données du site maintenant'])
    expect(menu.filter((item) => item.path.startsWith('Extensions › ') && /données|domaine/i.test(item.label ?? '')).map((item) => item.path)).toEqual([])
    expect(menu.filter((item) => /autre écran|caster/i.test(item.label ?? '')).map((item) => item.path)).toEqual([])
    // No separator is left doubled, or at an end, where an entry went.
    for (const top of ['Affichage', 'Extensions']) {
      // The direct children of the menu, in order: a separator, or the name of an entry (a submenu is listed by its leaves, which share its name).
      const children = menu.filter((item) => item.path.startsWith(`${top} › `)).map((item) => (item.type === 'separator' && item.path.split(' › ').length === 2 ? '|' : item.path.split(' › ')[1]!))
      const row = children.filter((child, index) => index === 0 || child !== children[index - 1] || child === '|')
      expect(row.length, top).toBeGreaterThan(2)
      expect(row.some((child, index) => child === '|' && (index === 0 || index === row.length - 1 || row[index - 1] === '|')), `${top}: ${row.join(' ')}`).toBe(false)
    }
  })

  // The second key of a command is a copy of its entry that the menu bar does not show (hidden entries answer their key on macOS).
  it('gives the commands that have a second shortcut a hidden copy of their entry, greyed out with it, that holds that key', () => {
    const copies = (state: SidebarState) => menuOf(state).filter((item) => item.visible === false && typeof item.accelerator === 'string' && item.accelerator.startsWith('Ctrl+CmdOrCtrl+'))
    const menu = menuOf(withTab())
    expect(copies(withTab()).map((item) => `${item.path} ${item.accelerator}`)).toEqual([
      `Onglets › Espaces › ${menu.find((item) => item.accelerator === 'Ctrl+1')!.label} Ctrl+CmdOrCtrl+1`,
      'Page › Données du site › Effacer les données du site… Ctrl+CmdOrCtrl+X',
      'Historique › Page précédente Ctrl+CmdOrCtrl+Left',
      'Historique › Page suivante Ctrl+CmdOrCtrl+Right'
    ])
    for (const copy of copies(withTab())) {
      const shown = menu.find((item) => item.path === copy.path && item.visible !== false)!
      expect(shown.accelerator, copy.path).not.toBe(copy.accelerator)
      expect(copy.enabled, copy.path).toBe(shown.enabled)
    }
    // Without a tab the entry that clears the site is greyed out, and so is its copy: the second key does nothing more than the first.
    expect(copies(withoutTab()).find((item) => item.accelerator === 'Ctrl+CmdOrCtrl+X')?.enabled).toBe(false)
    expect(menu.filter((item) => item.accelerator === 'CmdOrCtrl+Alt+K').map((item) => [item.path, item.visible])).toEqual([['Aide › Aide des raccourcis', false]])
  })

  it('leaves the second key to the command the user gave it to, and takes it away with a command that is switched off', () => {
    const bound = (keyBindings: Record<string, string>): SidebarState => ({ ...withTab(), settings: { ...withTab().settings, keyBindings } })
    const holders = (state: SidebarState, accelerator: string) => menuOf(state).filter((item) => item.accelerator === accelerator).map((item) => item.path)
    expect(holders(bound({ history: 'Ctrl+CmdOrCtrl+Left' }), 'Ctrl+CmdOrCtrl+Left')).toEqual(['Historique › Afficher l’historique'])
    expect(holders(bound({ back: '' }), 'Ctrl+CmdOrCtrl+Left')).toEqual([])
    expect(holders(bound({ back: '' }), 'Ctrl+CmdOrCtrl+Right')).toEqual(['Historique › Page suivante'])
  })

  it('gives no two entries the same shortcut (one of them would never run)', () => {
    const seen = new Map<string, string>()
    const clashes: string[] = []
    for (const item of menuOf(withTab())) {
      // A hidden entry is counted too: it answers its key on macOS (the second key of a command, F12 for the tools).
      if (!item.accelerator || item.registerAccelerator === false) continue
      const key = item.accelerator.split('+').map((part) => part.toLowerCase().replace('commandorcontrol', 'cmdorctrl').replace('command', 'cmdorctrl')).sort().join('+')
      const other = seen.get(key)
      if (other) clashes.push(`${item.accelerator}: ${other} / ${item.path}`)
      else seen.set(key, item.path)
    }
    expect(clashes).toEqual([])
  })
})

describe('« Vider le cache du site et actualiser » of View', () => {
  it('asks for the same command as the button of the toolbar', () => {
    const asked: string[] = []
    const spy = new Proxy({ nav: (command: string) => void asked.push(command) } as Record<string, unknown>, { get: (target, prop: string) => target[prop] ?? (browser as Record<string, unknown>)[prop] })
    const state = withTab()
    const entry = leaves(buildMenu(spy as never, { get: () => state } as never, actions as never) as unknown as Item[]).find((item) => item.path.endsWith('› Vider le cache du site et actualiser'))!
    ;(entry as unknown as { click: () => void }).click()
    expect(asked).toEqual(['purge'])
  })
})
