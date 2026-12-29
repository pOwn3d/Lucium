// The context menus of the sidebar, in blocks (the same entries, set in blocks). The menus are the real ones (`menuItems`), with Electron
// replaced by a record of what was asked of it. What is measured: every entry the menus had is still there (the lists below were read from the menus before
// they were set in blocks), the space has one entry to customize it, the blocks come in a fixed order with the destructive one last, every entry
// has an icon (red for the ones that erase or close), and a shortcut is shown only where it would do what the entry does.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { t } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { MENU_ICON_PNG, MENU_ICON_RED_PNG } from './menu-icons-data'

const { boxes, boxAnswer, annotated } = vi.hoisted(() => ({ boxes: [] as unknown[], boxAnswer: { value: 1 }, annotated: [] as string[] }))
// « Annoter cette page » of the menu of a pane asks the window for the annotation: what it asks is kept here.
vi.mock('./page-annotate', async (original) => ({ ...(await original<typeof import('./page-annotate')>()), notifyAnnotateRequest: (source: string) => void annotated.push(source) }))

interface FakeIcon {
  png: string
  template: boolean
}
vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const nativeImage = {
    createFromBuffer: (bytes: Buffer): FakeIcon & { isEmpty(): boolean; setTemplateImage(value: boolean): void } => {
      const icon = { png: bytes.toString('base64'), template: false, isEmpty: () => false, setTemplateImage: (value: boolean) => void (icon.template = value) }
      return icon
    }
  }
  // The boxes asked for are recorded, and answered with what `boxAnswer` holds (1: Annuler).
  const dialog = { showMessageBoxSync: (_win: unknown, options: unknown) => (boxes.push(options), boxAnswer.value) }
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template }, nativeImage, dialog }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

import { menuItems, moveTabsToSpace, type MenuContext } from './context-menus'
import { drawnTemplate } from './drawn-context-menu'
import { PAGE_MENU_LIMIT, type DrawnEntry } from '@shared/page-menu'
// The menus and the share menu of macOS on every runner.
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))
import { frenchSpaces } from '@shared/french-typography'
import { setLockService } from '../lock-service'

type Item = Electron.MenuItemConstructorOptions & { icon?: FakeIcon }

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (s: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((acc, a) => reduce(acc, a, ctx), s)

function fakeBrowser(priv = false, windows: Array<{ id: string; label: string; title?: string }> = [], own: Record<string, unknown> = {}) {
  const dispatched: Action[] = []
  const overlays: unknown[] = []
  const sent: Array<[string, string]> = []
  const base: Record<string, unknown> = {
    isPrivate: () => priv,
    // The real browser answers no window from a private one (Browser.windowMoveChoices).
    windowMoveChoices: () => (priv ? [] : windows),
    sendTabToWindow: (tabId: string, windowId: string) => void sent.push([tabId, windowId]),
    dispatch: (action: Action) => void dispatched.push(action),
    openOverlay: (request: unknown) => void overlays.push(request),
    snapshot: () => ({ runtime: { tabs: {} }, extensions: [], downloads: [] }),
    livePageIds: () => [],
    sleepStateOf: () => 'awake',
    isShown: () => false,
    isScrollSynced: () => false,
    menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, sound: 'silent' }),
    isSystemDark: () => false,
    annotationSource: () => 'window:1',
    navigationHistory: () => [],
    ...own
  }
  const browser = new Proxy(base, { get: (t, p: string) => (p in t ? t[p] : () => undefined) }) as never
  return { browser, dispatched, overlays, sent }
}

/**
 * Two spaces and every setting that adds an entry on. Four tabs, in the order a, b, c, d and the child of a: d is pinned and has left its address,
 * b and c are in a split view, a is on screen. One favourite, a folder and a live folder.
 */
function fixture() {
  let s = createInitialState(ctx)
  s = run(s, { type: 'settings/update', patch: { tabTree: true, webPanels: true, bookmarkManager: true, webAppWindows: true, tabContainers: true, liveFolders: true, boostSharing: true, siteDataClearOnCloseEnabled: true } })
  s = run(s, { type: 'container/create', name: 'Travail' })
  s = run(s, { type: 'space/create', name: 'Autre', emoji: '🎨', hue: 40 })
  s = run(s, { type: 'space/select', id: s.spaces[0]!.id })
  for (const host of ['a', 'b', 'c', 'd']) s = run(s, { type: 'tab/open', url: `https://${host}.example.org/`, background: true })
  const [a, b, c, d] = s.tabs.map((t) => t.id) as [string, string, string, string]
  s = run(s, { type: 'tab/pin', id: d }, { type: 'split/create', tabId: b, withTabId: c }, { type: 'favorite/add', url: 'https://fav.example.org/', title: 'Fav' }, { type: 'folder/create', name: 'Dossier' })
  s = run(s, { type: 'livefolder/create', source: { kind: 'feed', url: 'https://feed.example.org/rss' }, name: 'Live' })
  s = run(s, { type: 'tab/open', url: 'https://child.example.org/', background: true, parentId: a }, { type: 'tab/update', id: d, patch: { url: 'https://d.example.org/elsewhere' } }, { type: 'tab/select', id: a })
  const child = s.tabs.find((t) => t.url === 'https://child.example.org/')!.id
  return { state: s, a, b, c, d, child, space: s.spaces[0]!.id, other: s.spaces[1]!.id, favorite: s.favorites[0]!.id, folder: s.folders.find((f) => !f.live)!.id, live: s.folders.find((f) => f.live)!.id }
}

const WITH_HEADERS: MenuContext = { clipboardText: '', headers: true }
const WITHOUT_HEADERS: MenuContext = { clipboardText: '', headers: false }

const row = { drawn: false, scripts: [] as string[] }
/** Lets the answer of the sidebar come back. */
const answered = (): Promise<void> => new Promise((done) => setTimeout(done, 0))

function menu(target: Parameters<typeof menuItems>[0], state: SidebarState, context: MenuContext = WITH_HEADERS, priv = false, windows: Array<{ id: string; label: string; title?: string }> = [], own: Record<string, unknown> = {}) {
  const { browser, dispatched, overlays, sent } = fakeBrowser(priv, windows, own)
  // « Renommer » asks the sidebar for its row (planche A13): `row.drawn` says whether it answers that it renamed there.
  const win = { webContents: { focus: () => undefined, executeJavaScript: async (script: string) => (row.scripts.push(script), row.drawn) } }
  const items = menuItems(target, browser, { get: () => state } as never, win as never, context) as Item[]
  return { items, dispatched, overlays, sent }
}

/** Every label of a menu, the entries of its submenus after their own, two spaces further in at each level: the form of the lists below. */
const flat = (items: Item[], depth = 0): string[] =>
  items.filter((i) => i.type !== 'separator' && i.type !== 'header' && (depth === 0 || i.label)).flatMap((i) => [`${'  '.repeat(depth)}${i.label ?? '?'}`, ...(Array.isArray(i.submenu) ? flat(i.submenu as Item[], depth + 1) : [])])
/** The labels of the first level only (what the menu shows before anything is opened). */
const top = (items: Item[]): string[] => items.filter((i) => i.type !== 'separator' && i.type !== 'header').map((i) => i.label ?? '?')
/** The groups of the first level, as the separators and the headers cut them. */
const groups = (items: Item[]): string[][] =>
  items.reduce<string[][]>((acc, i) => (i.type === 'separator' || i.type === 'header' ? [...acc, []] : (acc.at(-1)!.push(i.label ?? '?'), acc)), [[]]).filter((g) => g.length > 0)
/** The entries a menu holds at any depth, an entry before its own submenu. */
const everyEntry = (items: Item[]): Item[] => items.flatMap((i) => [i, ...(Array.isArray(i.submenu) ? everyEntry(i.submenu as Item[]) : [])])
/** The entries of « Plus ›», where a menu keeps what it shows less often. */
const plusOf = (items: Item[]): Item[] => (find(items, 'Plus').submenu as Item[]) ?? []
/** The titles of the blocks of a menu, in order. */
const titles = (items: Item[]): string[] => items.filter((i) => i.type === 'header').map((i) => i.label!)
/** The entries of the block that starts at header `title`. */
const blockOf = (items: Item[], title: string): Item[] => {
  const from = items.findIndex((i) => i.type === 'header' && i.label === title)
  const rest = items.slice(from + 1)
  const end = rest.findIndex((i) => i.type === 'header')
  return end === -1 ? rest : rest.slice(0, end)
}
/** The entry named `label`, on the first level or else in a submenu, however deep (the first level is searched first). */
const find = (items: Item[], label: string): Item => {
  const found = items.find((i) => i.label === label) ?? everyEntry(items).find((i) => i.label === label)
  if (!found) throw new Error(`no entry "${label}" in: ${flat(items).join(' | ')}`)
  return found
}
const press = (item: Item): void => (item.click as unknown as () => void)()

/** What every menu offered before it was set in blocks (labels, then those of the submenus, in the order they were shown), and the entries added to a tab's menu since. */
const BEFORE: Record<string, string[]> = {
  'space': [
    'Changer l’icône de l’espace…', 'Modifier la couleur du thème…', 'Définir le profil', '  Profil par défaut', '  Nouveau profil…',
    'Copier le thème', 'Coller le thème', 'Appliquer ce thème à tous les espaces', 'Exporter le thème dans un fichier…', 'Importer un thème depuis un fichier…',
    'Nouveau dossier', 'Afficher l’en-tête de l’espace', 'Aperçu dans la carte de survol', 'Fermer les onglets d’Aujourd’hui', 'Volets web',
    '  Ajouter la page en volet web', '  Retirer un volet web', '  Fermer le volet web', 'Mettre l’espace de côté…', 'Verrouiller l’espace…', 'Gérer les espaces…',
    'Supprimer l’espace…'
  ],
  'tab-normal': [
    'Copier le lien', 'Partager', 'Ouvrir dans un autre navigateur…', 'Changer l’icône…', 'Renommer…', 'Couper le son', 'Ajouter une vue scindée', 'Dupliquer',
    'Fermer les autres onglets', 'Fermer les onglets en dessous', 'Fermer les onglets au-dessus', 'Épingler', 'Ajouter aux favoris',
    'Déplacer vers le haut', 'Déplacer vers le bas', 'Déplacer vers l’espace', '  🎨 Autre', 'Déplacer vers la fenêtre', '  Nouvelle fenêtre', 'Retirer de la vue scindée', 'Disposition', '  Côte à côte', '  En colonne', '  Grille', 'Enregistrer comme vue de travail…', 'Ajouter un onglet à la vue scindée',
    '  d.example.org', '  a.example.org', '  child.example.org', 'Actualiser automatiquement', '  Désactivé', frenchSpaces('  5 s'), frenchSpaces('  10 s'), frenchSpaces('  30 s'), frenchSpaces('  1 min'), frenchSpaces('  2 min'),
    frenchSpaces('  5 min'), frenchSpaces('  10 min'), '  Personnalisé…', 'Masquer le compteur de messages de ce site', 'Couper le son de ce site', 'Mettre en veille', 'Geler (garde la page en mémoire)', 'Ne jamais mettre cet onglet en veille',
    'Garder un onglet de ce site éveillé', 'Effacer les données du site à la fermeture', 'Lire plus tard', 'Me le rappeler', '  Ce soir', '  Demain matin', '  Dans une semaine', 'Ouvrir dans un conteneur', '  Travail',
    '  Sans conteneur', 'Toujours ouvrir b.example.org dans', '  Travail', '  Aucun conteneur (retirer la règle)', 'Ajouter aux signets',
    'Ouvrir comme application', 'Fermer l’onglet', 'Fermer les autres onglets d’Aujourd’hui'
  ],
  'tab-parent': [
    'Copier le lien', 'Partager', 'Ouvrir dans un autre navigateur…', 'Changer l’icône…', 'Renommer…', 'Couper le son', 'Ajouter une vue scindée', 'Dupliquer',
    'Fermer les autres onglets', 'Fermer les onglets en dessous', 'Replier les onglets enfants', 'Fermer l’onglet et ses onglets enfants', 'Épingler',
    'Ajouter aux favoris', 'Déplacer vers le haut', 'Déplacer vers le bas', 'Déplacer vers l’espace', '  🎨 Autre', 'Déplacer vers la fenêtre', '  Nouvelle fenêtre', 'Vue scindée avec…', '  d.example.org', '  child.example.org', 'Actualiser automatiquement',
    '  Désactivé', frenchSpaces('  5 s'), frenchSpaces('  10 s'), frenchSpaces('  30 s'), frenchSpaces('  1 min'), frenchSpaces('  2 min'), frenchSpaces('  5 min'), frenchSpaces('  10 min'), '  Personnalisé…', 'Masquer le compteur de messages de ce site', 'Couper le son de ce site', 'Mettre en veille',
    'Geler (garde la page en mémoire)', 'Ne jamais mettre cet onglet en veille', 'Garder un onglet de ce site éveillé',
    'Effacer les données du site à la fermeture', 'Lire plus tard', 'Me le rappeler', '  Ce soir', '  Demain matin', '  Dans une semaine', 'Ouvrir dans un conteneur', '  Travail', '  Sans conteneur',
    'Toujours ouvrir a.example.org dans', '  Travail', '  Aucun conteneur (retirer la règle)', 'Ajouter aux signets', 'Ouvrir comme application',
    'Fermer l’onglet', 'Fermer les autres onglets d’Aujourd’hui'
  ],
  'tab-child': [
    'Copier le lien', 'Partager', 'Ouvrir dans un autre navigateur…', 'Changer l’icône…', 'Renommer…', 'Couper le son', 'Ajouter une vue scindée', 'Dupliquer',
    'Fermer les autres onglets', 'Fermer les onglets en dessous', 'Fermer les onglets au-dessus', 'Sortir l’onglet de son parent', 'Épingler',
    'Ajouter aux favoris', 'Déplacer vers le haut', 'Déplacer vers le bas', 'Déplacer vers l’espace', '  🎨 Autre', 'Déplacer vers la fenêtre', '  Nouvelle fenêtre', 'Vue scindée avec…', '  d.example.org', '  a.example.org', 'Actualiser automatiquement',
    '  Désactivé', frenchSpaces('  5 s'), frenchSpaces('  10 s'), frenchSpaces('  30 s'), frenchSpaces('  1 min'), frenchSpaces('  2 min'), frenchSpaces('  5 min'), frenchSpaces('  10 min'), '  Personnalisé…', 'Masquer le compteur de messages de ce site', 'Couper le son de ce site', 'Mettre en veille',
    'Geler (garde la page en mémoire)', 'Ne jamais mettre cet onglet en veille', 'Garder un onglet de ce site éveillé',
    'Effacer les données du site à la fermeture', 'Lire plus tard', 'Me le rappeler', '  Ce soir', '  Demain matin', '  Dans une semaine', 'Ouvrir dans un conteneur', '  Travail', '  Sans conteneur',
    'Toujours ouvrir child.example.org dans', '  Travail', '  Aucun conteneur (retirer la règle)', 'Ajouter aux signets', 'Ouvrir comme application',
    'Fermer l’onglet', 'Fermer les autres onglets d’Aujourd’hui'
  ],
  'tab-pinned': [
    'Copier le lien', 'Partager', 'Ouvrir dans un autre navigateur…', 'Changer l’icône…', 'Renommer…', 'Couper le son', 'Ajouter une vue scindée', 'Dupliquer', 'Mettre en veille', 'Désépingler',
    'Revenir à l’adresse épinglée', 'Remplacer l’adresse épinglée par la page actuelle', 'Séparer de l’onglet épinglé', 'Ajouter aux favoris',
    'Déplacer vers le haut', 'Déplacer vers le bas', 'Déplacer vers l’espace', '  🎨 Autre', 'Déplacer vers la fenêtre', '  Nouvelle fenêtre', 'Vue scindée avec…', '  a.example.org', '  child.example.org', 'Actualiser automatiquement', '  Désactivé', frenchSpaces('  5 s'),
    frenchSpaces('  10 s'), frenchSpaces('  30 s'), frenchSpaces('  1 min'), frenchSpaces('  2 min'), frenchSpaces('  5 min'), frenchSpaces('  10 min'), '  Personnalisé…', 'Masquer le compteur de messages de ce site', 'Couper le son de ce site', 'Geler (garde la page en mémoire)',
    'Ne jamais mettre cet onglet en veille', 'Garder un onglet de ce site éveillé', 'Effacer les données du site à la fermeture', 'Lire plus tard', 'Me le rappeler', '  Ce soir', '  Demain matin', '  Dans une semaine',
    'Ouvrir dans un conteneur', '  Travail', '  Sans conteneur', 'Toujours ouvrir d.example.org dans', '  Travail', '  Aucun conteneur (retirer la règle)',
    'Ajouter aux signets', 'Ouvrir comme application', 'Fermer l’onglet'
  ],
  'favorite': [
    'Copier le lien', 'Partager', 'Renommer…', 'Revenir à l’adresse épinglée', 'Remplacer l’adresse épinglée par la page actuelle', 'Ouvrir en vue scindée', 'Ouvrir dans une mini-fenêtre',
    'Déplacer vers l’espace', '  🏠 Perso', '  🎨 Autre', 'Déplacer vers le haut', 'Déplacer vers le bas', 'Retirer des favoris'
  ],
  'folder': [
    'Nouveau sous-dossier', frenchSpaces('Transformer « Dossier » en espace'), 'Copier tous les liens', 'Copier tous les liens en Markdown', 'Changer l’icône…', 'Renommer…', 'Dupliquer',
    'Mettre au début d’Aujourd’hui', 'Mettre en bas de la liste', 'Ne jamais réveiller automatiquement', 'Archiver le dossier', 'Supprimer le dossier…'
  ],
  'folder-live': [
    'Nouveau sous-dossier', frenchSpaces('Transformer « Live » en espace'), 'Copier tous les liens', 'Copier tous les liens en Markdown', 'Changer l’icône…', 'Renommer…',
    'Actualiser le dossier en direct', 'Modifier la source…', 'Dupliquer', 'Mettre au début d’Aujourd’hui', 'Mettre en bas de la liste', 'Ne jamais réveiller automatiquement', 'Archiver le dossier', 'Supprimer le dossier…'
  ],
  // « Empiler les volets (vertical) » became « Disposition », which offers the row, the column and the grid. « Enregistrer comme vue de travail… » came with
  // the work views, on by default.
  'split': [
    'Déplacer le volet vers la gauche', 'Déplacer le volet vers la droite', 'Ajouter une vue scindée', 'Disposition', '  Côte à côte', '  En colonne', '  Grille',
    'Enregistrer comme vue de travail…', 'Séparer cet onglet de la vue scindée', 'Copier le lien'
  ],
  'selection': [
    'Nouveau dossier avec la sélection', 'Copier les liens en Markdown', 'Enregistrer comme session…', 'Épingler 2 onglets',
    'Déplacer vers l’espace', '  🎨 Autre', 'Fermer 2 onglets'
  ]
}
const sorted = (list: string[]): string[] => [...list].sort()

