import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { t } from '@shared/i18n'
import { MENU_GLYPHS } from '@shared/page-menu'
import { TAB_CARD_ACTIONS } from '@shared/tab-card'
import { tabCardPreview } from '@shared/tab-card-preview'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { nativeImage: { createFromBuffer: () => ({ isEmpty: () => false, setTemplateImage: () => undefined }) }, Menu: { buildFromTemplate: (template: unknown) => template } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { folderCardCommands, tabCardCommands, underButton } = await import('./tab-card-actions')

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (s: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((acc, a) => reduce(acc, a, ctx), s)

/** Two Today tabs, the first one on screen, the actions given on the card. */
function fixture(tabCardActions: string[], settings: Partial<SidebarState['settings']> = {}) {
  let s = run(createInitialState(ctx), { type: 'settings/update', patch: { tabCardActions: tabCardActions as never, ...settings } })
  s = run(s, { type: 'tab/open', url: 'https://a.example.org/', background: true }, { type: 'tab/open', url: 'https://b.example.org/', background: true })
  const [a, b] = s.tabs.map((tab) => tab.id) as [string, string]
  return { s: run(s, { type: 'tab/select', id: a }), a, b }
}

function commands(state: SidebarState, tabId: string, own: Record<string, unknown> = {}) {
  const calls: unknown[][] = []
  const base: Record<string, unknown> = {
    isPrivate: () => false,
    isTabLocked: () => false,
    isWindowLocked: () => false,
    windowMoveChoices: () => [],
    windowSidebar: () => ({}),
    snapshot: () => ({ runtime: { tabs: {} }, extensions: [], downloads: [] }),
    livePageIds: () => state.tabs.map((tab) => tab.id),
    sleepStateOf: () => 'awake',
    isShown: () => false,
    isScrollSynced: () => false,
    ...own
  }
  const browser = new Proxy(base, { get: (target, name: string) => (name in target ? target[name] : (...args: unknown[]) => void calls.push([name, ...args])) })
  const entries = tabCardCommands(browser as never, { get: () => state } as never, {} as never, tabId)
  return { entries, ids: entries?.map((entry) => entry.id), label: (id: string) => entries?.find((entry) => entry.id === id)?.label, run: (id: string) => entries?.find((entry) => entry.id === id)?.run?.(), calls }
}

describe('what the card of a tab offers', () => {
  it('is the chosen actions in their order, then « Fermer l’onglet », with the labels of the right-click menu', () => {
    const { s, b } = fixture(['copy', 'pin', 'duplicate'])
    const card = commands(s, b)
    expect(card.ids).toEqual(['copy', 'pin', 'duplicate', 'close'])
    expect(card.label('copy')).toBe(t('ctx.copier-le-lien'))
    expect(card.label('close')).toBe(t('ctx.fermer-l-onglet'))
  })

  it('shows keys on the card of the tab on screen alone', () => {
    const { s, a, b } = fixture(['copy'])
    expect(commands(s, a).entries![0]!.keys?.length).toBeGreaterThan(0)
    expect(commands(s, b).entries![0]!.keys).toBeUndefined()
  })

  it('gives no card for a tab that is gone, locked, or with the setting off', () => {
    const { s, b } = fixture(['pin'])
    expect(commands(s, 'nobody').entries).toBeNull()
    expect(commands(s, b, { isTabLocked: () => true }).entries).toBeNull()
    expect(commands(s, b, { isWindowLocked: () => true }).entries).toBeNull()
    expect(commands(fixture(['pin'], { tabCard: false }).s, fixture(['pin']).b).entries).toBeNull()
  })

  it('leaves out what does not apply: no sound to cut, no page to reload, nothing to archive on a pinned tab', () => {
    const { s, b } = fixture(['mute', 'reload', 'archive'])
    expect(commands(s, b, { livePageIds: () => [] }).ids).toEqual(['archive', 'close'])
    expect(commands(run(s, { type: 'tab/pin', id: b }), b).ids).toEqual(['reload', 'close'])
  })

  it('offers to wake a sleeping tab and to thaw a frozen one in place of « Mettre en veille »', () => {
    const { s, b } = fixture(['sleep', 'reload'])
    const asleep = commands(s, b, { sleepStateOf: () => 'asleep' })
    expect([asleep.label('sleep'), asleep.ids]).toEqual([t('sleep.reveiller'), ['sleep', 'close']])
    asleep.run('sleep')
    expect(asleep.calls).toContainEqual(['dispatch', { type: 'tab/select', id: b }])
    const frozen = commands(s, b, { sleepStateOf: () => 'frozen' })
    expect(frozen.label('sleep')).toBe(t('sleep.degeler'))
    frozen.run('sleep')
    expect(frozen.calls).toContainEqual(['thawTab', b])
  })

  it('reloads that tab, and opens its address in a mini window, never from a private window', () => {
    const { s, b } = fixture(['reload', 'little'])
    const card = commands(s, b)
    card.run('reload')
    card.run('little')
    expect(card.calls.filter(([name]) => name === 'reloadTab' || name === 'openLittle')).toEqual([['reloadTab', b], ['openLittle', 'https://b.example.org/']])
    expect(commands(s, b, { isPrivate: () => true }).ids).not.toContain('little')
  })

  it('does not offer to put to sleep the tab on screen, whose entry of the menu is greyed', () => {
    const { s, a } = fixture(['sleep', 'copy'])
    expect(commands(s, a, { isShown: () => true }).ids).toEqual(['copy', 'close'])
  })

  it('gives each action the icon of what it will do, one the drawn menu knows', () => {
    const { s, b } = fixture([...TAB_CARD_ACTIONS])
    const asleep = commands(run(s, { type: 'tab/pin', id: b }), b, { sleepStateOf: () => 'asleep', snapshot: () => ({ runtime: { tabs: { [b]: { muted: true } } }, extensions: [], downloads: [] }) }).entries!
    const awake = commands(s, b).entries!
    for (const entry of [...asleep, ...awake].filter((one) => one.id !== 'close')) expect(MENU_GLYPHS as readonly string[], entry.id).toContain(entry.glyph)
    const glyph = (entries: typeof awake, id: string) => entries.find((entry) => entry.id === id)?.glyph
    expect([glyph(awake, 'sleep'), glyph(awake, 'pin'), glyph(asleep, 'sleep'), glyph(asleep, 'pin'), glyph(asleep, 'mute')]).toEqual(['sleep', 'pin', 'sun', 'pin-off', 'sound'])
  })

  it('previews in the settings the actions the card of that tab offers', () => {
    const all = fixture([...TAB_CARD_ACTIONS])
    const cases: Array<[string, SidebarState, Record<string, unknown>]> = [
      ['a plain tab', all.s, {}],
      ['pinned', run(all.s, { type: 'tab/pin', id: all.b }), {}],
      ['bookmarks off, reminders off', run(all.s, { type: 'settings/update', patch: { bookmarkManager: false, tabReminders: false } }), {}],
      ['private window', all.s, { isPrivate: () => true }],
      ['not loaded', all.s, { livePageIds: () => [] }]
    ]
    for (const [name, state, own] of cases) {
      const id = all.b
      const tab = state.tabs.find((one) => one.id === id)!
      const awake = !own['livePageIds']
      const runtime = { awake, muted: false, audible: false }
      const offered = commands(state, id, own).ids!.filter((one) => one !== 'close')
      const preview = tabCardPreview(state, tab, runtime as never, { privateWindow: !!own['isPrivate'], shareSheet: offered.includes('share') })
      expect(preview, name).toEqual(offered)
    }
  })

  it('hangs a menu under the button, at the zoom of the interface', () => {
    expect(underButton({ x: 100, y: 50 }, { x: 10, y: 200, height: 30 }, 2)).toEqual({ x: 120, y: 514 })
  })
})

describe('what the card of a closed folder offers', () => {
  const folderCard = (state: SidebarState, folderId: string, own: Record<string, unknown> = {}) =>
    folderCardCommands({ isTabLocked: () => false, isWindowLocked: () => false, ...own } as never, { get: () => state } as never, folderId)
  const withFolder = (collapsed: boolean, settings: Partial<SidebarState['settings']> = {}) => {
    const s = run(createInitialState(ctx), { type: 'settings/update', patch: settings }, { type: 'folder/create', name: 'Lectures' })
    const id = s.folders[0]!.id
    return { s: collapsed === s.folders[0]!.collapsed ? s : run(s, { type: 'folder/toggle', id }), id }
  }

  it('is no button at all while the folder is there and closed', () => {
    const { s, id } = withFolder(true)
    expect(folderCard(s, id)).toEqual([])
  })

  it('goes when the folder is open, gone, the setting is off, or the window is locked', () => {
    const { s, id } = withFolder(true)
    expect(folderCard(withFolder(false).s, withFolder(false).id)).toBeNull()
    expect(folderCard(s, 'nobody')).toBeNull()
    expect(folderCard(withFolder(true, { tabCard: false }).s, withFolder(true, { tabCard: false }).id)).toBeNull()
    expect(folderCard(s, id, { isWindowLocked: () => true })).toBeNull()
  })

  it('goes when the space of the folder is locked, as the card of a tab does', () => {
    const { s, id } = withFolder(true)
    const asked: unknown[] = []
    expect(folderCard(s, id, { isTabLocked: (one: unknown) => (asked.push(one), true) })).toBeNull()
    expect(asked).toEqual([s.folders[0]])
  })
})
