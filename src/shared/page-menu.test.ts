// The menu of a page drawn by Lucium (page-menu.ts): twelve entries of Lucium's own at most, the rest in « Plus », the extensions and the system after them
// (SPEC § 18.8); the answer of the view checked against the menu on screen; the menu placed so that it is never cut (SPEC § 4.5).

import { describe, expect, it, vi } from 'vitest'
import { formatAcceleratorFor } from './platform'
import { assemblePageMenu, capEntries, choosableIds, editShortcut, extensionBlock, extensionIconUrl, EXTENSIONS_INLINE_MAX, EXTENSIONS_MENU_ID, isMenuClose, limitDepth, MENU_GLYPHS, MENU_ICON_URL_MAX, menuIconUrl, MORE_MENU_ID, PAGE_MENU_LIMIT, parseMenuChoice, placeMenu, placeSubmenu, scrollArrows, splitShortcut, tidySeparators, toDrawnEntries, type DrawnEntry, type MenuSource } from './page-menu'

const item = (n: number): DrawnEntry => ({ id: `i${n}`, label: `Entry ${n}` })
const sep = (id: string): DrawnEntry => ({ id, type: 'separator' })
const labels = (entries: readonly DrawnEntry[]): Array<string | undefined> => entries.map((entry) => (entry.type === 'separator' ? '──' : entry.label))

function drawn(sources: MenuSource[]): { entries: DrawnEntry[]; actions: Map<string, () => void> } {
  let n = 0
  const actions = new Map<string, () => void>()
  return { entries: toDrawnEntries(sources, () => `e${n++}`, actions), actions }
}

describe('tidySeparators', () => {
  it('drops a separator at either end and the second of two in a row', () => {
    expect(labels(tidySeparators([sep('a'), item(1), sep('b'), sep('c'), item(2), sep('d')]))).toEqual(['Entry 1', '──', 'Entry 2'])
  })
})

describe('toDrawnEntries', () => {
  it('gives each entry an id and keeps what choosing it does under that id', () => {
    const run = vi.fn()
    const { entries, actions } = drawn([{ label: 'Copier', run }])
    expect(entries).toEqual([{ id: 'e0', label: 'Copier' }])
    actions.get('e0')?.()
    expect(run).toHaveBeenCalledOnce()
  })

  it('keeps a greyed entry greyed, a checked entry checked, and a submenu with its own entries', () => {
    const { entries, actions } = drawn([
      { label: 'Précédent', enabled: false, run: vi.fn() },
      { label: 'Gestes', type: 'checkbox', checked: true, run: vi.fn() },
      { label: 'Résumer', submenu: [{ label: 'Court', run: vi.fn() }] }
    ])
    expect(entries[0]).toMatchObject({ label: 'Précédent', disabled: true })
    expect(entries[1]).toMatchObject({ type: 'checkbox', checked: true })
    expect(entries[2]?.submenu?.map((entry) => entry.label)).toEqual(['Court'])
    // The entry that only opens its submenu does nothing of its own.
    expect(actions.has(entries[2]!.id)).toBe(false)
    expect(actions.has(entries[2]!.submenu![0]!.id)).toBe(true)
  })

  it('drops an entry without a label and a submenu left empty: the view could not name them', () => {
    const { entries } = drawn([{ run: vi.fn() }, { label: 'Vide', submenu: [{ type: 'separator' }] }, { label: 'Gardée', run: vi.fn() }])
    expect(labels(entries)).toEqual(['Gardée'])
  })
})