/** What a menu lists, with the depth it is at left out: an entry that moved into « Plus » is still the same entry. */
const names = (items: Item[]): string[] => sorted(flat(items).map((label) => label.trim()).filter((label) => label !== 'Plus'))

describe('the entries of the menus', () => {
  const f = fixture()
  // Every tab is in a page that plays: « Couper le son » is only there then (MENUS.md, rule 3).
  const everyTab = f.state.tabs.map((tab) => tab.id)
  const loud = { livePageIds: () => everyTab, snapshot: () => ({ runtime: { tabs: Object.fromEntries(everyTab.map((id) => [id, { audible: true, muted: false }])) }, extensions: [], downloads: [] }) }
  const cases: Array<[string, Parameters<typeof menuItems>[0]]> = [
    ['tab-normal', { kind: 'tab', id: f.b }],
    ['tab-parent', { kind: 'tab', id: f.a }],
    ['tab-child', { kind: 'tab', id: f.child }],
    ['tab-pinned', { kind: 'tab', id: f.d }],
    ['favorite', { kind: 'favorite', id: f.favorite }],
    ['folder', { kind: 'folder', id: f.folder }],
    ['folder-live', { kind: 'folder', id: f.live }],
    ['split', { kind: 'split', id: f.b }],
    ['selection', { kind: 'tab', id: f.a, selection: [f.a, f.c] }]
  ]

  it.each(cases)('%s: every entry it had is still there, and none is new', (name, target) => {
    const { items } = menu(target, f.state, WITH_HEADERS, false, [], loud)
    // « Mettre en veille › » is the one name that is new: the submenu of « Plus » that holds the four entries of the sleep, the first of them with the same name.
    // « Seulement si l’onglet est visible » is the option of the automatic reload (board B10).
    // « Ouvrir dans › » and « Archiver › » are new submenu names too (« Archiver › » only where there is something to archive: not on a pinned tab).
    const wrapper = name.startsWith('tab-') ? ['Mettre en veille', 'Seulement si l’onglet est visible', 'Ouvrir dans', ...(name === 'tab-pinned' ? [] : ['Fermer plusieurs onglets'])] : []
    expect(names(items)).toEqual(sorted([...BEFORE[name]!.map((label) => label.trim()), ...wrapper]))
  })

  it('space: the same entries, but one "Personnaliser l’espace…" in place of the icon, the theme colour and the profile (its sheet has them), and « Modifier le thème… » and « Nouvel espace… » at hand', () => {
    const { items } = menu({ kind: 'space', id: f.space }, f.state)
    const gone = ['Changer l’icône de l’espace…', 'Modifier la couleur du thème…', 'Définir le profil', 'Profil par défaut', 'Nouveau profil…']
    const expected = [...BEFORE['space']!.map((label) => label.trim()).filter((label) => !gone.includes(label)), 'Renommer…', 'Personnaliser l’espace…', 'Modifier le thème…', 'Nouvel espace…', 'Exporter cet espace…', 'Importer un espace…']
    expect(names(items)).toEqual(sorted(expected))
    for (const label of gone) expect(flat(items).map((l) => l.trim()), label).not.toContain(label)
  })

  it('are the same with or without section headers: only the dividers differ', () => {
    for (const [name, target] of cases) {
      const withHeaders = menu(target, f.state, WITH_HEADERS).items
      const without = menu(target, f.state, WITHOUT_HEADERS).items
      expect(flat(without), name).toEqual(flat(withHeaders))
      expect(without.some((i) => i.type === 'header'), name).toBe(false)
      // One separator between two blocks, none at the start or the end, none twice in a row.
      expect(without.filter((i) => i.type === 'separator')).toHaveLength(titles(withHeaders).length - 1)
      expect(without[0]!.type).not.toBe('separator')
      expect(without.at(-1)!.type).not.toBe('separator')
      without.forEach((item, index) => index > 0 && expect([item.type, without[index - 1]!.type], name).not.toEqual(['separator', 'separator']))
    }
  })
})

