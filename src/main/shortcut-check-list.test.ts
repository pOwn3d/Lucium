// The engine check of the shortcut list (smoke-iso-menus.ts), on the real menu builder with Electron's `Menu` replaced by a function that hands
// the template back.

import { describe, expect, it, vi } from 'vitest'
import { COMMANDS } from '@shared/keybindings'
import { createInitialState, reduce, type Action } from '@shared/sidebar'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('./platform', async (original) => (await import('./platform/platform.test-support')).playedPlatform(await original()))

import { buildMenu } from './shell/menu'
import { NO_MENU_ENTRY, SHORTCUT_CHECK_FEATURES } from './shortcut-check-list'

interface Item {
  accelerator?: string
  submenu?: Item[]
}

const walk = (items: readonly Item[]): Item[] => items.flatMap((item) => [item, ...walk(item.submenu ?? [])])

describe('the shortcut list and the menu bar', () => {
  it('every command is the shortcut of a menu entry once the features of the check are on', () => {
    let ids = 0
    let state = createInitialState({ now: 1, newId: () => `id-${++ids}` })
    const dispatch = (action: Action) => void (state = reduce(state, action, { now: 1, newId: () => `id-${++ids}` }))
    // The shortcuts ⌃1…⌃9 belong to the first nine spaces.
    while (state.spaces.length < 9) dispatch({ type: 'space/create', name: `s${state.spaces.length}`, emoji: '🧪', hue: 200 })
    // One combination per command, as the engine check gives them.
    const modifiers = ['Ctrl+Alt+Shift', 'Ctrl+Alt', 'Ctrl+Shift', 'Alt+Shift', 'Cmd+Ctrl+Alt+Shift', 'Cmd+Ctrl+Alt', 'Cmd+Ctrl+Shift']
    const unique = COMMANDS.map((command, i) => [command.id, `${modifiers[Math.floor(i / 24)]}+F${(i % 24) + 1}`] as const)
    dispatch({ type: 'settings/update', patch: { keyBindings: Object.fromEntries(unique), ...SHORTCUT_CHECK_FEATURES } })

    const browser = new Proxy({} as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : () => false) })
    const actions = new Proxy({ windows: () => [], extensions: () => [], closedWindows: () => [{ label: "w", reopen: () => {} }], sessionStart: 0, window: () => ({}) } as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : () => {}) })
    const menu = buildMenu(browser as never, { get: () => state } as never, actions as never) as unknown as Item[]

    const shown = new Set(walk(menu).map((item) => String(item.accelerator ?? '')))
    const unhosted = unique.filter(([id, accelerator]) => !NO_MENU_ENTRY.has(id) && !shown.has(accelerator)).map(([id]) => id)
    expect(unhosted).toEqual([])
  })
})