describe('the title and the icon of an entry of Lucium', () => {
  it('draws a heading as a title that is no entry: it has no action and the view cannot answer it', () => {
    const run = vi.fn()
    const { entries, actions } = drawn([{ label: 'Extensions', enabled: false, heading: true, run }, { label: 'Alpha', run }])
    expect(entries[0]).toEqual({ id: 'e0', type: 'title', label: 'Extensions' })
    expect(actions.has('e0')).toBe(false)
    expect([...choosableIds(entries)]).toEqual(['e1'])
    // The title is a line of text, not a header of the system: a header stays a separator (MENUS.md, rule 2).
    expect(drawn([{ label: 'Bloc', type: 'header' }]).entries).toEqual([{ id: 'e0', type: 'separator' }])
  })

  it('keeps the name of an icon of the family it knows, and drops any other', () => {
    const { entries } = drawn([{ label: 'Réglages', glyph: 'settings', run: vi.fn() }, { label: 'Autre', glyph: '../../etc/passwd', run: vi.fn() }, { label: 'Épingler', glyph: 'pin', submenu: [{ label: 'Alpha', run: vi.fn() }] }])
    expect(entries.map((entry) => entry.icon)).toEqual(['settings', undefined, 'pin'])
    expect(MENU_GLYPHS).toEqual(['pin', 'settings', 'search', 'translate', 'capture', 'annotate', 'json', 'brush', 'share', 'document', 'split', 'qr', 'capture-area', 'capture-visible', 'capture-page', 'folder', 'pin-off', 'sun', 'sleep', 'copy', 'tab', 'reload', 'sound', 'muted', 'book', 'bookmark', 'mini-window', 'space', 'remind', 'archive', 'download', 'reader', 'cache-clear', 'code', 'trash', 'play', 'pause', 'pip', 'expand', 'link'])
  })

  it('keeps the help line of an action, and draws a line of foot as text that cannot be chosen', () => {
    const { entries, actions } = drawn([
      { label: 'Capturer la page entière', help: 'Toute la page, de haut en bas.', shortcut: '⌥⇧⌘S', run: vi.fn() },
      { label: 'Ensuite : copier, annoter ou enregistrer.', foot: true, enabled: false }
    ])
    expect(entries).toEqual([
      { id: 'e0', label: 'Capturer la page entière', help: 'Toute la page, de haut en bas.', shortcut: '⌥⇧⌘S' },
      { id: 'e1', type: 'foot', label: 'Ensuite : copier, annoter ou enregistrer.' }
    ])
    expect(choosableIds(entries)).toEqual(new Set(['e0']))
    expect(actions.has('e1')).toBe(false)
  })
})

describe('splitShortcut', () => {
  it('cuts a macOS shortcut into its symbols and its key, and any other into its words', () => {
    expect(splitShortcut('⇧⌘2')).toEqual(['⇧', '⌘', '2'])
    expect(splitShortcut('⌥⇧⌘S')).toEqual(['⌥', '⇧', '⌘', 'S'])
    expect(splitShortcut('⌘F5')).toEqual(['⌘', 'F5'])
    expect(splitShortcut('Ctrl+Maj+2')).toEqual(['Ctrl', 'Maj', '2'])
    expect(splitShortcut('Ctrl++')).toEqual(['Ctrl', '+'])
    expect(splitShortcut('')).toEqual([])
  })
})

describe('capEntries', () => {
  it(`keeps ${PAGE_MENU_LIMIT} entries and the separators between them as they are`, () => {
    const twelve = [item(1), item(2), sep('s'), ...Array.from({ length: 10 }, (_, i) => item(i + 3))]
    expect(capEntries(twelve, 'Plus')).toEqual(twelve)
  })

  it('puts the thirteenth entry and the ones after it, in their order, into « Plus » at the end', () => {
    const fifteen = [...Array.from({ length: 6 }, (_, i) => item(i + 1)), sep('s1'), ...Array.from({ length: 6 }, (_, i) => item(i + 7)), sep('s2'), item(13), item(14), item(15)]
    const capped = capEntries(fifteen, 'Plus')
    expect(capped.filter((entry) => entry.type !== 'separator' && entry.id !== MORE_MENU_ID)).toHaveLength(PAGE_MENU_LIMIT)
    const more = capped.at(-1)!
    expect(more).toMatchObject({ id: MORE_MENU_ID, label: 'Plus' })
    expect(labels(more.submenu!)).toEqual(['Entry 13', 'Entry 14', 'Entry 15'])
    // No separator is left dangling before « Plus ».
    expect(capped.at(-2)?.label).toBe('Entry 12')
  })
})