// The structure of MENUS.md § 1.1 to § 1.8, entry by entry: the groups of the first level in their order, twelve entries at most with « Plus » at the end of the
// last group, and what « Plus » holds. « Fermer l’onglet » stays on the first level and is not red (SPEC § 17, § 20.4).
describe('the menus follow MENUS.md § 1', () => {
  const f = fixture()
  const FIRST_LEVEL_MAX = 12
  const entriesOf = (items: Item[]): string[] => top(items).filter((label) => label !== 'Plus')

  it('§ 1.1 a tab of Today: Ouvrir · Copier et partager · Organiser · Personnaliser · Fermer, then « Plus » with the rest', () => {
    const { items } = menu({ kind: 'tab', id: f.a }, f.state)
    expect(titles(items)).toEqual(['Ouvrir', 'Copier et partager', 'Organiser', 'Personnaliser', 'Fermer'])
    expect(groups(items)).toEqual([
      ['Ajouter une vue scindée', 'Vue scindée avec…', 'Dupliquer'],
      ['Copier le lien', 'Partager'],
      ['Épingler', 'Ajouter aux favoris', 'Déplacer vers l’espace'],
      ['Renommer…'],
      ['Fermer l’onglet', 'Fermer les autres onglets d’Aujourd’hui', 'Plus']
    ])
    expect(entriesOf(items).length).toBeLessThanOrEqual(FIRST_LEVEL_MAX)
    expect(groups(plusOf(items))).toEqual([
      ['Mettre en veille', 'Actualiser automatiquement', 'Me le rappeler', 'Lire plus tard', 'Ajouter aux signets'],
      ['Changer l’icône…', 'Couper le son de ce site', 'Masquer le compteur de messages de ce site'],
      ['Ouvrir dans', 'Déplacer vers la fenêtre'],
      ['Replier les onglets enfants', 'Déplacer vers le haut', 'Déplacer vers le bas'],
      ['Fermer plusieurs onglets', 'Effacer les données du site à la fermeture']
    ])
    // « Archiver › » and « Ouvrir dans › » hold what « Plus » listed flat before, with the same names (MENUS.md § 1.1: 22 lines become 14).
    expect(flat(find(plusOf(items), 'Fermer plusieurs onglets').submenu as Item[])).toEqual(['Fermer les onglets en dessous', 'Fermer les autres onglets', 'Fermer l’onglet et ses onglets enfants'])
    expect(top(find(plusOf(items), 'Ouvrir dans').submenu as Item[])).toEqual(['Ouvrir dans un autre navigateur…', 'Ouvrir comme application', 'Ouvrir dans un conteneur', 'Toujours ouvrir a.example.org dans'])
    expect(top(find(plusOf(items), 'Déplacer vers la fenêtre').submenu as Item[])).toContain('Nouvelle fenêtre')
    expect(flat((find(plusOf(items), 'Mettre en veille').submenu as Item[]))).toEqual(['Mettre en veille', 'Geler (garde la page en mémoire)', 'Ne jamais mettre cet onglet en veille', 'Garder un onglet de ce site éveillé'])
  })

  it('§ 1.1 « Couper le son » is there only while the page plays (« Réactiver le son » once cut) and the menu then holds twelve entries', () => {
    const playing = (muted: boolean) => ({ livePageIds: () => [f.a], snapshot: () => ({ runtime: { tabs: { [f.a]: { audible: !muted, muted } } }, extensions: [], downloads: [] }) })
    expect(top(menu({ kind: 'tab', id: f.a }, f.state).items)).not.toContain('Couper le son')
    const sound = menu({ kind: 'tab', id: f.a }, f.state, WITH_HEADERS, false, [], playing(false)).items
    expect(groups(sound)[3]).toEqual(['Couper le son', 'Renommer…'])
    expect(entriesOf(sound)).toHaveLength(FIRST_LEVEL_MAX)
    expect(entriesOf(sound).filter((label) => label === 'Fermer l’onglet')).toHaveLength(1)
    expect(entriesOf(sound)).toContain('Fermer les autres onglets d’Aujourd’hui')
    expect(groups(menu({ kind: 'tab', id: f.a }, f.state, WITH_HEADERS, false, [], playing(true)).items)[3]).toEqual(['Réactiver le son', 'Renommer…'])
  })

  it('§ 1.2 a pinned tab: « Désépingler », « Revenir à l’adresse épinglée » once the address changed, no archive, « Plus » with the rest', () => {
    const { items } = menu({ kind: 'tab', id: f.d }, f.state)
    expect(groups(items)).toEqual([
      ['Ajouter une vue scindée', 'Vue scindée avec…', 'Dupliquer'],
      ['Copier le lien', 'Partager'],
      ['Désépingler', 'Revenir à l’adresse épinglée', 'Ajouter aux favoris', 'Déplacer vers l’espace'],
      ['Renommer…'],
      ['Fermer l’onglet', 'Plus']
    ])
    expect(find(plusOf(items), 'Remplacer l’adresse épinglée par la page actuelle')).toBeDefined()
    expect(find(plusOf(items), 'Séparer de l’onglet épinglé')).toBeDefined()
    expect(flat(items)).not.toContain('Fermer les autres onglets d’Aujourd’hui')
    // The address not left: neither the way back nor the two entries of « Plus ».
    const home = run(f.state, { type: 'tab/update', id: f.d, patch: { url: 'https://d.example.org/' } })
    const kept = menu({ kind: 'tab', id: f.d }, home).items
    for (const label of ['Revenir à l’adresse épinglée', 'Remplacer l’adresse épinglée par la page actuelle', 'Séparer de l’onglet épinglé']) expect(flat(kept), label).not.toContain(label)
  })

  it('§ 1.3 a tab of a split view: the split view’s own group first, the rest of the twelve as in § 1.1', () => {
    const { items } = menu({ kind: 'tab', id: f.b }, f.state)
    expect(groups(items)[0]).toEqual(['Ajouter un onglet à la vue scindée', 'Retirer de la vue scindée', 'Disposition', 'Enregistrer comme vue de travail…'])
    expect(entriesOf(items).length).toBeLessThanOrEqual(FIRST_LEVEL_MAX)
    // What is not in the group moves into « Plus » (nothing is lost): the picker of the command bar and « Dupliquer ».
    for (const label of ['Ajouter une vue scindée', 'Dupliquer']) expect(top(plusOf(items)), label).toContain(label)
  })

  it('§ 1.5 a folder: Nouveau sous-dossier · Copier tous les liens · Mettre au début d’Aujourd’hui, Transformer en espace · Renommer, Changer l’icône · Archiver, Supprimer le dossier…, Plus', () => {
    const { items } = menu({ kind: 'folder', id: f.folder }, f.state)
    expect(groups(items)).toEqual([
      ['Nouveau sous-dossier'],
      ['Copier tous les liens', 'Copier tous les liens en Markdown'],
      ['Mettre au début d’Aujourd’hui', f.state.folders.find((x) => x.id === f.folder) && frenchSpaces('Transformer « Dossier » en espace')],
      ['Renommer…', 'Changer l’icône…'],
      ['Archiver le dossier', 'Supprimer le dossier…', 'Plus']
    ])
    expect(top(plusOf(items))).toEqual(['Dupliquer', 'Mettre en bas de la liste', 'Ne jamais réveiller automatiquement'])
    expect(flat(items)).not.toContain('Supprimer le dossier (garder les onglets)')
  })

  it('§ 1.6 a live folder: « Actualiser » and « Modifier la source… » come first', () => {
    const { items } = menu({ kind: 'folder', id: f.live }, f.state)
    expect(groups(items)[0]).toEqual(['Actualiser le dossier en direct', 'Modifier la source…'])
    expect(groups(items)[1]).toEqual(['Nouveau sous-dossier'])
  })

  it('§ 1.7 a favourite: Ouvrir · Copier et partager · Déplacer vers l’espace, vers le haut, vers le bas · Renommer, Revenir, Remplacer · Retirer des favoris, with no submenu to edit the address', () => {
    const { items } = menu({ kind: 'favorite', id: f.favorite }, f.state)
    expect(groups(items)).toEqual([
      ['Ouvrir en vue scindée', 'Ouvrir dans une mini-fenêtre'],
      ['Copier le lien', 'Partager'],
      ['Déplacer vers l’espace', 'Déplacer vers le haut', 'Déplacer vers le bas'],
      ['Renommer…', 'Revenir à l’adresse épinglée', 'Remplacer l’adresse épinglée par la page actuelle'],
      ['Retirer des favoris']
    ])
    const labels = flat(items)
    for (const label of ['Modifier la page épinglée', 'Déplacer vers']) expect(labels, label).not.toContain(label)
    expect(find(items, 'Revenir à l’adresse épinglée').submenu).toBeUndefined()
  })

  it('§ 1.7 « Déplacer vers le haut / le bas » move the tile one place among the favourites of its profile, and are off at its ends', () => {
    // Another profile's favourite stands last in the list: it counts neither as a neighbour nor as an end.
    const s = run(
      f.state,
      { type: 'favorite/add', url: 'https://two.example.org/', title: 'Deux', spaceId: f.space },
      { type: 'favorite/add', url: 'https://three.example.org/', title: 'Trois', spaceId: f.space },
      { type: 'space/create', name: 'Travail', emoji: '💼', hue: 200, profileId: 'work' }
    )
    const work = s.spaces.find((x) => x.profileId === 'work')!.id
    const both = run(s, { type: 'favorite/add', url: 'https://else.example.org/', title: 'Ailleurs', spaceId: work })
    const elsewhere = both.favorites.at(-1)!.id
    const [first, middle, last] = both.favorites.map((x) => x.id) as [string, string, string]
    const at = (id: string) => menu({ kind: 'favorite', id }, both)
    const enabled = (id: string) => ['Déplacer vers le haut', 'Déplacer vers le bas'].map((label) => find(at(id).items, label).enabled)
    expect(enabled(first)).toEqual([false, true])
    expect(enabled(middle)).toEqual([true, true])
    expect(enabled(last)).toEqual([true, false])
    const order = (label: string) => {
      const { items, dispatched } = at(middle)
      ;(find(items, label).click as () => void)()
      return run(both, ...dispatched).favorites.map((x) => x.id)
    }
    expect(order('Déplacer vers le haut')).toEqual([middle, first, last, elsewhere])
    expect(order('Déplacer vers le bas')).toEqual([first, last, middle, elsewhere])
  })

  it('§ 1.7 « Revenir » and « Remplacer » are there only while they serve: not on the page of the favourite itself', () => {
    const onIt = run(f.state, { type: 'tab/update', id: f.a, patch: { url: 'https://fav.example.org/' } })
    expect(flat(menu({ kind: 'favorite', id: f.favorite }, onIt).items)).not.toContain('Revenir à l’adresse épinglée')
    expect(flat(menu({ kind: 'favorite', id: f.favorite }, onIt).items)).not.toContain('Remplacer l’adresse épinglée par la page actuelle')
  })

  it('§ 1.8 a space: Personnaliser l’espace…, Modifier le thème… · Nouveau dossier, Nouvel espace…, Gérer les espaces… · Fermer les onglets d’Aujourd’hui, Plus', () => {
    const { items } = menu({ kind: 'space', id: f.space }, f.state)
    expect(groups(items)).toEqual([['Renommer…', 'Personnaliser l’espace…', 'Modifier le thème…'], ['Nouveau dossier', 'Nouvel espace…', 'Gérer les espaces…'], ['Fermer les onglets d’Aujourd’hui', 'Plus']])
    expect(groups(plusOf(items))).toEqual([
      ['Copier le thème', 'Coller le thème', 'Appliquer ce thème à tous les espaces', 'Exporter le thème dans un fichier…', 'Importer un thème depuis un fichier…'],
      ['Volets web', 'Afficher l’en-tête de l’espace', 'Aperçu dans la carte de survol'],
      ['Mettre l’espace de côté…', 'Exporter cet espace…', 'Importer un espace…', 'Verrouiller l’espace…'],
      ['Supprimer l’espace…']
    ])
  })

  it('§ 1.8 « Barre de cette fenêtre › » stands between the groups of the space and « Fermer les onglets d’Aujourd’hui » when the sidebar itself was clicked', () => {
    const { items } = menu({ kind: 'space', id: f.space, sidebar: true }, f.state)
    expect(groups(items)).toEqual([['Renommer…', 'Personnaliser l’espace…', 'Modifier le thème…'], ['Nouveau dossier', 'Nouvel espace…', 'Gérer les espaces…'], ['Barre de cette fenêtre'], ['Fermer les onglets d’Aujourd’hui', 'Plus']])
  })

  it('every menu keeps its first level to twelve entries, « Plus » not counted, and « Fermer l’onglet » (not red) on it', () => {
    const everyone: Array<Parameters<typeof menuItems>[0]> = [{ kind: 'tab', id: f.a }, { kind: 'tab', id: f.b }, { kind: 'tab', id: f.child }, { kind: 'tab', id: f.d }, { kind: 'favorite', id: f.favorite }, { kind: 'folder', id: f.folder }, { kind: 'folder', id: f.live }, { kind: 'space', id: f.space, sidebar: true }]
    for (const target of everyone) expect(entriesOf(menu(target, f.state).items).length, JSON.stringify(target)).toBeLessThanOrEqual(FIRST_LEVEL_MAX)
    for (const id of [f.a, f.b, f.child, f.d]) expect(top(menu({ kind: 'tab', id }, f.state).items)).toContain('Fermer l’onglet')
  })
})

describe('the blocks', () => {
  const f = fixture()

  it('the menu of a space: Personnaliser, Organiser, then Fermer', () => {
    const { items } = menu({ kind: 'space', id: f.space }, f.state)
    expect(titles(items)).toEqual(['Personnaliser', 'Organiser', 'Fermer'])
    expect(flat(blockOf(items, 'Personnaliser'))).toEqual(['Renommer…', 'Personnaliser l’espace…', 'Modifier le thème…'])
    expect(top(blockOf(items, 'Fermer'))).toEqual(['Fermer les onglets d’Aujourd’hui', 'Plus'])
  })

  it('the menu of a tab: Ouvrir, Copier et partager, Organiser, Personnaliser, then Fermer', () => {
    expect(titles(menu({ kind: 'tab', id: f.b }, f.state).items)).toEqual(['Ouvrir', 'Copier et partager', 'Organiser', 'Personnaliser', 'Fermer'])
    const { items } = menu({ kind: 'tab', id: f.a }, f.state)
    expect(top(blockOf(items, 'Fermer')).slice(-3)).toEqual(['Fermer l’onglet', 'Fermer les autres onglets d’Aujourd’hui', 'Plus'])
  })

  it('offers the message count of the site in « Plus », checked once the site is on the list, and sends the same action as the site panel', () => {
    const LABEL = 'Masquer le compteur de messages de ce site'
    const shown = menu({ kind: 'tab', id: f.a }, f.state)
    const row = find(plusOf(shown.items), LABEL)
    expect(row.type).toBe('checkbox')
    expect(row.checked).toBe(false)
    press(row)
    expect(shown.dispatched).toEqual([{ type: 'unread/site', site: 'https://a.example.org/', off: true, tabId: f.a }])
    const hidden = menu({ kind: 'tab', id: f.a }, run(f.state, { type: 'unread/site', site: 'https://a.example.org/', off: true }))
    const back = find(plusOf(hidden.items), LABEL)
    expect(back.checked).toBe(true)
    press(back)
    expect(hidden.dispatched).toEqual([{ type: 'unread/site', site: 'https://a.example.org/', off: false, tabId: f.a }])
  })

  it('offers to cut the sound of the site in « Plus », silent tab or not, checked once the site is on the list', () => {
    const LABEL = 'Couper le son de ce site'
    const shown = menu({ kind: 'tab', id: f.a }, f.state)
    const row = find(plusOf(shown.items), LABEL)
    expect([row.type, row.checked, row.enabled]).toEqual(['checkbox', false, undefined])
    press(row)
    expect(shown.dispatched).toEqual([{ type: 'mute/site', site: 'https://a.example.org/', muted: true, tabId: f.a }])
    const muted = menu({ kind: 'tab', id: f.a }, run(f.state, { type: 'mute/site', site: 'https://a.example.org/', muted: true }))
    const back = find(plusOf(muted.items), LABEL)
    expect(back.checked).toBe(true)
    press(back)
    expect(muted.dispatched).toEqual([{ type: 'mute/site', site: 'https://a.example.org/', muted: false, tabId: f.a }])
  })

  it('has no site-sound entry for a private tab', () => {
    const state = run(f.state, { type: 'tab/open', url: 'https://p.example.org/', private: true })
    const tab = state.tabs.find((x) => x.url === 'https://p.example.org/')!
    expect(flat(menu({ kind: 'tab', id: tab.id }, state).items)).not.toContain('Couper le son de ce site')
  })

  it('offers the sound of the site in a private window too, which keeps a list of its own', () => {
    const shown = menu({ kind: 'tab', id: f.a }, f.state, WITH_HEADERS, true)
    press(find(plusOf(shown.items), 'Couper le son de ce site'))
    expect(shown.dispatched).toEqual([{ type: 'mute/site', site: 'https://a.example.org/', muted: true, tabId: f.a }])
  })

  it('has no message-count entry for a private tab', () => {
    const state = run(f.state, { type: 'tab/open', url: 'https://p.example.org/', private: true })
    const tab = state.tabs.find((x) => x.url === 'https://p.example.org/')!
    expect(tab.private).toBe(true)
    expect(flat(menu({ kind: 'tab', id: tab.id }, state).items)).not.toContain('Masquer le compteur de messages de ce site')
  })

  it('names what the list of sites keeps awake: one tab of the site, or every one when Réglages keeps them all', () => {
    const all = { ...f.state, settings: { ...f.state.settings, sleepExcludedKeepAll: true } }
    const sleep = (state: SidebarState) => flat(find(plusOf(menu({ kind: 'tab', id: f.a }, state).items), 'Mettre en veille').submenu as Item[])
    expect(sleep(f.state).at(-1)).toBe('Garder un onglet de ce site éveillé')
    expect(sleep(all).at(-1)).toBe('Garder tous les onglets de ce site éveillés')
  })

  it('the menu of a folder: Ouvrir, Copier et partager, Organiser, Personnaliser, Fermer; a live folder adds Dossier en direct before them', () => {
    expect(titles(menu({ kind: 'folder', id: f.folder }, f.state).items)).toEqual(['Ouvrir', 'Copier et partager', 'Organiser', 'Personnaliser', 'Fermer'])
    expect(titles(menu({ kind: 'folder', id: f.live }, f.state).items)).toEqual(['Dossier en direct', 'Ouvrir', 'Copier et partager', 'Organiser', 'Personnaliser', 'Fermer'])
  })

  it('a live folder in error offers « Réessayer » first, in place of « Actualiser », then « Modifier la source… » (MENUS.md § 1.6); the same look is asked', () => {
    const live = f.state.folders.find((folder) => folder.id === f.live)!
    const failed = run(f.state, { type: 'livefolder/result', id: f.live, source: live.live!.source, failure: 'Adresse non prise en charge' })
    const { items, dispatched } = menu({ kind: 'folder', id: f.live }, failed)
    expect(flat(blockOf(items, 'Dossier en direct'))).toEqual(['Réessayer', 'Modifier la source…'])
    press(find(blockOf(items, 'Dossier en direct'), 'Réessayer'))
    expect(dispatched).toEqual([{ type: 'livefolder/refresh', id: f.live }])
    // Healthy, the first entry keeps its name.
    expect(flat(blockOf(menu({ kind: 'folder', id: f.live }, f.state).items, 'Dossier en direct'))).toEqual(['Actualiser le dossier en direct', 'Modifier la source…'])
  })

  it('the menu of a favourite: Ouvrir, Copier et partager, Organiser, Personnaliser, then Retirer', () => {
    expect(titles(menu({ kind: 'favorite', id: f.favorite }, f.state).items)).toEqual(['Ouvrir', 'Copier et partager', 'Organiser', 'Personnaliser', 'Retirer'])
  })

  it('the menu of a selection and of a split pane are in blocks too, the destructive one last', () => {
    expect(titles(menu({ kind: 'tab', id: f.a, selection: [f.a, f.c] }, f.state).items)).toEqual(['Organiser', 'Fermer'])
    expect(titles(menu({ kind: 'split', id: f.b }, f.state).items)).toEqual(['Ouvrir', 'Organiser', 'Retirer'])
  })

  it('a block with no entry is left out with its title: no "Dossier en direct" while the function is off, no web panels or containers when off', () => {
    const off = run(f.state, { type: 'settings/update', patch: { liveFolders: false, webPanels: false, tabContainers: false, boostSharing: false, bookmarkManager: false, webAppWindows: false } })
    expect(titles(menu({ kind: 'folder', id: f.live }, off).items)).toEqual(['Ouvrir', 'Copier et partager', 'Organiser', 'Personnaliser', 'Fermer'])
    const space = menu({ kind: 'space', id: f.space }, off).items
    expect(flat(space)).not.toContain('Volets web')
    expect(top(plusOf(space)).slice(0, 3)).toEqual(['Copier le thème', 'Coller le thème', 'Appliquer ce thème à tous les espaces'])
    expect(flat(plusOf(space))).not.toContain('Exporter le thème dans un fichier…')
    const tab = menu({ kind: 'tab', id: f.b }, off).items
    expect(flat(tab).some((label) => label.trim().startsWith('Ouvrir dans un conteneur'))).toBe(false)
  })

  it('a private window has no menu of a space, and its tabs keep no list, bookmark or application window', () => {
    expect(menu({ kind: 'space', id: f.space }, f.state, WITH_HEADERS, true).items).toEqual([])
    const labels = flat(menu({ kind: 'tab', id: f.a }, f.state, WITH_HEADERS, true).items)
    for (const gone of ['Lire plus tard', 'Ajouter aux signets', 'Ouvrir comme application', 'Ne jamais mettre cet onglet en veille']) expect(labels.map((l) => l.trim())).not.toContain(gone)
  })

  it('has no « Me le rappeler » in the menu of a tab while the setting is off, and has it back once it is on', () => {
    const off = run(f.state, { type: 'settings/update', patch: { tabReminders: false } })
    expect(flat(menu({ kind: 'tab', id: f.a }, off).items).map((l) => l.trim())).not.toContain('Me le rappeler')
    expect(flat(menu({ kind: 'tab', id: f.a }, f.state).items).map((l) => l.trim())).toContain('Me le rappeler')
  })

  it('shows a title as a section header only where the system can (macOS 14), and by itself decides from the system it runs on', () => {
    const real = Object.getOwnPropertyDescriptor(process, 'platform')!
    const version = (process as unknown as { getSystemVersion?: () => string }).getSystemVersion
    try {
      Object.defineProperty(process, 'platform', { value: 'darwin' })
      ;(process as unknown as { getSystemVersion: () => string }).getSystemVersion = () => '14.4.1'
      const modern = menu({ kind: 'folder', id: f.folder }, f.state, { clipboardText: '' }).items
      expect(modern.filter((i) => i.type === 'header').map((i) => i.label)).toEqual(['Ouvrir', 'Copier et partager', 'Organiser', 'Personnaliser', 'Fermer'])
      expect(modern.some((i) => i.type === 'separator')).toBe(false)
      ;(process as unknown as { getSystemVersion: () => string }).getSystemVersion = () => '13.6.0'
      const old = menu({ kind: 'folder', id: f.folder }, f.state, { clipboardText: '' }).items
      expect(old.some((i) => i.type === 'header')).toBe(false)
      expect(old.filter((i) => i.type === 'separator')).toHaveLength(4)
    } finally {
      Object.defineProperty(process, 'platform', real)
      if (version) (process as unknown as { getSystemVersion?: () => string }).getSystemVersion = version
      else delete (process as unknown as { getSystemVersion?: () => string }).getSystemVersion
    }
  })
})

