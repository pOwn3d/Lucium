// The menu of the button « Plus d'actions » (…) of the toolbar (context-menu-toolbar.ts `moreMenuItems`, kind `toolbar`): the QR code of the page, never the capture (it stays a shortcut, a menu entry of File and a command of the bar)
// (« Retoucher ce site », « Partager » and the other page actions are tiles of the site panel). The page it acts on is the tab on screen, read here from the state of the main process.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { Channel } from '@shared/ipc'
import { effectiveAccelerator } from '@shared/keybindings'
import { platformOf } from '@shared/platform'
import { createInitialState } from '@shared/sidebar'
import type { SidebarState, TabItem } from '@shared/model'
import { fakeBrowser } from './browser-fake.test-support'
import { sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const shown: unknown[] = []
vi.mock('./context-menus', () => ({ showMenu: (target: unknown) => void shown.push(target), moveTabsToSpace: () => undefined }))
// The folder command of the menu of the Captures button: its own test is shell/context-menu-parts (here, only that the capture menu reaches it).
const asked = vi.hoisted(() => ({ folder: 0 }))
vi.mock('./context-menu-parts', () => ({ showCapturesFolder: () => void (asked.folder += 1) }))
const { moreMenuItems } = await import('./context-menu-toolbar')
const { registerIpc } = await import('./ipc')

const tab = (patch: Partial<TabItem> = {}): TabItem => ({ id: 'a', spaceId: 's', url: 'https://exemple.fr/page', title: 'Exemple', pinned: false, createdAt: 1, lastActiveAt: 2, ...patch })

function stateWith(tabs: TabItem[], settings: Partial<SidebarState['settings']> = {}): SidebarState {
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const spaceId = base.activeSpaceId
  const placed = tabs.map((t) => ({ ...t, spaceId }))
  return { ...base, tabs: placed, activeTabBySpace: { ...base.activeTabBySpace, [spaceId]: placed[0]?.id ?? '' }, settings: { ...base.settings, ...settings } }
}

/** The entries as the menu draws them: the label, whether it is greyed, and what a click asks of the browser. */
function menu(target: { kind: 'toolbar'; id: 'more' | 'capture' }, state: SidebarState, own: Record<string, unknown> = {}) {
  const opened: unknown[] = []
  const browser = fakeBrowser({ isPrivate: () => false, openOverlay: (request: unknown) => void opened.push(request), ...own }).self
  const store = { get: () => state } as never
  const items = moreMenuItems(target, browser as never, store)
  return { items, opened, labels: items.map((item) => (item.type === 'separator' ? '—' : item.label)) }
}

beforeEach(() => {
  setLanguage('fr')
})

describe('the menu « Plus d’actions » of the toolbar (SPEC § 19.9)', () => {
  it('lists the actions of a web page in a list: search, capture, annotate, rule, Tweak, share, rule, notes, split view', () => {
    const state = stateWith([tab()])
    const { labels } = menu({ kind: 'toolbar', id: 'more' }, state)
    expect(labels.filter((label) => label !== '—')).toEqual(expect.arrayContaining(['Rechercher dans la page', 'Capturer', 'Retoucher ce site', 'Toutes les notes', 'Ajouter une vue scindée']))
    expect(labels.indexOf('Rechercher dans la page')).toBeLessThan(labels.indexOf('Capturer'))
    expect(labels.indexOf('Retoucher ce site')).toBeGreaterThan(labels.indexOf('—'))
    // The arranging of the bar closes the menu, after a rule of its own.
    expect(labels.slice(-5)).toEqual(['Ajouter une vue scindée', 'Développement', 'Autres actions', '—', 'Personnaliser la barre d’outils…'])
  })

  // Guard: no entry stands out: a line of help would make « Capturer » a card among the rows of one line.
  it('draws every entry as one row, « Capturer » as the others', () => {
    const { items } = menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()]))
    expect(items.filter((item) => (item as { help?: string }).help !== undefined).map((item) => item.label)).toEqual([])
  })

  it('gives each action the icon of its own, and the capture three ways', () => {
    const { items } = menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()]))
    const byLabel = Object.fromEntries(items.map((item) => [item.label, (item as { glyph?: string }).glyph]))
    expect(byLabel['Rechercher dans la page']).toBe('search')
    expect(byLabel['Capturer']).toBe('capture')
    expect(byLabel['Retoucher ce site']).toBe('brush')
    expect(byLabel['Ajouter une vue scindée']).toBe('split')
    expect((items.find((item) => item.label === 'Capturer')!.submenu as { label: string }[]).map((entry) => entry.label).slice(0, 3)).toEqual(['Capturer une zone', 'Capturer la partie visible', 'Capturer la page entière'])
  })

  it('opens the panel of an action on the tab on screen', () => {
    const { items, opened } = menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()]))
    ;(items.find((item) => item.label === 'Rechercher dans la page')!.click as () => void)()
    ;(items.find((item) => item.label === 'Ajouter une vue scindée')!.click as () => void)()
    expect(opened).toEqual([{ panel: 'find' }, { panel: 'commandbar', mode: 'split', initial: '' }])
  })

  it('adds the QR code last while its function is on, and leaves it out otherwise; the request cannot add an entry', () => {
    expect(menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()], { qrCode: true })).labels.at(-5)).toBe('Code QR de cette page')
    expect(menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()])).labels).not.toContain('Code QR de cette page')
    expect(menu({ kind: 'toolbar', id: 'more', folded: true } as never, stateWith([tab()])).labels).toEqual(menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()])).labels)
  })

  it('draws the two rules of the list as separators, between the groups, and nowhere else', () => {
    const { items, labels } = menu({ kind: 'toolbar', id: 'more' }, stateWith([tab({ url: 'https://exemple.fr/data.json' })], { jsonFormatter: true, qrCode: true }))
    const rules = items.flatMap((item, index) => (item.type === 'separator' ? [index] : []))
    expect(rules).toHaveLength(3)
    // Each rule has an action on both sides: the groups are never empty and never run into each other.
    for (const index of rules) {
      expect(items[index - 1]?.type).not.toBe('separator')
      expect(items[index + 1]?.type).not.toBe('separator')
      expect(items[index + 1]).toBeDefined()
    }
    expect(labels.indexOf('—')).toBeGreaterThan(labels.indexOf('Capturer'))
    expect(labels[rules[0]! + 1]).toBe('Retoucher ce site')
  })

  it('opens the sheet of the toolbar from its last entry, and does not offer it in a private window, which writes no setting of its own', () => {
    const normal = menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()]))
    ;(normal.items.at(-1)!.click as () => void)()
    expect(normal.opened).toEqual([{ panel: 'toolbarlayout' }])
    expect(menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()]), { isPrivate: () => true }).labels).not.toContain('Personnaliser la barre d’outils…')
  })

  it('has nothing to act on without a tab, and no entry for an id it does not know', () => {
    expect(menu({ kind: 'toolbar', id: 'more' }, stateWith([])).items).toEqual([])
    expect(menu({ kind: 'toolbar', id: 'other' as 'more' }, stateWith([tab()])).items).toEqual([])
  })

  it('gives the submenu « Capturer » alone to the tile of the site panel', () => {
    const { labels } = menu({ kind: 'toolbar', id: 'capture' }, stateWith([tab()]))
    const whole = menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()])).items.find((item) => item.label === 'Capturer')
    expect(labels).toEqual((whole!.submenu as { label?: string; type?: string }[]).map((item) => (item.type === 'separator' ? '—' : item.label)))
    expect(labels).toHaveLength(6)
  })
})