describe('capEntries, with a « Plus » the menu brings itself', () => {
  const own = (inside: DrawnEntry[]): DrawnEntry => ({ id: 'own', label: 'Plus', submenu: inside })

  it('does not count it among the twelve, and leaves the menu as it is while twelve entries are there', () => {
    const twelve = [...Array.from({ length: PAGE_MENU_LIMIT }, (_, i) => item(i + 1)), own([item(90)])]
    expect(capEntries(twelve, 'Plus')).toEqual(twelve)
  })

  it('adds what the cut takes out to its own « Plus », and makes no second one', () => {
    const fourteen = [...Array.from({ length: PAGE_MENU_LIMIT + 2 }, (_, i) => item(i + 1)), own([item(90)])]
    const capped = capEntries(fourteen, 'Plus')
    expect(capped.filter((entry) => entry.label === 'Plus')).toHaveLength(1)
    expect(capped.filter((entry) => entry.label !== 'Plus')).toHaveLength(PAGE_MENU_LIMIT)
    expect(labels(capped.at(-1)!.submenu!)).toEqual(['Entry 13', 'Entry 14', '──', 'Entry 90'])
  })
})

describe('capEntries, with entries that keep their place', () => {
  it('puts no submenu into « Plus » and keeps an entry marked for the first level there, within the twelve', () => {
    const entries = [...Array.from({ length: 13 }, (_, i) => item(i + 1)), { id: 'sub', label: 'Déplacer', submenu: [item(20)] }, sep('s'), { id: 'close', label: 'Fermer l’onglet', firstLevel: true }]
    const capped = capEntries(entries, 'Plus')
    const first = capped.filter((entry) => entry.type !== 'separator' && entry.id !== MORE_MENU_ID)
    expect(first).toHaveLength(PAGE_MENU_LIMIT)
    expect(first.map((entry) => entry.id)).toEqual(expect.arrayContaining(['sub', 'close']))
    const more = capped.at(-1)!
    expect(more.id).toBe(MORE_MENU_ID)
    expect(more.submenu!.every((entry) => entry.submenu === undefined)).toBe(true)
    expect(labels(more.submenu!)).toEqual(['Entry 11', 'Entry 12', 'Entry 13'])
  })
})

describe('limitDepth', () => {
  it('sets the entries of a third level in the place of their submenu, between separators', () => {
    const deep: DrawnEntry[] = [item(1), { id: 'ext', label: 'Extensions', submenu: [item(2), { id: 'one', label: 'Une extension', submenu: [item(3), item(4)] }] }]
    const limited = limitDepth(deep)
    expect(labels(limited[1]!.submenu!)).toEqual(['Entry 2', '──', 'Entry 3', 'Entry 4'])
    expect(limited[1]!.submenu!.some((entry) => entry.submenu)).toBe(false)
  })

  it('keeps the submenu of an entry marked for it inside « Plus », and cuts the level below it as before', () => {
    const deep: DrawnEntry[] = [
      { id: 'more', label: 'Plus', submenu: [item(2), { id: 'sleep', label: 'Mettre en veille', keepSubmenu: true, submenu: [item(3), { id: 'nest', label: 'Nid', submenu: [item(4)] }] }, { id: 'other', label: 'Autre', submenu: [item(5)] }] }
    ]
    const more = limitDepth(deep)[0]!.submenu!
    expect(more.find((entry) => entry.id === 'sleep')!.submenu!.map((entry) => entry.id)).toEqual(['i3', 'nest-before', 'i4'])
    // An entry that is not marked keeps the old rule: its submenu is set inline.
    expect(more.some((entry) => entry.id === 'other')).toBe(false)
    expect(labels(more)).toEqual(['Entry 2', 'Mettre en veille', '──', 'Entry 5'])
  })

  it('leaves a menu of two levels as it is', () => {
    const two: DrawnEntry[] = [item(1), { id: 'p', label: 'Parent', submenu: [item(2)] }]
    expect(limitDepth(two)).toEqual(two)
  })
})