// The same menus as the view draws them (drawn-context-menu.ts): cut to twelve with one « Plus » at most, « Fermer l’onglet » on the first level and not red, and not
// an action less than in the system's menu (« Plus » keeps what the cut takes out).
describe('the menus as they are drawn', () => {
  const f = fixture()
  const targets: Array<[string, Parameters<typeof menuItems>[0]]> = [
    ['tab', { kind: 'tab', id: f.a }],
    ['tab of a split view', { kind: 'tab', id: f.b }],
    ['pinned tab', { kind: 'tab', id: f.d }],
    ['favourite', { kind: 'favorite', id: f.favorite }],
    ['folder', { kind: 'folder', id: f.folder }],
    ['live folder', { kind: 'folder', id: f.live }],
    ['space', { kind: 'space', id: f.space }],
    ['sidebar', { kind: 'space', id: f.space, sidebar: true }]
  ]
  const KEPT_IN_PLUS = ['Mettre en veille', 'Actualiser automatiquement', 'Me le rappeler', 'Fermer plusieurs onglets', 'Ouvrir dans', 'Déplacer vers la fenêtre']
  const drawn = (target: Parameters<typeof menuItems>[0]): DrawnEntry[] => drawnTemplate(menu(target, f.state).items, { platform: 'darwin', share: () => undefined }, new Map(), true)
  const everyLabel = (entries: readonly DrawnEntry[]): string[] => entries.flatMap((one) => (one.type === 'separator' || !one.label ? [] : [one.label, ...everyLabel(one.submenu ?? [])]))

  it.each(targets)('%s: twelve entries on the first level at most, one « Plus », and only the chosen submenus inside it', (_name, target) => {
    const entries = drawn(target)
    const first = entries.filter((one) => one.type !== 'separator' && one.label !== 'Plus')
    expect(first.length).toBeLessThanOrEqual(PAGE_MENU_LIMIT)
    const plus = entries.filter((one) => one.label === 'Plus')
    expect(plus.length).toBeLessThanOrEqual(1)
    // Only these submenus keep theirs in « Plus » (the others are set inline: MENUS.md, rule 8).
    const nested = plus.flatMap((one) => one.submenu ?? []).filter((one) => one.submenu !== undefined)
    expect(nested.every((one) => one.keepSubmenu === true && KEPT_IN_PLUS.includes(one.label ?? ''))).toBe(true)
  })

  it('tab: « Plus › Mettre en veille › » is a submenu of the drawn menu, with its entries and its actions', () => {
    const plus = drawn({ kind: 'tab', id: f.a }).find((one) => one.label === 'Plus')!
    const sleep = plus.submenu!.find((one) => one.label === 'Mettre en veille')!
    expect(sleep.submenu!.map((one) => one.label)).toEqual(expect.arrayContaining(['Mettre en veille', 'Geler (garde la page en mémoire)']))
    expect(plus.submenu!.some((one) => one.label === 'Geler (garde la page en mémoire)')).toBe(false)
  })

  // The structure of the designer's Annexe B (retour-graphiste-complet-17-12): groups, order and separators of « Plus » on a tab.
  const ruled = (entries: readonly DrawnEntry[]): string[] => entries.map((one) => (one.type === 'separator' ? '—' : (one.label ?? '')))

  it('tab: « Plus » is 14 lines: the three submenus, « Lire plus tard », then « Archiver › » and « Ouvrir dans › » in place of the entries they hold', () => {
    const plus = drawn({ kind: 'tab', id: f.a }).find((one) => one.label === 'Plus')!
    const rows = ruled(plus.submenu!)
    expect(rows.slice(0, 5)).toEqual(['Mettre en veille', 'Actualiser automatiquement', 'Me le rappeler', 'Lire plus tard', 'Ajouter aux signets'])
    const at = (label: string) => rows.indexOf(label)
    const order = ['Lire plus tard', 'Changer l’icône…', 'Couper le son de ce site', 'Masquer le compteur de messages de ce site', 'Ouvrir dans', 'Déplacer vers la fenêtre', 'Replier les onglets enfants', 'Déplacer vers le haut', 'Déplacer vers le bas', 'Fermer plusieurs onglets', 'Effacer les données du site à la fermeture']
    expect(order.map(at).every((n) => n >= 0)).toBe(true)
    expect(order.map(at)).toEqual([...order.map(at)].sort((a, b) => a - b))
    // One separator between the groups: icon and site, opening and windows, the tree and the order, archive.
    for (const first of ['Changer l’icône…', 'Ouvrir dans', 'Replier les onglets enfants', 'Fermer plusieurs onglets']) expect(rows[at(first) - 1]).toBe('—')
    // What the two new submenus hold was flat in « Plus » before: it is not there any more, and it is one level down.
    for (const gone of ['Ouvrir dans un autre navigateur…', 'Ouvrir comme application', 'Nouvelle fenêtre', 'Fermer les onglets en dessous', 'Fermer les autres onglets']) expect(rows, gone).not.toContain(gone)
    expect(ruled(plus.submenu!.find((one) => one.label === 'Fermer plusieurs onglets')!.submenu!)).toEqual(['Fermer les onglets en dessous', 'Fermer les autres onglets', 'Fermer l’onglet et ses onglets enfants'])
    expect(ruled(plus.submenu!.find((one) => one.label === 'Déplacer vers la fenêtre')!.submenu!)).toContain('Nouvelle fenêtre')
    const openIn = ruled(plus.submenu!.find((one) => one.label === 'Ouvrir dans')!.submenu!)
    expect(openIn.slice(0, 2)).toEqual(['Ouvrir dans un autre navigateur…', 'Ouvrir comme application'])
  })

  it('tab: the conditional entries of « Plus » are there only where they apply (children, a pinned address, the call), and a pinned tab has no « Archiver › »', () => {
    const rowsOf = (id: string): string[] => ruled(drawn({ kind: 'tab', id }).find((one) => one.label === 'Plus')!.submenu!)
    expect(rowsOf(f.a)).toContain('Replier les onglets enfants')
    expect(rowsOf(f.b)).not.toContain('Replier les onglets enfants')
    expect(rowsOf(f.d)).not.toContain('Fermer plusieurs onglets')
    expect(rowsOf(f.d)).toContain('Séparer de l’onglet épinglé')
    expect(rowsOf(f.a)).not.toContain('Séparer de l’onglet épinglé')
    expect(rowsOf(f.a)).not.toContain('Mettre l’appel en fenêtre flottante')
  })

  it('tab: « Mettre l’appel en fenêtre flottante » and « Afficher en fenêtre flottante » stand before « Dupliquer », never in « Plus » (board L01)', () => {
    for (const [offer, label] of [['move', 'Mettre l’appel en fenêtre flottante'], ['move-page', 'Afficher en fenêtre flottante']] as const) {
      const items = menu({ kind: 'tab', id: f.a }, f.state, WITH_HEADERS, false, [], { callEntry: () => offer }).items
      const first = groups(items)[0]!
      expect(first[first.indexOf(label) + 1]).toBe('Dupliquer')
      expect(flat(plusOf(items))).not.toContain(label)
    }
    expect(flat(menu({ kind: 'tab', id: f.a }, f.state).items)).not.toContain('Afficher en fenêtre flottante')
  })

  it('tab: « Plus › Mettre en veille › » has a separator between « Geler » and the two « garder éveillé » marks', () => {
    const plus = drawn({ kind: 'tab', id: f.a }).find((one) => one.label === 'Plus')!
    const sleep = plus.submenu!.find((one) => one.label === 'Mettre en veille')!
    expect(ruled(sleep.submenu!)).toEqual(['Mettre en veille', 'Geler (garde la page en mémoire)', '—', 'Ne jamais mettre cet onglet en veille', 'Garder un onglet de ce site éveillé'])
  })

  it('tab: in « Actualiser automatiquement › », « Désactivé » is checked and « Seulement si l’onglet est visible » greyed out until a duration is chosen', () => {
    const plus = drawn({ kind: 'tab', id: f.a }).find((one) => one.label === 'Plus')!
    const reload = plus.submenu!.find((one) => one.label === 'Actualiser automatiquement')!.submenu!
    expect(reload.find((one) => one.label === 'Désactivé')!.checked).toBe(true)
    expect(reload.find((one) => one.label === 'Seulement si l’onglet est visible')!.disabled).toBe(true)
    expect(ruled(reload).map((row) => row.replace(/\s/g, ' '))).toEqual(['Désactivé', '—', '5 s', '10 s', '30 s', '1 min', '2 min', '5 min', '10 min', '—', 'Personnalisé…', '—', 'Seulement si l’onglet est visible'])
  })

  it('tab: « Actualiser automatiquement › » is one submenu of « Plus », its durations not spread into it', () => {
    const plus = drawn({ kind: 'tab', id: f.a }).find((one) => one.label === 'Plus')!
    const reload = plus.submenu!.find((one) => one.label === 'Actualiser automatiquement')!
    expect(reload.submenu!.map((one) => one.label)).toEqual(expect.arrayContaining(['Désactivé', 'Personnalisé…']))
    expect(plus.submenu!.some((one) => one.label === 'Désactivé')).toBe(false)
  })

  it.each(targets)('%s: nothing is lost between the system’s menu and the drawn one', (_name, target) => {
    const system = names(menu(target, f.state).items)
    const shown = sorted(everyLabel(drawn(target)).filter((label) => label !== 'Plus'))
    // The drawn menu cuts the third level open (« Plus › Mettre en veille › » is set inline): the entries stay, only the submenu that held them goes.
    const items = menu(target, f.state).items
    const holders = everyEntry(items.find((i) => i.label === 'Plus')?.submenu ? (items.find((i) => i.label === 'Plus')!.submenu as Item[]) : []).filter((i) => Array.isArray(i.submenu)).map((i) => i.label)
    const lost = system.filter((label) => !shown.includes(label) && !holders.includes(label))
    expect(lost).toEqual([])
  })

  it('keeps « Fermer l’onglet » on the first level of every tab, not red', () => {
    for (const id of [f.a, f.b, f.child, f.d]) {
      const close = drawn({ kind: 'tab', id }).find((one) => one.label === 'Fermer l’onglet')
      expect(close, id).toBeDefined()
      expect(close!.danger).not.toBe(true)
    }
  })

  it('draws « Supprimer l’espace… » and « Fermer les autres onglets d’Aujourd’hui » as dangerous', () => {
    const plus = drawn({ kind: 'space', id: f.space }).find((one) => one.label === 'Plus')!
    expect(plus.submenu!.find((one) => one.label === 'Supprimer l’espace…')!.danger).toBe(true)
    expect(drawn({ kind: 'tab', id: f.a }).find((one) => one.label === 'Fermer les autres onglets d’Aujourd’hui')!.danger).toBe(true)
  })
})