describe('what the toolbar can give up stays in « ⋯ »', () => {
  const inside = (own: Record<string, unknown> = {}) => {
    const { items } = menu({ kind: 'toolbar', id: 'more' }, stateWith([tab()]), own)
    return items.find((item) => item.label === 'Autres actions')!.submenu as { label: string; glyph?: string; click: () => void }[]
  }

  it('draws the broom before « Vider le cache du site et actualiser », not the bin', () => {
    expect(inside().find((entry) => entry.label === 'Vider le cache du site et actualiser')!.glyph).toBe('cache-clear')
  })

  it('offers the cache, the downloads, the reader and the floating window, each with the command of its button', () => {
    const asked: unknown[] = []
    const entries = inside({ nav: (command: string) => void asked.push(command), openOverlay: (request: unknown) => void asked.push(request), toggleReader: async () => void asked.push('reader'), callEntry: () => 'move-page' })
    expect(entries.map((entry) => entry.label)).toEqual(['Vider le cache du site et actualiser', 'Téléchargements', 'Mode lecture', 'Ouvrir en fenêtre flottante'])
    for (const entry of entries) entry.click()
    expect(asked).toEqual(['purge', { panel: 'downloads' }, 'reader', 'float'])
  })
})

describe('the capture menu (design K01, K02)', () => {
  type Row = { label?: string; type?: string; glyph?: string; help?: string; foot?: boolean; enabled?: boolean; accelerator?: string; click?: () => void }
  const rows = (tabs: TabItem[], own: Record<string, unknown> = {}) => menu({ kind: 'toolbar', id: 'capture' }, stateWith(tabs), own).items as Row[]

  it('gives each action its icon, a line of help and its keys, then the folder of the captures and the line of what comes next', () => {
    const items = rows([tab()])
    // French typography puts a non-breaking space before « : » (french-typography.ts): the test reads it as a plain one.
    const plain = (text?: string) => text?.replace(/[\u00a0\u202f]/g, ' ')
    expect(items.map((item) => [item.type === 'separator' ? '—' : plain(item.label), item.glyph, plain(item.help)])).toEqual([
      ['Capturer une zone', 'capture-area', 'Choisissez un rectangle à la souris.'],
      ['Capturer la partie visible', 'capture-visible', 'Ce que vous voyez dans la fenêtre.'],
      ['Capturer la page entière', 'capture-page', 'Toute la page, de haut en bas.'],
      ['—', undefined, undefined],
      ['Ouvrir le dossier des captures', 'folder', undefined],
      ['Ensuite : copier, annoter ou enregistrer.', undefined, undefined]
    ])
    // Each action shows the key of its command. Where Ctrl+Alt is AltGr (Windows), « partie visible » and « page entière » have no default key: only the zone does.
    const keys = items.map((item) => item.accelerator).slice(0, 3)
    expect(keys).toEqual(['captureRegion', 'captureVisible', 'captureFull'].map((id) => effectiveAccelerator(id, undefined, platformOf(process.platform))))
    expect(keys[0]).toBeTruthy()
    if (process.platform === 'darwin') expect(keys.every(Boolean)).toBe(true)
    expect(items.at(-1)).toMatchObject({ foot: true, enabled: false })
  })

  it('opens the folder of the captures through the command of the Captures button', () => {
    asked.folder = 0
    rows([tab()]).find((item) => item.label === 'Ouvrir le dossier des captures')!.click!()
    expect(asked.folder).toBe(1)
  })

  it('greys out the full page on a PDF, and says why in place of its help; the two other captures stay', () => {
    const items = rows([tab({ url: 'chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/index.html?src=https%3A%2F%2Fexemple.fr%2Fa.pdf' })])
    expect(items.find((item) => item.label === 'Capturer la page entière')).toMatchObject({ enabled: false, help: 'Indisponible sur cette page (PDF).' })
    expect(items.filter((item) => item.glyph?.startsWith('capture-') && item.enabled === false)).toHaveLength(1)
  })

  it('greys out the full page when the viewer is a frame of a tab that keeps the address of the document', () => {
    const asked: string[] = []
    const items = rows([tab({ id: 'pdf', url: 'https://exemple.fr/doc.pdf' })], { showsPdf: (id: string) => (asked.push(id), true) })
    expect(items.find((item) => item.label === 'Capturer la page entière')).toMatchObject({ enabled: false, help: 'Indisponible sur cette page (PDF).' })
    expect(asked).toEqual(['pdf'])
    // An ordinary page whose address ends in .pdf but which the viewer does not draw stays capturable.
    expect(rows([tab({ url: 'https://exemple.fr/doc.pdf' })], { showsPdf: () => false }).find((item) => item.label === 'Capturer la page entière')?.enabled).not.toBe(false)
  })
})