describe('menuIconUrl', () => {
  it('takes a small picture carried in the address, and nothing the view would have to load or run', () => {
    expect(menuIconUrl('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=')
    for (const refused of ['https://example.org/icon.png', 'javascript:alert(1)', 'data:text/html;base64,PGI+', 'data:image/svg+xml;base64,PHN2Zz4=', `data:image/png;base64,${'A'.repeat(MENU_ICON_URL_MAX)}`, 42, undefined]) {
      expect(menuIconUrl(refused), String(refused).slice(0, 40)).toBeUndefined()
    }
  })

  it('takes the toolbar icon of an extension of a profile, and no other crx address', () => {
    const id = 'abcdefghijklmnopabcdefghijklmnop'
    expect(menuIconUrl(extensionIconUrl(id, 'default'))).toBe(`crx://extension-icon/${id}/32/2?partition=persist%3Aprofile-default`)
    for (const refused of [`crx://extension-icon/${id}/32/2?partition=persist%3Aprofile-`, `crx://extension-icon/ABC/32/2?partition=persist%3Aprofile-default`, `crx://extension-icon/${id}/32/2?partition=persist%3Aprofile-a%2F..`, `crx://other/${id}/32/2?partition=persist%3Aprofile-default`, `crx://extension-icon/${id}/32/2?partition=persist%3Aprofile-default&x=1`]) {
      expect(menuIconUrl(refused), refused).toBeUndefined()
    }
  })

  it('is applied to the entries: one refused is drawn without an icon', () => {
    const { entries } = drawn([{ label: 'Bonne', iconUrl: 'data:image/png;base64,iVBORw0KGgo=', run: vi.fn() }, { label: 'Mauvaise', iconUrl: 'https://example.org/i.png', run: vi.fn() }])
    expect(entries[0]?.iconUrl).toBe('data:image/png;base64,iVBORw0KGgo=')
    expect(entries[1]).not.toHaveProperty('iconUrl')
  })
})

describe('scrollArrows', () => {
  it('shows the arrow at the bottom while more is below, the one at the top once the menu has scrolled, none for a menu that fits', () => {
    expect(scrollArrows(0, 900, 600)).toEqual({ up: false, down: true })
    expect(scrollArrows(150, 900, 600)).toEqual({ up: true, down: true })
    expect(scrollArrows(300, 900, 600)).toEqual({ up: true, down: false })
    expect(scrollArrows(0, 400, 400)).toEqual({ up: false, down: false })
  })
})

describe('assemblePageMenu', () => {
  it('never opens a third level: an extension’s submenu under « Extensions » is set in its place', () => {
    const groups = Array.from({ length: EXTENSIONS_INLINE_MAX + 1 }, (_, i): DrawnEntry[] => [{ id: `x${i}`, label: `Extension ${i}`, submenu: [item(i + 10)] }])
    const menu = assemblePageMenu({ own: [item(1)], extensions: extensionBlock(groups, 'Extensions'), system: [] }, 'Plus')
    const extensions = menu.find((entry) => entry.id === EXTENSIONS_MENU_ID)!
    expect(extensions.submenu!.some((entry) => entry.submenu)).toBe(false)
  })

  it('puts the extensions and then the system after Lucium’s entries, each after a separator, and does not count them in the twelve', () => {
    const own = Array.from({ length: 12 }, (_, i) => item(i + 1))
    const menu = assemblePageMenu({ own, extensions: [{ id: 'x', label: 'From an extension' }], system: [{ id: 'y', label: 'Menu du système…' }] }, 'Plus')
    expect(labels(menu).slice(-5)).toEqual(['Entry 12', '──', 'From an extension', '──', 'Menu du système…'])
    expect(menu.some((entry) => entry.id === MORE_MENU_ID)).toBe(false)
  })

  it('leaves no separator for a block that is empty', () => {
    const menu = assemblePageMenu({ own: [item(1)], extensions: [], system: [] }, 'Plus')
    expect(labels(menu)).toEqual(['Entry 1'])
  })
})

describe('the answer of the view', () => {
  const entries: DrawnEntry[] = [item(1), { id: 'grey', label: 'Greyed', disabled: true }, sep('s'), { id: 'parent', label: 'Parent', submenu: [item(2)] }]
  const open = { token: 7, ids: choosableIds(entries) }

  it('is an entry of the menu on screen, or a submenu’s entry', () => {
    expect(parseMenuChoice({ token: 7, id: 'i1' }, open)).toBe('i1')
    expect(parseMenuChoice({ token: 7, id: 'i2' }, open)).toBe('i2')
  })

  it('is refused for another menu, an entry it does not have, a greyed entry, a separator, an entry that only opens a submenu, or anything else', () => {
    expect(parseMenuChoice({ token: 6, id: 'i1' }, open)).toBeNull()
    expect(parseMenuChoice({ token: 7, id: 'nope' }, open)).toBeNull()
    expect(parseMenuChoice({ token: 7, id: 'grey' }, open)).toBeNull()
    expect(parseMenuChoice({ token: 7, id: 's' }, open)).toBeNull()
    expect(parseMenuChoice({ token: 7, id: 'parent' }, open)).toBeNull()
    expect(parseMenuChoice({ token: '7', id: 'i1' }, open)).toBeNull()
    expect(parseMenuChoice('i1', open)).toBeNull()
    expect(parseMenuChoice(null, open)).toBeNull()
    expect(parseMenuChoice({ token: 7, id: 'i1' }, null)).toBeNull()
  })

  it('closes only the menu on screen', () => {
    expect(isMenuClose(7, open)).toBe(true)
    expect(isMenuClose(6, open)).toBe(false)
    expect(isMenuClose('7', open)).toBe(false)
    expect(isMenuClose(7, null)).toBe(false)
  })
})

describe('extensionBlock', () => {
  const one = (n: number): DrawnEntry[] => [{ id: `x${n}`, label: `Extension ${n}` }]

  it(`keeps the entries of ${EXTENSIONS_INLINE_MAX} extensions or fewer as they are, in their order`, () => {
    expect(labels(extensionBlock([one(1), [], one(2), one(3)], 'Extensions'))).toEqual(['Extension 1', 'Extension 2', 'Extension 3'])
  })

  it('puts more extensions under one « Extensions › »', () => {
    const block = extensionBlock([one(1), one(2), one(3), one(4)], 'Extensions')
    expect(block).toHaveLength(1)
    expect(block[0]).toMatchObject({ id: EXTENSIONS_MENU_ID, label: 'Extensions' })
    expect(labels(block[0]!.submenu!)).toEqual(['Extension 1', 'Extension 2', 'Extension 3', 'Extension 4'])
  })
})

describe('editShortcut', () => {
  it('writes the keys of an editing entry the way each system does, and none for another entry', () => {
    expect(editShortcut('copy', 'darwin')).toBe(formatAcceleratorFor('CmdOrCtrl+C', 'darwin'))
    expect(editShortcut('copy', 'darwin')).toBe('⌘C')
    expect(editShortcut('paste', 'linux')).toBe(formatAcceleratorFor('CmdOrCtrl+V', 'linux'))
    expect(editShortcut('paste', 'linux')).not.toContain('⌘')
    expect([editShortcut(undefined, 'darwin'), editShortcut('reload', 'darwin')]).toEqual([undefined, undefined])
  })
})

describe('placeMenu', () => {
  const area = { width: 1000, height: 800 }
  const size = { width: 240, height: 300 }

  it('opens to the right of and below the pointer when it fits', () => {
    expect(placeMenu({ x: 100, y: 100 }, size, area)).toEqual({ x: 100, y: 100 })
  })

  it('opens to the left of the pointer near the right edge, and above it near the bottom', () => {
    expect(placeMenu({ x: 900, y: 700 }, size, area)).toEqual({ x: 660, y: 400 })
  })

  it('stays in the box it is given (the page), never over the toolbar above it nor the sidebar beside it', () => {
    const page = { left: 260, top: 80, right: 1000, bottom: 800 }
    // Opened near the top of the page and too tall below the pointer: it would be flipped over the toolbar.
    expect(placeMenu({ x: 300, y: 250 }, { width: 240, height: 600 }, area, 4, page)).toEqual({ x: 300, y: 84 })
    // Flipped to the left of the pointer: it stops at the edge of the page.
    expect(placeMenu({ x: 400, y: 100 }, { width: 700, height: 300 }, area, 4, page)).toEqual({ x: 264, y: 100 })
  })

  it('hangs from a button by its right edge when asked, away from the edge of the window too', () => {
    expect(placeMenu({ x: 700, y: 60, align: 'end' }, size, area)).toEqual({ x: 460, y: 60 })
  })

  it('goes above a button when asked, even with room below, from the left edge of the button', () => {
    expect(placeMenu({ x: 100, y: 400, above: true }, size, area)).toEqual({ x: 100, y: 100 })
    // Near the right edge it stays over its button, moved in: it does not flip to the left of it.
    expect(placeMenu({ x: 970, y: 760, above: true }, size, area)).toEqual({ x: 756, y: 460 })
  })

  it('is never cut: a menu taller than the window starts at its top', () => {
    expect(placeMenu({ x: 100, y: 500 }, { width: 240, height: 900 }, area)).toEqual({ x: 100, y: 4 })
  })
})

describe('placeSubmenu', () => {
  const area = { width: 1000, height: 800 }
  const sub = { width: 200, height: 120 }
  const parent = { left: 100, top: 90, right: 340, bottom: 500 }
  const row = (top: number) => ({ left: 105, top, right: 335, bottom: top + 26 })

  it('opens at the right of its menu, level with the entry', () => {
    expect(placeSubmenu(parent, row(150), sub, area)).toEqual({ x: 340, y: 145, maxHeight: 792 })
  })

  it('sits over the edge of its menu by the overlap asked, at either side', () => {
    expect(placeSubmenu(parent, row(150), sub, area, 4, 4)).toMatchObject({ x: 336, y: 145 })
    expect(placeSubmenu({ ...parent, left: 700, right: 940 }, row(150), sub, area, 4, 4)).toMatchObject({ x: 504 })
  })

  it('opens at the left when the right has no room', () => {
    expect(placeSubmenu({ ...parent, left: 700, right: 940 }, row(150), sub, area)).toMatchObject({ x: 500, y: 145 })
  })

  it('is moved up to stay in the window, never under the menu it comes from', () => {
    // An entry near the foot of the window: the submenu ends at the margin, and it is beside the menu, not below it.
    const placed = placeSubmenu(parent, row(740), sub, area)
    expect(placed).toMatchObject({ x: 340, y: 800 - 4 - 120 })
  })

  it('is no taller than the window, and starts at its top: it scrolls', () => {
    expect(placeSubmenu(parent, row(300), { width: 200, height: 2000 }, area)).toEqual({ x: 340, y: 4, maxHeight: 792 })
  })

  it('takes the side with more room when neither has enough, and stays inside the window', () => {
    const narrow = { width: 300, height: 800 }
    const placed = placeSubmenu({ left: 60, top: 0, right: 200, bottom: 300 }, row(10), { width: 260, height: 100 }, narrow)
    expect(placed.x).toBeGreaterThanOrEqual(4)
    expect(placed.x + 260).toBeLessThanOrEqual(296)
  })
})