// MENUS.md § 1.5: « Supprimer le dossier… » asks what becomes of the tabs, and only when there are some.
describe('« Supprimer le dossier… »', () => {
  const f = fixture()
  const opened = run(f.state, { type: 'tab/open', url: 'https://in.example.org/', background: true })
  const tab = opened.tabs.find((x) => x.url === 'https://in.example.org/')!
  const full = run(opened, { type: 'folder/create-with', tabIds: [tab.id] })
  const folder = full.folders.find((x) => x.id === full.tabs.find((y) => y.id === tab.id)!.folderId)!

  function remove(state: SidebarState, id: string, answer: number) {
    boxes.length = 0
    boxAnswer.value = answer
    const built = menu({ kind: 'folder', id }, state)
    press(find(built.items, 'Supprimer le dossier…'))
    return { dispatched: built.dispatched, box: boxes[0] as { buttons: string[]; cancelId: number; defaultId: number; message: string; detail: string } | undefined }
  }

  it('deletes at once a folder with no tab: there is nothing to ask', () => {
    const { dispatched, box } = remove(f.state, f.folder, 2)
    expect(box).toBeUndefined()
    expect(dispatched).toEqual([{ type: 'folder/delete', id: f.folder }])
  })

  it('asks « Garder les onglets » / « Supprimer avec les onglets » / Annuler, the safe answer first and Annuler on Escape', () => {
    const { box } = remove(full, folder.id, 2)
    expect(box!.buttons).toEqual(['Garder les onglets', 'Supprimer avec les onglets', 'Annuler'])
    expect([box!.defaultId, box!.cancelId]).toEqual([0, 2])
    expect(box!.message).toContain(folder.name)
    expect(box!.detail).toContain('1 onglet')
  })

  it('« Garder les onglets » deletes the folder and closes no tab', () => {
    expect(remove(full, folder.id, 0).dispatched).toEqual([{ type: 'folder/delete', id: folder.id }])
  })

  it('« Supprimer avec les onglets » archives its tabs (a pinned one too, which would otherwise stay in the list), then deletes the folder', () => {
    expect(full.tabs.find((x) => x.id === tab.id)!.pinned).toBe(true)
    expect(remove(full, folder.id, 1).dispatched).toEqual([{ type: 'tab/remove-pinned', id: tab.id }, { type: 'folder/delete', id: folder.id }])
  })

  it('Annuler does nothing', () => {
    expect(remove(full, folder.id, 2).dispatched).toEqual([])
  })

  it('has no entry with the old, parenthesised name', () => {
    expect(flat(menu({ kind: 'folder', id: folder.id }, full).items)).not.toContain('Supprimer le dossier (garder les onglets)')
  })
})

describe('the sleep of a frozen tab', () => {
  it('offers « Dégeler l’onglet » in place of « Geler », which thaws it where it is (not shown, not reloaded)', () => {
    const { state, a } = fixture()
    const thawed: string[] = []
    const { browser, dispatched } = fakeBrowser(false, [], { sleepStateOf: () => 'frozen', thawTab: async (id: string) => void thawed.push(id) })
    const items = menuItems({ kind: 'tab', id: a }, browser, { get: () => state } as never, {} as never, WITH_HEADERS) as Item[]
    const sleep = find(plusOf(items), 'Mettre en veille').submenu as Item[]
    expect(flat(sleep)).toEqual(['Mettre en veille', 'Dégeler l’onglet', 'Ne jamais mettre cet onglet en veille', 'Garder un onglet de ce site éveillé'])
    const entry = find(sleep, 'Dégeler l’onglet')
    expect(entry.enabled).not.toBe(false)
    press(entry)
    expect(thawed).toEqual([a])
    expect(dispatched).toEqual([])
  })
})

describe('« Disposition » in the menu of a split view', () => {
  const arrangements = (items: Item[]) => (find(blockOf(items, 'Organiser'), 'Disposition').submenu as Item[]).map((i) => ({ label: i.label, type: i.type, checked: i.checked, enabled: i.enabled !== false }))

  it('offers the row, the column and the grid as radio entries, the arrangement of the split view checked; no grid for two panes', () => {
    const f = fixture()
    expect(arrangements(menu({ kind: 'split', id: f.b }, f.state).items)).toEqual([
      { label: 'Côte à côte', type: 'radio', checked: true, enabled: true },
      { label: 'En colonne', type: 'radio', checked: false, enabled: true },
      { label: 'Grille', type: 'radio', checked: false, enabled: false }
    ])
    const stacked = run(f.state, { type: 'split/orientation', id: f.state.splits[0]!.id, orientation: 'vertical' })
    expect(arrangements(menu({ kind: 'split', id: f.b }, stacked).items).map((e) => e.checked)).toEqual([false, true, false])
  })

  it('switches a split view of three or four from one arrangement to another without dragging', () => {
    const f = fixture()
    const three = run(f.state, { type: 'split/create', tabId: f.b, withTabId: f.a })
    const id = three.splits[0]!.id
    const { items, dispatched } = menu({ kind: 'split', id: f.b }, three)
    const grid = (find(blockOf(items, 'Organiser'), 'Disposition').submenu as Item[]).find((i) => i.label === 'Grille')!
    expect(grid.enabled).not.toBe(false)
    press(grid)
    expect(dispatched).toEqual([{ type: 'split/layout', id, layout: 'grid' }])
    const inGrid = run(three, dispatched[0]!)
    expect(inGrid.splits[0]?.grid).toEqual({ column: 0.5, row: 0.5, span: 'bottom' })
    expect(arrangements(menu({ kind: 'split', id: f.b }, inGrid).items).map((e) => e.checked)).toEqual([false, false, true])
    // Back to a column from the grid.
    const back = menu({ kind: 'split', id: f.b }, inGrid)
    press((find(blockOf(back.items, 'Organiser'), 'Disposition').submenu as Item[]).find((i) => i.label === 'En colonne')!)
    expect(run(inGrid, back.dispatched[0]!).splits[0]).toMatchObject({ orientation: 'vertical', tabIds: three.splits[0]!.tabIds })
    expect(run(inGrid, back.dispatched[0]!).splits[0]?.grid).toBeUndefined()
  })
})

describe('"Personnaliser l’espace…"', () => {
  const f = fixture()

  it('opens the panel of the space, on the colour of the sidebar the user sees: the space is chosen first', () => {
    const { items, dispatched, overlays } = menu({ kind: 'space', id: f.other }, f.state)
    press(find(items, 'Personnaliser l’espace…'))
    expect(dispatched).toEqual([{ type: 'space/select', id: f.other }])
    expect(overlays).toEqual([{ panel: 'space', spaceId: f.other }])
  })

  it('has no "Renommer l’espace…" and no "Définir le profil": the name and the profile are edited in "Personnaliser l’espace…", which already holds them', () => {
    const { items } = menu({ kind: 'space', id: f.space }, f.state)
    expect(flat(items).map((label) => label.trim())).not.toContain('Renommer l’espace…')
    expect(flat(items).map((label) => label.trim())).not.toContain('Définir le profil')
  })

  it('offers "Afficher l’en-tête de l’espace" by default (the header is hidden), and "Masquer…" once a space shows it', () => {
    const hidden = menu({ kind: 'space', id: f.space }, f.state)
    expect(names(hidden.items)).toContain('Afficher l’en-tête de l’espace')
    expect(names(hidden.items)).not.toContain('Masquer l’en-tête de l’espace')
    press(find(hidden.items, 'Afficher l’en-tête de l’espace'))
    expect(hidden.dispatched).toEqual([{ type: 'space/header', id: f.space, visible: true }])
    const shown = menu({ kind: 'space', id: f.space }, { ...f.state, spaces: f.state.spaces.map((sp) => (sp.id === f.space ? { ...sp, hideHeader: false } : sp)) })
    expect(names(shown.items)).toContain('Masquer l’en-tête de l’espace')
    press(find(shown.items, 'Masquer l’en-tête de l’espace'))
    expect(shown.dispatched).toEqual([{ type: 'space/header', id: f.space, visible: false }])
  })
})

describe('the sheets a menu opens hang from the row that was right-clicked', () => {
  const f = fixture()
  const rect = { x: 12, y: 300, width: 220, height: 32 }

  it('renames a tab and the space shown on their own rows when the sidebar draws them, without a sheet', async () => {
    row.drawn = true
    row.scripts.length = 0
    const tab = menu({ kind: 'tab', id: f.b }, f.state)
    press(find(tab.items, 'Renommer…'))
    const space = menu({ kind: 'space', id: f.state.activeSpaceId }, f.state)
    press(find(space.items, 'Renommer…'))
    await answered()
    row.drawn = false
    expect([...tab.overlays, ...space.overlays]).toEqual([])
    expect(row.scripts[0]).toContain(JSON.stringify(`.tab[data-id=${JSON.stringify(f.b)}]`))
    expect(row.scripts[1]).toContain(JSON.stringify(`.space-header[data-space-id=${JSON.stringify(f.state.activeSpaceId)}]`))
  })

  it('passes the row to "Renommer…", "Changer l’icône…" and the typed interval of the automatic reload on a tab', async () => {
    const { items, overlays } = menu({ kind: 'tab', id: f.b, anchor: rect }, f.state)
    press(find(items, 'Renommer…'))
    await answered()
    press(find(items, 'Changer l’icône…'))
    press(find((find(items, 'Actualiser automatiquement').submenu as Item[]) ?? [], 'Personnalisé…'))
    expect(overlays).toEqual([
      { panel: 'tab', tabId: f.b, focus: 'name', anchor: rect },
      { panel: 'tab', tabId: f.b, focus: 'icon', anchor: rect },
      { panel: 'autoreload', tabId: f.b, anchor: rect }
    ])
  })

  it('passes the tile of a favourite to its "Renommer…"', () => {
    const { items, overlays } = menu({ kind: 'favorite', id: f.favorite, anchor: rect }, f.state)
    press(find(items, 'Renommer…'))
    expect(overlays).toEqual([{ panel: 'favorite', favoriteId: f.favorite, anchor: rect }])
  })

  it('opens the sheet centred, without an anchor, when the menu was not given a rectangle', async () => {
    const tab = menu({ kind: 'tab', id: f.b, anchor: { x: Number.NaN, y: 0, width: 1, height: 1 } }, f.state)
    press(find(tab.items, 'Renommer…'))
    await answered()
    const favorite = menu({ kind: 'favorite', id: f.favorite }, f.state)
    press(find(favorite.items, 'Renommer…'))
    expect(tab.overlays).toEqual([{ panel: 'tab', tabId: f.b, focus: 'name' }])
    expect(favorite.overlays).toEqual([{ panel: 'favorite', favoriteId: f.favorite }])
  })
})

