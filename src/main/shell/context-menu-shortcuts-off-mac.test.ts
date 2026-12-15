// The shortcuts the context menus show are the ones of the system, as in the menu bar. Several commands asked for here have the same default
// everywhere today (`copyUrl`, `clearToday`…): the table of defaults can be played ("marked") so that each call is seen to ask with the system.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { PlatformId } from '@shared/platform'
import type { SidebarState } from '@shared/model'
import { t } from '@shared/i18n'
import { played, resetPlayedPlatform } from '../platform/platform.test-support'

const marked = vi.hoisted(() => ({ on: false }))

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))
vi.mock('@shared/platform', async (original) => {
  const real = await original<typeof import('@shared/platform')>()
  return {
    ...real,
    defaultAcceleratorFor: (platform: PlatformId, id: string, standard: string) => (marked.on && platform !== 'darwin' ? `${platform}:${id}` : real.defaultAcceleratorFor(platform, id, standard))
  }
})

const { menuItems } = await import('./context-menus')

afterEach(() => {
  marked.on = false
  resetPlayedPlatform()
})

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (s: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((acc, a) => reduce(acc, a, ctx), s)

/** Two Today tabs, the first one on screen. */
function fixture(keyBindings: Record<string, string> = {}) {
  let s = run(createInitialState(ctx), { type: 'settings/update', patch: { keyBindings } })
  s = run(s, { type: 'tab/open', url: 'https://a.example.org/', background: true }, { type: 'tab/open', url: 'https://b.example.org/', background: true })
  const [a, b] = s.tabs.map((tab) => tab.id) as [string, string]
  s = run(s, { type: 'tab/select', id: a })
  return { s, a, b, space: s.spaces[0]!.id }
}

interface Item {
  label?: string
  accelerator?: string
}

function menu(target: Parameters<typeof menuItems>[0], state: SidebarState): Item[] {
  const own: Record<string, unknown> = {
    isPrivate: () => false,
    windowMoveChoices: () => [],
    windowSidebar: () => ({}),
    snapshot: () => ({ runtime: { tabs: {} }, extensions: [], downloads: [] }),
    livePageIds: () => [],
    sleepStateOf: () => 'awake',
    isShown: () => false,
    isScrollSynced: () => false
  }
  const browser = new Proxy(own, { get: (target, name: string) => (name in target ? target[name] : () => undefined) })
  return menuItems(target, browser as never, { get: () => state } as never, {} as never, { clipboardText: '', headers: true }) as Item[]
}

/** The entry named `label` on the first level or, failing that, in a submenu (« Plus » holds some, « Barre de cette fenêtre » the dock). */
const deep = (items: Item[]): Item[] => items.flatMap((item) => [item, ...(Array.isArray((item as { submenu?: unknown }).submenu) ? deep((item as { submenu: Item[] }).submenu) : [])])
const keyOf = (items: Item[], label: string): string | undefined => {
  const found = items.find((item) => item.label === label) ?? deep(items).find((item) => item.label === label)
  if (!found) throw new Error(`no entry "${label}"`)
  return found.accelerator
}

const OFF_MAC: PlatformId[] = ['win32', 'linux']

describe('the shortcuts of the context menus away from macOS', () => {
  it.each(OFF_MAC)('on %s shows no key for the entries whose macOS default does not exist there', (system) => {
    const { s, a, space } = fixture()
    played.id = system
    expect(keyOf(menu({ kind: 'space', id: space, sidebar: true }, s), t('ctx.replier-la-barre-icones-seules'))).toBeUndefined()
    expect(keyOf(menu({ kind: 'tab', id: a }, s), t('toolbar.ajouter-une-vue-scindee'))).toBeUndefined()
  })

  it('on linux shows the keys of the system to move a tab', () => {
    const { s, a } = fixture()
    played.id = 'linux'
    const items = menu({ kind: 'tab', id: a }, s)
    expect(keyOf(items, t('ctx.deplacer-vers-le-haut'))).toBe('CmdOrCtrl+Shift+PageUp')
    expect(keyOf(items, t('ctx.deplacer-vers-le-bas'))).toBe('CmdOrCtrl+Shift+PageDown')
  })

  it.each(OFF_MAC)('on %s asks the table of the system for every key it shows', (system) => {
    const { s, a, b, space } = fixture()
    played.id = system
    marked.on = true
    const tab = menu({ kind: 'tab', id: a }, s)
    expect(keyOf(tab, t('ctx.copier-le-lien'))).toBe(`${system}:copyUrl`)
    expect(keyOf(tab, t('ctx.epingler'))).toBe(`${system}:pin`)
    // « Copier le lien » keeps its key on a tab that is not on screen.
    expect(keyOf(menu({ kind: 'tab', id: b }, s), t('ctx.copier-le-lien'))).toBe(`${system}:copyUrl`)
    const spaceItems = menu({ kind: 'space', id: space, sidebar: true }, s)
    expect(keyOf(spaceItems, t('ctx.replier-la-barre-icones-seules'))).toBe(`${system}:dockSidebar`)
    expect(keyOf(spaceItems, t('cmd.vider-les-onglets-du-jour'))).toBe(`${system}:clearToday`)
    for (const item of [...tab, ...spaceItems]) if (item.accelerator) expect(item.accelerator.startsWith(`${system}:`)).toBe(true)
  })

  it.each(OFF_MAC)('on %s keeps the shortcut the person chose, or none when they removed it, and none on a tab off screen', (system) => {
    const { s, a, b, space } = fixture({ copyUrl: 'Alt+C', pin: '', dockSidebar: 'Alt+B' })
    played.id = system
    const tab = menu({ kind: 'tab', id: a }, s)
    expect(keyOf(tab, t('ctx.copier-le-lien'))).toBe('Alt+C')
    expect(keyOf(tab, t('ctx.epingler'))).toBeUndefined()
    expect(keyOf(menu({ kind: 'space', id: space, sidebar: true }, s), t('ctx.replier-la-barre-icones-seules'))).toBe('Alt+B')
    expect(keyOf(menu({ kind: 'tab', id: b }, s), t('ctx.deplacer-vers-le-haut'))).toBeUndefined()
  })

  it('on macOS shows what it did', () => {
    const { s, a, space } = fixture()
    expect(keyOf(menu({ kind: 'space', id: space, sidebar: true }, s), t('ctx.replier-la-barre-icones-seules'))).toBe('Ctrl+CmdOrCtrl+S')
    const items = menu({ kind: 'tab', id: a }, s)
    expect(keyOf(items, t('toolbar.ajouter-une-vue-scindee'))).toBe('Ctrl+Shift+=')
    expect(keyOf(items, t('ctx.deplacer-vers-le-haut'))).toBe('CmdOrCtrl+Alt+Shift+Up')
  })
})