describe('the request for that menu, at the door of the main process (ipc.ts)', () => {
  const store = { get: () => createInitialState({ now: 0, newId: () => 'x' }), subscribe: () => () => {} } as never
  registerIpc(fakeBrowser({ namesLockedTarget: () => false }).self as never, store, {} as never, new Set([1]))

  it('is answered for the kind `toolbar`, and refused without an id', () => {
    shown.length = 0
    sendFrom(1, Channel.showMenu, { kind: 'toolbar', id: 'more' })
    sendFrom(1, Channel.showMenu, { kind: 'toolbar' })
    expect(shown).toEqual([{ kind: 'toolbar', id: 'more' }])
  })
})

// The strip under local sites is off by default (UI proposals of 24 December): its four tools are here for every web page.
describe('« Développement » in the menu', () => {
  const entries = (items: { label?: unknown; submenu?: unknown }[]) => items.find((item) => item.label === 'Développement')!.submenu as { label: string; enabled?: boolean; click: () => void }[]

  it('holds the developer tools, the source, the reload without cache, the erasing sheet and the copy of the address', () => {
    const asked: unknown[] = []
    const { items, opened } = menu({ kind: 'toolbar', id: 'more' }, stateWith([tab({ url: 'http://admin:hunter2@localhost:3000/a' })]), {
      devTools: (request: unknown) => void asked.push(['devTools', request]),
      hardReload: () => void asked.push(['hardReload']),
      copyUrl: (format: string, address: string) => (asked.push(['copyUrl', format, address]), Promise.resolve()),
      dispatch: (action: unknown) => void asked.push(['dispatch', action])
    })
    const development = entries(items)
    expect(development.map((item) => item.label)).toEqual(['Outils de développement', 'Afficher la source', 'Actualiser sans le cache', 'Effacer les données du site…', 'Copier l’adresse'])
    for (const item of development) item.click()
    expect(asked).toEqual([['devTools', 'tools'], ['dispatch', { type: 'tab/open', url: 'view-source:http://admin:hunter2@localhost:3000/a' }], ['hardReload'], ['copyUrl', 'plain', 'http://localhost:3000/a']])
    // Erasing cannot be undone: the menu opens the sheet that asks, it erases nothing itself.
    expect(opened).toEqual([{ panel: 'sitedata' }])
  })

  it('is greyed on a page that is not on the web', () => {
    const development = entries(menu({ kind: 'toolbar', id: 'more' }, stateWith([tab({ url: 'file:///tmp/a.html' })])).items)
    expect(development.filter((item) => item.label !== 'Outils de développement').every((item) => item.enabled === false)).toBe(true)
  })
})