describe('the icons', () => {
  const f = fixture()
  /** The first level and what « Plus » holds: the entries a person reaches with one click. */
  const reachable = (items: Item[]): Item[] => [...items, ...((items.find((i) => i.label === 'Plus')?.submenu as Item[] | undefined) ?? [])]
  const targets: Array<[string, Parameters<typeof menuItems>[0]]> = [
    ['space', { kind: 'space', id: f.space }],
    ['sidebar (the space, after « Barre de cette fenêtre »)', { kind: 'space', id: f.space, sidebar: true }],
    ['tab', { kind: 'tab', id: f.b }],
    ['tab with a tree', { kind: 'tab', id: f.a }],
    ['pinned tab', { kind: 'tab', id: f.d }],
    ['favourite', { kind: 'favorite', id: f.favorite }],
    ['folder', { kind: 'folder', id: f.live }],
    ['split pane', { kind: 'split', id: f.b }],
    ['selection', { kind: 'tab', id: f.a, selection: [f.a, f.c] }]
  ]
  let log: ReturnType<typeof vi.spyOn>
  beforeEach(() => void (log = vi.spyOn(console, 'error').mockImplementation(() => {})))
  afterEach(() => log.mockRestore())

  it.each(targets)('%s: every entry that is not a tick box has an icon, a picture of the table', (_name, target) => {
    const { items } = menu(target, f.state)
    const pictures = new Set<string>([...Object.values(MENU_ICON_PNG), ...Object.values(MENU_ICON_RED_PNG)])
    const entries = reachable(items).filter((i) => i.type !== 'separator' && i.type !== 'header' && i.type !== 'checkbox' && i.type !== 'radio')
    expect(entries.filter((i) => !i.icon).map((i) => i.label)).toEqual([])
    for (const item of entries) expect(pictures.has(item.icon!.png), item.label).toBe(true)
    expect(log).not.toHaveBeenCalled()
  })

  it('has no icon on a tick box (the tick is its mark) and none on a header', () => {
    const { items } = menu({ kind: 'tab', id: f.b }, f.state)
    for (const item of items.filter((i) => i.type === 'checkbox' || i.type === 'header')) expect(item.icon, item.label).toBeUndefined()
  })

  it('draws the entries that erase, close or remove in red, as pictures that keep their colour, and the others as template images', () => {
    // « Fermer les onglets d’Aujourd’hui » is not among them: what it takes out of Today is kept in the archive (design of the refonte, T13).
    const red = new Set(['Supprimer l’espace…', 'Fermer les autres onglets d’Aujourd’hui', 'Retirer des favoris', 'Supprimer le dossier…'])
    const seen = new Set<string>()
    let closeTabSeen = false
    for (const [, target] of targets) {
      for (const item of reachable(menu(target, f.state).items)) {
        if (!item.icon) continue
        // Closing one tab can be undone (⇧⌘T, the archive): not red (SPEC § 20.4).
        if (item.label === 'Fermer l’onglet' || item.label === 'Fermer 2 onglets') {
          closeTabSeen = true
          expect(item.icon.template, item.label).toBe(true)
          expect(Object.values(MENU_ICON_RED_PNG) as string[], item.label).not.toContain(item.icon.png)
        }
        if (red.has(item.label!)) {
          seen.add(item.label!)
          expect(item.icon.template, item.label).toBe(false)
          expect(Object.values(MENU_ICON_RED_PNG) as string[], item.label).toContain(item.icon.png)
        } else {
          expect(item.icon.template, item.label).toBe(true)
          expect(Object.values(MENU_ICON_PNG) as string[], item.label).toContain(item.icon.png)
        }
      }
    }
    expect([...seen].sort()).toEqual([...red].sort())
    expect(closeTabSeen).toBe(true)
  })

  it('puts the red entries in the last block of the menu', () => {
    const lastBlock = (target: Parameters<typeof menuItems>[0]): string[] => {
      const { items } = menu(target, f.state)
      return top(blockOf(items, titles(items).at(-1)!))
    }
    expect(lastBlock({ kind: 'space', id: f.space })).toEqual(['Fermer les onglets d’Aujourd’hui', 'Plus'])
    // « Supprimer l’espace… » is the last entry of « Plus », and in red.
    const space = menu({ kind: 'space', id: f.space }, f.state).items
    expect(top(plusOf(space)).at(-1)).toBe('Supprimer l’espace…')
    expect(lastBlock({ kind: 'folder', id: f.folder })).toEqual(['Archiver le dossier', 'Supprimer le dossier…', 'Plus'])
    expect(lastBlock({ kind: 'favorite', id: f.favorite })).toEqual(['Retirer des favoris'])
    expect(lastBlock({ kind: 'tab', id: f.a }).slice(-3)).toEqual(['Fermer l’onglet', 'Fermer les autres onglets d’Aujourd’hui', 'Plus'])
  })
})

describe('the icon of a folder', () => {
  const f = fixture()

  it('is chosen in a sheet of its own, from « Changer l’icône… », for an ordinary folder and for a live one', () => {
    for (const id of [f.folder, f.live]) {
      const { items, overlays, dispatched } = menu({ kind: 'folder', id }, f.state)
      press(find(items, 'Changer l’icône…'))
      expect(overlays).toEqual([{ panel: 'foldericon', folderId: id }])
      // Nothing is changed by the menu itself: the sheet saves.
      expect(dispatched).toEqual([])
    }
  })

  it('is greyed out in a private window, which opens no such sheet', () => {
    const { items } = menu({ kind: 'folder', id: f.folder }, f.state, WITH_HEADERS, true)
    expect(find(items, 'Changer l’icône…').enabled).toBe(false)
  })
})

describe('the place of a folder in the list', () => {
  const f = fixture()

  it('offers to put a root folder at the bottom of the list, and the dispatch is the action that does it', () => {
    const { items, dispatched } = menu({ kind: 'folder', id: f.folder }, f.state)
    const entry = find(items, 'Mettre en bas de la liste')
    expect(names(items)).not.toContain('Mettre en haut de la liste')
    press(entry)
    expect(dispatched).toEqual([{ type: 'folder/bottom', id: f.folder, bottom: true }])
  })

  it('offers the way back once it is there: "Mettre en haut de la liste"', () => {
    const down = run(f.state, { type: 'folder/bottom', id: f.folder, bottom: true })
    const { items, dispatched } = menu({ kind: 'folder', id: f.folder }, down)
    expect(names(items)).not.toContain('Mettre en bas de la liste')
    press(find(items, 'Mettre en haut de la liste'))
    expect(dispatched).toEqual([{ type: 'folder/bottom', id: f.folder, bottom: false }])
  })

  it('offers the start of Today, from the top and from the bottom, and the dispatch puts the folder first among the ones there', () => {
    for (const state of [f.state, run(f.state, { type: 'folder/bottom', id: f.folder, bottom: true })]) {
      const { items, dispatched } = menu({ kind: 'folder', id: f.folder }, state)
      press(find(items, 'Mettre au début d’Aujourd’hui'))
      expect(dispatched).toEqual([{ type: 'folder/move', id: f.folder, parentId: null, toIndex: 0, side: 'today-start' }])
    }
  })

  it('offers, at the start of Today, the two other places: the top of the list and its bottom', () => {
    const start = run(f.state, { type: 'folder/move', id: f.folder, parentId: null, toIndex: 0, side: 'today-start' })
    const { items } = menu({ kind: 'folder', id: f.folder }, start)
    const labels = names(items)
    expect(labels).not.toContain('Mettre au début d’Aujourd’hui')
    const up = menu({ kind: 'folder', id: f.folder }, start)
    press(find(up.items, 'Mettre en haut de la liste'))
    expect(up.dispatched).toEqual([{ type: 'folder/bottom', id: f.folder, bottom: false }])
    const down = menu({ kind: 'folder', id: f.folder }, start)
    press(find(down.items, 'Mettre en bas de la liste'))
    expect(down.dispatched).toEqual([{ type: 'folder/bottom', id: f.folder, bottom: true }])
  })

  it('offers neither for a folder inside another one: it is placed with its parent', () => {
    const nested = run(f.state, { type: 'folder/create', name: 'Dedans', parentId: f.folder })
    const child = nested.folders.find((folder) => folder.name === 'Dedans')!
    const labels = names(menu({ kind: 'folder', id: child.id }, nested).items)
    expect(labels).not.toContain('Mettre en bas de la liste')
    expect(labels).not.toContain('Mettre en haut de la liste')
    expect(labels).not.toContain('Mettre au début d’Aujourd’hui')
    expect(labels).toContain('Dupliquer')
  })

  it('gives the entries the icon of the table (an arrow down, an arrow up)', () => {
    const down = run(f.state, { type: 'folder/bottom', id: f.folder, bottom: true })
    const pictures = new Set<string>([...Object.values(MENU_ICON_PNG), ...Object.values(MENU_ICON_RED_PNG)])
    for (const [state, label] of [[f.state, 'Mettre en bas de la liste'], [down, 'Mettre en haut de la liste'], [f.state, 'Mettre au début d’Aujourd’hui']] as const) {
      const entry = find(menu({ kind: 'folder', id: f.folder }, state).items, label)
      expect(pictures.has(entry.icon!.png), label).toBe(true)
    }
  })
})

describe('the shortcuts shown at the right of an entry', () => {
  const f = fixture()

  it('are the user’s own, and appear only on the entries of the tab on screen: they act on that tab', () => {
    const onScreen = find(menu({ kind: 'tab', id: f.a }, f.state).items, 'Épingler')
    expect(onScreen.accelerator).toBe('CmdOrCtrl+D')
    expect(onScreen.registerAccelerator).toBe(false)
    const elsewhere = find(menu({ kind: 'tab', id: f.b }, f.state).items, 'Épingler')
    expect(elsewhere.accelerator).toBeUndefined()
    // The user's own shortcut, or none when it was taken away.
    const own = run(f.state, { type: 'settings/update', patch: { keyBindings: { pin: 'Ctrl+Alt+P', closeTab: '' } } })
    const items = menu({ kind: 'tab', id: f.a }, own).items
    expect(find(items, 'Épingler').accelerator).toBe('Ctrl+Alt+P')
    expect(find(items, 'Fermer l’onglet').accelerator).toBeUndefined()
  })

  it('on a space: only on the space on screen, except "Gérer les espaces…" which is not about one space', () => {
    const shown = menu({ kind: 'space', id: f.space }, f.state).items
    expect(find(shown, 'Fermer les onglets d’Aujourd’hui').accelerator).toBe('CmdOrCtrl+Shift+K')
    const away = menu({ kind: 'space', id: f.other }, f.state).items
    expect(find(away, 'Fermer les onglets d’Aujourd’hui').accelerator).toBeUndefined()
    expect(find(away, 'Mettre l’espace de côté…').accelerator).toBeUndefined()
    const bound = run(f.state, { type: 'settings/update', patch: { keyBindings: { manageSpaces: 'CmdOrCtrl+Alt+M' } } })
    expect(find(menu({ kind: 'space', id: f.other }, bound).items, 'Gérer les espaces…').accelerator).toBe('CmdOrCtrl+Alt+M')
  })
})

describe('the spaces the menus list', () => {
  it('show a space that wears coloured letters by its letters, not by the emoji it keeps for later', () => {
    const f = fixture()
    const state = run(f.state, { type: 'space/update', id: f.other, patch: { iconLetter: 'ac', iconKind: 'letter' } })
    const moveTo = find(menu({ kind: 'tab', id: f.a }, state).items, 'Déplacer vers l’espace')
    expect((moveTo.submenu as Item[]).map((entry) => entry.label)).toEqual(['AC Autre'])
    const favoriteMove = find(menu({ kind: 'favorite', id: f.favorite }, state).items, 'Déplacer vers l’espace')
    expect((favoriteMove.submenu as Item[]).map((entry) => entry.label)).toContain('AC Autre')
  })

  it('still show the emoji of a space that wears its emoji', () => {
    const f = fixture()
    const moveTo = find(menu({ kind: 'tab', id: f.a }, f.state).items, 'Déplacer vers l’espace')
    expect((moveTo.submenu as Item[]).map((entry) => entry.label)).toEqual(['🎨 Autre'])
  })
})

describe('moving a tab to a space of another profile', () => {
  it('says first that a call under way will be cut when the page is live, and moves nothing on Annuler', () => {
    let s = run(createInitialState(ctx), { type: 'space/create', name: 'Work', emoji: '💼', hue: 200, profileName: 'Travail' })
    const work = s.spaces.find((space) => space.name === 'Work')!.id
    s = run(s, { type: 'tab/open', url: 'https://meet.fr/', spaceId: s.spaces[0]!.id, background: true })
    const meet = s.tabs.find((tab) => tab.url === 'https://meet.fr/')!.id
    const store = { get: () => s } as never
    for (const live of [false, true]) {
      const { browser, dispatched } = fakeBrowser()
      ;(browser as unknown as Record<string, unknown>).hasLivePage = (ids: string[]) => live && ids.includes(meet)
      boxes.length = 0
      moveTabsToSpace(browser, store, {} as never, [meet], work)
      expect((boxes[0] as { message: string }).message === t('tabtransfer.page-rechargee-appel-coupe')).toBe(live)
      expect(dispatched).toEqual([])
    }
  })
})

describe('the reordering entries of the menus', () => {
  it('a tab at the top of its Today tabs cannot go up; the one under it goes down by a click, one place (tab/move)', () => {
    const f = fixture()
    const today = f.state.tabs.filter((t) => t.spaceId === f.space && !t.pinned && t.favoriteId === undefined).map((t) => t.id)
    // The child of the first tab cannot go above its parent: the second root of the list is the one that moves.
    const [top, , second] = today as [string, string, string]
    expect(find(menu({ kind: 'tab', id: top }, f.state).items, 'Déplacer vers le haut').enabled).toBe(false)
    const built = menu({ kind: 'tab', id: second }, f.state)
    expect(find(built.items, 'Déplacer vers le haut').enabled).not.toBe(false)
    press(find(built.items, 'Déplacer vers le bas'))
    expect(built.dispatched).toHaveLength(1)
    const after = run(f.state, ...built.dispatched)
    const order = after.tabs.filter((t) => t.spaceId === f.space && !t.pinned && t.favoriteId === undefined).map((t) => t.id)
    expect(order.indexOf(second)).toBe(today.indexOf(second) + 1)
  })
})

describe('"Déplacer vers la fenêtre" (a tab sent to another window)', () => {
  const f = fixture()
  const windows = [
    { id: 'window-1', label: 'Fenêtre 2', title: 'Courrier' },
    { id: 'window-2', label: 'Travail' }
  ]

  it('lists the other windows by the names the browser gives them, what they show under it, then a new window, in « Plus »', () => {
    const { items } = menu({ kind: 'tab', id: f.b }, f.state, WITH_HEADERS, false, windows)
    const moveTo = find(plusOf(items), 'Déplacer vers la fenêtre')
    const sub = moveTo.submenu as Item[]
    expect(sub.map((entry) => entry.type ?? entry.label)).toEqual(['Fenêtre 2', 'Travail', 'separator', 'Nouvelle fenêtre'])
    expect(sub[0]!.sublabel).toBe('Courrier')
    expect(sub[1]!.sublabel).toBeUndefined()
  })

  it('sends the tab to the window picked, or to a new one; nothing is dispatched by the menu itself', () => {
    const built = menu({ kind: 'tab', id: f.a }, f.state, WITH_HEADERS, false, windows)
    const sub = find(built.items, 'Déplacer vers la fenêtre').submenu as Item[]
    press(find(sub, 'Travail'))
    press(find(sub, 'Nouvelle fenêtre'))
    expect(built.sent).toEqual([
      [f.a, 'window-2'],
      [f.a, 'new']
    ])
    expect(built.dispatched).toEqual([])
  })

  it('offers only a new window when no other window is open, with no divider before it', () => {
    const sub = find(menu({ kind: 'tab', id: f.d }, f.state).items, 'Déplacer vers la fenêtre').submenu as Item[]
    expect(sub.map((entry) => entry.type ?? entry.label)).toEqual(['Nouvelle fenêtre'])
  })

  it('is not in the menu of a tab of a private window: its tabs do not leave it', () => {
    const labels = flat(menu({ kind: 'tab', id: f.a }, f.state, WITH_HEADERS, true, windows).items)
    expect(labels).not.toContain('Déplacer vers la fenêtre')
    expect(labels).not.toContain('  Nouvelle fenêtre')
  })
})

describe('the shortcuts of "Déplacer vers le haut / le bas" in the menu of a tab', () => {
  const f = fixture()

  it('are ⌥⇧⌘↑ and ⌥⇧⌘↓ on the tab on screen, the user’s own when changed, and none on another tab', () => {
    const shown = menu({ kind: 'tab', id: f.a }, f.state).items
    expect(find(shown, 'Déplacer vers le haut').accelerator).toBe('CmdOrCtrl+Alt+Shift+Up')
    expect(find(shown, 'Déplacer vers le bas').accelerator).toBe('CmdOrCtrl+Alt+Shift+Down')
    expect(find(shown, 'Déplacer vers le bas').registerAccelerator).toBe(false)
    expect(find(menu({ kind: 'tab', id: f.b }, f.state).items, 'Déplacer vers le haut').accelerator).toBeUndefined()
    const own = run(f.state, { type: 'settings/update', patch: { keyBindings: { moveTabUp: 'Ctrl+Alt+Up', moveTabDown: '' } } })
    const items = menu({ kind: 'tab', id: f.a }, own).items
    expect(find(items, 'Déplacer vers le haut').accelerator).toBe('Ctrl+Alt+Up')
    expect(find(items, 'Déplacer vers le bas').accelerator).toBeUndefined()
  })
})

describe('« Barre de cette fenêtre › », in the menu of a right click on the sidebar', () => {
  const f = fixture()
  /** The menu of the space as a right click on the sidebar opens it, for a window whose own choice is `own`, with the setting's side `newWindowsRight`. */
  function sidebarMenu(own: Record<string, unknown>, options: { newWindowsRight?: boolean; hidden?: boolean; priv?: boolean; sidebar?: boolean } = {}) {
    const changes: unknown[] = []
    const state = run(f.state, { type: 'settings/update', patch: { sidebarRight: options.newWindowsRight === true, sidebarVisible: options.hidden !== true } })
    const { browser } = fakeBrowser(options.priv === true, [], { windowSidebar: () => own, changeWindowSidebar: (change: unknown) => void changes.push(change) })
    const target = options.sidebar === false ? { kind: 'space' as const, id: f.space } : { kind: 'space' as const, id: f.space, sidebar: true as const }
    const items = menuItems(target, browser, { get: () => state } as never, {} as never, WITH_HEADERS) as Item[]
    return { items, changes }
  }
  /** The entries of the submenu « Barre de cette fenêtre ›»: the dock, the two sides and the side of new windows. */
  const bar = (items: Item[]): Item[] => find(items, 'Barre de cette fenêtre').submenu as Item[]
  const ticks = (items: Item[]) => bar(items).filter((i) => i.type === 'checkbox').map((i) => [i.label, i.checked])

  it('is one entry of the first level of the space, with the dock, the two sides and the side of new windows in its submenu', () => {
    const { items } = sidebarMenu({})
    expect(top(items)).toContain('Barre de cette fenêtre')
    expect(flat(bar(items))).toEqual(['Replier la barre (icônes seules)', 'À gauche', 'À droite', 'Comme les nouvelles fenêtres'])
  })

  it('is not in the menu of a space opened elsewhere (its icon in the footer, the header): the sidebar was not what was clicked', () => {
    expect(top(sidebarMenu({}, { sidebar: false }).items)).not.toContain('Barre de cette fenêtre')
  })

  it('ticks the side on screen, and « Comme les nouvelles fenêtres » while the window follows the setting', () => {
    expect(ticks(sidebarMenu({}).items)).toEqual([['À gauche', true], ['À droite', false], ['Comme les nouvelles fenêtres', true]])
    expect(ticks(sidebarMenu({}, { newWindowsRight: true }).items)).toEqual([['À gauche', false], ['À droite', true], ['Comme les nouvelles fenêtres', true]])
    expect(ticks(sidebarMenu({ side: 'right' }).items)).toEqual([['À gauche', false], ['À droite', true], ['Comme les nouvelles fenêtres', false]])
    expect(ticks(sidebarMenu({ side: 'left' }, { newWindowsRight: true }).items)).toEqual([['À gauche', true], ['À droite', false], ['Comme les nouvelles fenêtres', false]])
  })

  it('offers to give the full sidebar back from the column, with the keys of ⌃⌘S shown and not registered twice', () => {
    const docked = bar(sidebarMenu({ docked: true }).items)[0]!
    expect(docked.label).toBe('Déplier la barre')
    expect(docked).toMatchObject({ accelerator: 'Ctrl+CmdOrCtrl+S', registerAccelerator: false })
    // A hidden sidebar shows no column: the entry docks it (and the window shows it).
    expect(bar(sidebarMenu({ docked: true }, { hidden: true }).items)[0]!.label).toBe('Replier la barre (icônes seules)')
  })

  it('changes this window only, through its browser', () => {
    const { items, changes } = sidebarMenu({})
    const block = bar(items)
    for (const label of ['Replier la barre (icônes seules)', 'À droite', 'À gauche', 'Comme les nouvelles fenêtres']) press(find(block, label))
    expect(changes).toEqual([{ op: 'dock', docked: true }, { op: 'side', side: 'right' }, { op: 'side', side: 'left' }, { op: 'side', side: null }])
    const undock = sidebarMenu({ docked: true })
    press(find(bar(undock.items), 'Déplier la barre'))
    expect(undock.changes).toEqual([{ op: 'dock', docked: false }])
  })

  it('is all a private window offers on its sidebar (it has no space menu), and nothing elsewhere', () => {
    const { items } = sidebarMenu({}, { priv: true })
    expect(top(items)).toEqual(['Barre de cette fenêtre'])
    expect(sidebarMenu({}, { priv: true, sidebar: false }).items).toEqual([])
  })
})

// The window may refuse to open the tab a favourite asks for (its space is locked, say): the state then holds the same tabs as before, and its
// last tab is one of the user's. The entry then does nothing more: no split view with that tab, and the tile is not traded for it.
describe('a favourite whose tab is not opened', () => {
  const f = fixture()
  const FAV = 'https://fav.example.org/'

  /** The menu of the favourite on a window that runs the actions for real (`refuses`: the ones it drops, as a lock does). */
  function live(start: SidebarState, refuses: (action: Action) => boolean = () => false) {
    let state = start
    const dispatched: Action[] = []
    const { browser } = fakeBrowser(false, [], {
      dispatch: (action: Action) => {
        dispatched.push(action)
        if (!refuses(action)) state = run(state, action)
      }
    })
    const items = menuItems({ kind: 'favorite', id: f.favorite }, browser, { get: () => state } as never, {} as never, WITH_HEADERS) as Item[]
    return { items, dispatched, state: () => state }
  }
  const moveToOther = (items: Item[]): Item => find(find(items, 'Déplacer vers l’espace').submenu as Item[], '🎨 Autre')

  it('« Ouvrir en vue scindée » pairs the tab on screen with the tab of the favourite when it opens', () => {
    const m = live(f.state)
    press(find(m.items, t('ctx.ouvrir-en-vue-scindee')))
    const opened = m.state().tabs.at(-1)!
    expect(opened.url).toBe(FAV)
    expect(m.dispatched.at(-1)).toEqual({ type: 'split/create', tabId: f.a, withTabId: opened.id })
  })

  it('« Ouvrir en vue scindée » pairs nothing when the tab is refused: the last tab of the list is not taken in its place', () => {
    const m = live(f.state, (action) => action.type === 'tab/open')
    press(find(m.items, t('ctx.ouvrir-en-vue-scindee')))
    expect(m.state().tabs).toBe(f.state.tabs)
    expect(m.dispatched.map((a) => a.type)).toEqual(['tab/open'])
  })

  it('« Déplacer vers » an other space makes the tile a pinned tab of that space', () => {
    const m = live(f.state)
    press(moveToOther(m.items))
    const made = m.state().tabs.find((tab) => tab.url === FAV)!
    expect(made).toMatchObject({ spaceId: f.other, pinned: true })
    expect(m.state().favorites).toEqual([])
  })

  it('« Déplacer vers » keeps the tile when the tab is refused, even with a tab already at its address last in the list', () => {
    // The tab a look at the last tab of the state would have mistaken for the new one: same address, already there, not pinned.
    const withSame = run(f.state, { type: 'tab/open', url: FAV, background: true })
    const same = withSame.tabs.at(-1)!
    const m = live(withSame, (action) => action.type === 'tab/open')
    press(moveToOther(m.items))
    expect(m.dispatched.map((a) => a.type)).toEqual(['tab/open'])
    expect(m.state().favorites.map((favorite) => favorite.id)).toEqual([f.favorite])
    expect(m.state().tabs.find((tab) => tab.id === same.id)).toMatchObject({ pinned: false })
  })
})

describe('« Fermer l’onglet » and the count of a space that is deleted', () => {
  const f = fixture()

  it('archives a Today tab, so that « Rouvrir le dernier onglet fermé » brings it back; a pinned tab is put back to sleep', () => {
    const today = menu({ kind: 'tab', id: f.a }, f.state)
    press(find(today.items, 'Fermer l’onglet'))
    expect(today.dispatched).toEqual([{ type: 'tab/archive', id: f.a }])
    // The reducer then has the tab in the archive, where « Rouvrir » looks.
    expect(run(f.state, ...today.dispatched).archive.map((entry) => entry.id)).toContain(f.a)

    const pinned = menu({ kind: 'tab', id: f.d }, f.state)
    press(find(pinned.items, 'Fermer l’onglet'))
    expect(pinned.dispatched).toEqual([{ type: 'tab/close', id: f.d }])
  })

  it('closes a selection in one go, so that one « Annuler » brings back its Today tabs; a pinned one is put back to sleep', () => {
    const selection = menu({ kind: 'tab', id: f.a, selection: [f.a, f.c, f.d] }, f.state)
    press(find(selection.items, 'Fermer 3 onglets'))
    expect(selection.dispatched).toEqual([{ type: 'tab/close', id: f.d }, { type: 'tabs/archive-many', ids: [f.a, f.c] }])
  })

  it('counts, before a space is deleted, the tabs the other windows have in it (windows with tabs of their own)', () => {
    const independent = run(f.state, { type: 'settings/update', patch: { independentWindows: true } })
    const inSpace = independent.tabs.filter((tab) => tab.spaceId === f.space).length
    // This window lists every tab of the space but one, which belongs to another window.
    const view = { ...independent, tabs: independent.tabs.filter((tab) => tab.id !== f.a) }
    const shared = { ...independent, tabs: independent.tabs.map((tab) => (tab.id === f.a ? { ...tab, windowKey: 'window-1' } : tab)) }
    const { browser } = fakeBrowser()
    const items = menuItems({ kind: 'space', id: f.space }, browser, { get: () => view, root: () => ({ get: () => shared }) } as never, {} as never, WITH_HEADERS) as Item[]
    boxes.length = 0
    press(find(items, 'Supprimer l’espace…'))
    expect((boxes[0] as { detail: string }).detail).toBe(frenchSpaces(`${inSpace} onglets seront fermés. Cette action est définitive.`))
  })
})

describe('the menu of a locked space', () => {
  afterEach(() => setLockService(null))

  it('greys out « Nouveau dossier », which would land in the locked space, and says why under the pointer', () => {
    const f = fixture()
    const free = find(blockOf(menu({ kind: 'space', id: f.space }, f.state).items, 'Organiser'), 'Nouveau dossier')
    expect(free.enabled).not.toBe(false)
    expect(free.toolTip).toBeUndefined()

    setLockService({ isSpaceLocked: (id: string) => id === f.space, lockedSpaces: () => [f.space], isActive: () => true } as never)
    const locked = menu({ kind: 'space', id: f.space }, f.state)
    expect(find(blockOf(locked.items, 'Organiser'), 'Nouveau dossier')).toMatchObject({ enabled: false, toolTip: t('lock.deverrouillez-l-espace-d-abord') })
    // The entries the lock already greyed out say the same.
    expect(find(blockOf(locked.items, 'Personnaliser'), 'Personnaliser l’espace…')).toMatchObject({ enabled: false, toolTip: t('lock.deverrouillez-l-espace-d-abord') })
    // The other space is not locked: a folder can still be made in it.
    expect(find(blockOf(menu({ kind: 'space', id: f.other }, f.state).items, 'Organiser'), 'Nouveau dossier').enabled).not.toBe(false)
  })
})

describe('the work views in the menus', () => {
  const saveLabel = 'Enregistrer comme vue de travail…'

  it('the menu of a split view offers to save it as a work view, which opens its sheet', () => {
    const f = fixture()
    const { items, overlays } = menu({ kind: 'split', id: f.b }, f.state)
    const entry = find(blockOf(items, 'Organiser'), saveLabel)
    expect(entry.enabled).not.toBe(false)
    press(entry)
    expect(overlays).toEqual([{ panel: 'workview', splitId: f.state.splits[0]!.id }])
  })

  it('the menu of a tab of a split view offers it too, in the block Ouvrir, where a person looks for it, and opens the same sheet', () => {
    const f = fixture()
    const { items, overlays } = menu({ kind: 'tab', id: f.b }, f.state)
    const entry = find(blockOf(items, 'Ouvrir'), saveLabel)
    expect(entry.enabled).not.toBe(false)
    press(entry)
    expect(overlays).toEqual([{ panel: 'workview', splitId: f.state.splits[0]!.id }])
  })

  it('the menu of a tab that is in no split view does not offer it, and it is greyed out, with the reason, when a page of the split view could not be opened again', () => {
    const f = fixture()
    expect(flat(menu({ kind: 'tab', id: f.a }, f.state).items)).not.toContain(saveLabel)
    const blank = run(f.state, { type: 'tab/update', id: f.c, patch: { url: 'about:blank' } })
    expect(find(menu({ kind: 'tab', id: f.b }, blank).items, saveLabel)).toMatchObject({ enabled: false, toolTip: t('work-view.page-impossible-a-garder'), sublabel: t('work-view.page-impossible-a-garder') })
  })

  it('the menu of a tab has no entry with the function off, nor in a private window', () => {
    const f = fixture()
    const off = run(f.state, { type: 'settings/update', patch: { workViewsEnabled: false } })
    expect(flat(menu({ kind: 'tab', id: f.b }, off).items)).not.toContain(saveLabel)
    expect(flat(menu({ kind: 'tab', id: f.b }, f.state, WITH_HEADERS, true).items)).not.toContain(saveLabel)
  })

  it('greys the entry out, with the reason, for a split view with a page a view could not open again', () => {
    const f = fixture()
    const blank = run(f.state, { type: 'tab/update', id: f.c, patch: { url: 'about:blank' } })
    expect(find(menu({ kind: 'split', id: f.b }, blank).items, saveLabel)).toMatchObject({ enabled: false, toolTip: t('work-view.page-impossible-a-garder'), sublabel: t('work-view.page-impossible-a-garder') })
  })

  it('has no entry with the function off, nor in a private window', () => {
    const f = fixture()
    const off = run(f.state, { type: 'settings/update', patch: { workViewsEnabled: false } })
    expect(flat(menu({ kind: 'split', id: f.b }, off).items)).not.toContain(saveLabel)
    expect(flat(menu({ kind: 'split', id: f.b }, f.state, WITH_HEADERS, true).items)).not.toContain(saveLabel)
  })

  it('the menu of a tile opens, edits, saves what is shown, goes back to the addresses, moves and removes the view, in blocks, the removal last', () => {
    const f = fixture()
    const state = run(f.state, { type: 'view/save', splitId: f.state.splits[0]!.id, name: 'Matin' })
    const view = state.workViews[0]!
    const { items, dispatched, overlays } = menu({ kind: 'workview', id: view.id, anchor: { x: 1, y: 2, width: 70, height: 47 } }, state)
    expect(titles(items)).toEqual(['Ouvrir', 'Personnaliser', 'Organiser', 'Retirer'])
    expect(flat(items)).toEqual(['Ouvrir', 'Ouvrir dans une nouvelle fenêtre', 'Modifier…', 'Enregistrer ce qui est affiché', 'Revenir aux adresses enregistrées', 'Déplacer vers le haut', 'Déplacer vers le bas', 'Retirer la vue de travail'])
    // « Ouvrir » is also the title of the first block: the entry is the one inside it.
    press(find(blockOf(items, 'Ouvrir'), 'Ouvrir'))
    press(find(items, 'Retirer la vue de travail'))
    expect(dispatched).toEqual([{ type: 'view/open', id: view.id, spaceId: state.activeSpaceId }, { type: 'view/remove', id: view.id }])
    press(find(items, 'Modifier…'))
    expect(overlays).toEqual([{ panel: 'workview', viewId: view.id, full: true, anchor: { x: 1, y: 2, width: 70, height: 47 } }])
    // The removal is red; the reordering has nowhere to go with one view.
    expect(find(items, 'Retirer la vue de travail').icon?.png).toBe(MENU_ICON_RED_PNG.trash)
    expect(find(items, 'Déplacer vers le haut').enabled).toBe(false)
  })

  it('greys out what works on the split view of the view while the space shown has none open', () => {
    const f = fixture()
    const saved = run(f.state, { type: 'view/save', splitId: f.state.splits[0]!.id, name: 'Matin' })
    const elsewhere = run(saved, { type: 'space/select', id: f.other })
    const { items } = menu({ kind: 'workview', id: saved.workViews[0]!.id }, elsewhere)
    expect(find(items, 'Enregistrer ce qui est affiché').enabled).toBe(false)
    expect(find(items, 'Revenir aux adresses enregistrées').enabled).toBe(false)
  })

  it('is empty in a private window and with the function off', () => {
    const f = fixture()
    const saved = run(f.state, { type: 'view/save', splitId: f.state.splits[0]!.id, name: 'Matin' })
    const id = saved.workViews[0]!.id
    expect(menu({ kind: 'workview', id }, saved, WITH_HEADERS, true).items).toEqual([])
    expect(menu({ kind: 'workview', id }, run(saved, { type: 'settings/update', patch: { workViewsEnabled: false } })).items).toEqual([])
  })
})

describe('the sound entry of a favourite', () => {
  const f = fixture()
  // The favourite opened in the two spaces (one page each), and the tab on screen back to what it was.
  const opened = run(f.state, { type: 'favorite/open', id: f.favorite }, { type: 'favorite/open', id: f.favorite, spaceId: f.other })
  const pages = opened.tabs.filter((tab) => tab.favoriteId === f.favorite).map((tab) => tab.id)

  /** `live`: the pages awake; `muted`: those whose sound is cut; `silent`: those that make no sound (the others play). */
  function sound(live: string[], muted: string[] = [], silent: string[] = []) {
    const toggled: string[] = []
    const tabs = Object.fromEntries(live.map((id) => [id, { muted: muted.includes(id), audible: !muted.includes(id) && !silent.includes(id) }]))
    const { browser } = fakeBrowser(false, [], {
      livePageIds: () => live,
      snapshot: () => ({ runtime: { tabs }, extensions: [], downloads: [] }),
      toggleMute: (id: string) => void toggled.push(id)
    })
    const items = menuItems({ kind: 'favorite', id: f.favorite }, browser, { get: () => opened } as never, {} as never, WITH_HEADERS) as Item[]
    return { items, toggled }
  }

  it('is not there while the favourite has no live page (never opened, or asleep), whatever else plays: it is hidden, not greyed (MENUS.md, rule 3)', () => {
    expect(pages).toHaveLength(2)
    expect(flat(sound([f.a]).items)).not.toContain('Couper le son')
  })

  it('is not there either while its pages make no sound, and is back once one plays', () => {
    expect(flat(sound(pages, [], pages).items)).not.toContain('Couper le son')
    expect(flat(sound(pages, [], [pages[0]!]).items)).toContain('Couper le son')
  })

  it('mutes the live pages of the favourite, and no other tab', () => {
    const m = sound([f.a, ...pages])
    const entry = find(m.items, 'Couper le son')
    expect(entry.enabled).not.toBe(false)
    press(entry)
    expect(m.toggled).toEqual(pages)
  })

  it('leaves a page already muted as it is: the entry mutes while one page still has its sound', () => {
    const m = sound(pages, [pages[0]!])
    press(find(m.items, 'Couper le son'))
    expect(m.toggled).toEqual([pages[1]])
  })

  it('gives the sound back once every live page of the favourite is muted', () => {
    const m = sound([pages[0]!], pages)
    const entry = find(m.items, 'Réactiver le son')
    expect(entry.enabled).not.toBe(false)
    press(entry)
    expect(m.toggled).toEqual([pages[0]])
  })
})

// The bar of a pane of a split view is 28 px with « Agrandir », « Plus » and « Fermer » (SPEC § 18.5): every other control its strip had is in this menu, for
// the pane that has the focus. Nothing was taken away.
describe('the menu « Plus » of the bar of a pane', () => {
  const ANCHOR = { x: 400, y: 12, width: 22, height: 22 }
  /** The fixture with the pane b on screen (the bar selects its pane before it asks for the menu). */
  const focusedOnB = () => {
    const f = fixture()
    return { f, state: run(f.state, { type: 'tab/select', id: f.b }) }
  }
  const facts = (over: Record<string, unknown> = {}) => ({ menuFacts: () => ({ canGoBack: true, canGoForward: false, loading: false, finding: false, sound: 'silent', ...over }) })

  it('offers the page and its tools first, for the focused pane, before the blocks of the split view', () => {
    const { f, state } = focusedOnB()
    expect(titles(menu({ kind: 'split', id: f.b, anchor: ANCHOR }, state).items)).toEqual(['Page', 'Outils de la page', 'Ouvrir', 'Organiser', 'Retirer'])
  })

  it('has back, forward, reload and the address, greyed where the page cannot go', () => {
    const { f, state } = focusedOnB()
    const page = blockOf(menu({ kind: 'split', id: f.b }, state, WITH_HEADERS, false, [], facts()).items, 'Page')
    expect(page.map((i) => i.label)).toEqual(['Page précédente', 'Page suivante', 'Actualiser la page', 'Modifier l’adresse…'])
    expect(find(page, 'Page précédente').enabled).toBe(true)
    expect(find(page, 'Page suivante').enabled).toBe(false)
    // While the page loads, « Actualiser » is « Arrêter le chargement », as the button was.
    expect(blockOf(menu({ kind: 'split', id: f.b }, state, WITH_HEADERS, false, [], facts({ loading: true })).items, 'Page').map((i) => i.label)).toContain('Arrêter le chargement')
  })

  it('lists the pages behind Back and Forward, as a long press on the buttons did, and none when there is none', () => {
    const { f, state } = focusedOnB()
    const went: number[] = []
    const behind = { navigationHistory: (id: string) => (id === 'back' ? [{ index: 0, title: 'Accueil', url: 'https://b.example/' }] : []), goToHistoryIndex: (index: number) => void went.push(index) }
    const page = blockOf(menu({ kind: 'split', id: f.b }, state, WITH_HEADERS, false, [], { ...facts(), ...behind }).items, 'Page')
    expect(flat(page)).toContain('Pages précédentes')
    expect(flat(page)).not.toContain('Pages suivantes')
    press((find(page, 'Pages précédentes').submenu as Item[])[0]!)
    expect(went).toEqual([0])
  })

  it('runs each entry on the pane: the navigation, and the address opened in the command bar', () => {
    const { f, state } = focusedOnB()
    const navs: string[] = []
    const { items, overlays } = menu({ kind: 'split', id: f.b }, state, WITH_HEADERS, false, [], { ...facts(), nav: (command: string) => void navs.push(command) })
    for (const label of ['Page précédente', 'Actualiser la page', 'Modifier l’adresse…']) press(find(blockOf(items, 'Page'), label))
    expect(navs).toEqual(['back', 'reload'])
    const tab = state.tabs.find((candidate) => candidate.id === f.b)!
    expect(overlays).toEqual([{ panel: 'commandbar', mode: 'current', initial: tab.url }])
  })

  it('has the tools the focused strip carried: annotate, the notes, the contrast, the site, the extensions', () => {
    const { f, state } = focusedOnB()
    const extensions = [{ id: 'e1', name: 'Bloqueur', profileId: state.spaces[0]!.profileId }, { id: 'e2', name: 'Autre profil', profileId: 'elsewhere' }]
    const activated: string[] = []
    const { items, overlays } = menu({ kind: 'split', id: f.b }, state, WITH_HEADERS, false, [], { snapshot: () => ({ extensions }), activateExtension: (id: string) => Promise.resolve(void activated.push(id)) })
    const tools = blockOf(items, 'Outils de la page')
    expect(flat(tools)).toEqual(['Annoter cette page', 'Toutes les notes', 'Contraste de la page pour ce site', '  Original', '  Sombre', '  Clair', 'Infos et réglages du site', 'Extensions', '  Bloqueur', '  Gérer les extensions…'])
    annotated.length = 0
    press(find(tools, 'Annoter cette page'))
    expect(annotated).toEqual(['window:1'])
    press(find(tools, 'Toutes les notes'))
    press(find(tools, 'Infos et réglages du site'))
    press(find(find(tools, 'Extensions').submenu as Item[], 'Bloqueur'))
    expect(overlays).toEqual([{ panel: 'notes', scope: 'all' }, { panel: 'site' }])
    expect(activated).toEqual(['e1'])
  })

  it('has the translation (hung from the button), the contrast and the zoom when the page has them', () => {
    const { f, state } = focusedOnB()
    const tab = state.tabs.find((candidate) => candidate.id === f.b)!
    const zoomed = run(state, { type: 'settings/update', patch: { showZoomIndicator: true, siteZoom: { [new URL(tab.url).hostname]: 1.25 }, readableToolbarButton: true } })
    const zooms: number[] = []
    const { items, overlays } = menu({ kind: 'split', id: f.b, anchor: ANCHOR }, zoomed, WITH_HEADERS, false, [], { ...facts({ translate: { state: 'offered', to: 'fr' } }), zoom: (step: number) => void zooms.push(step) })
    const tools = blockOf(items, 'Outils de la page')
    press(find(tools, 'Traduction de la page'))
    expect(overlays).toEqual([{ panel: 'translatepop', anchor: ANCHOR }])
    expect(find(tools, 'Contraste de la page pour ce site').submenu).toBeDefined()
    press(find(tools, frenchSpaces('Taille réelle (zoom 125 %)')))
    expect(zooms).toEqual([0])
  })

  it('offers no translation without the button it hangs from, and no extensions in a private window', () => {
    const { f, state } = focusedOnB()
    expect(flat(blockOf(menu({ kind: 'split', id: f.b }, state, WITH_HEADERS, false, [], facts({ translate: { state: 'offered', to: 'fr' } })).items, 'Outils de la page'))).not.toContain('Traduction de la page')
    expect(flat(menu({ kind: 'split', id: f.b }, state, WITH_HEADERS, true).items)).not.toContain('Extensions')
  })

  it('offers no page and no tools for a pane that has not the focus', () => {
    const f = fixture()
    expect(titles(menu({ kind: 'split', id: f.b }, f.state).items)).toEqual(['Ouvrir', 'Organiser', 'Retirer'])
  })
})

