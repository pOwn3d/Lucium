// Alt+F and F10 open the menu of ☰ on Windows and Linux (menu.ts): hidden entries of the application menu, so a page that takes one of these keys keeps
// it, and Alt alone is left to the system. A command, or a command of an extension, that holds one of them keeps it.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))

import { played, resetPlayedPlatform } from '../platform/platform.test-support'
import { buildMenu } from './menu'

interface Item {
  accelerator?: string
  visible?: boolean
  click?: () => void
  submenu?: Item[]
}

const openMenuByKey = vi.fn()

function menuKeys(keyBindings: Record<string, string> = {}, extensions: unknown[] = []): Item[] {
  let n = 0
  const base = createInitialState({ now: 1, newId: () => `id${++n}` })
  const state = { ...base, settings: { ...base.settings, keyBindings } }
  const browser = new Proxy({ openMenuByKey, menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false }) } as Record<string, unknown>, {
    get: (target, prop: string) => (prop in target ? target[prop] : () => false)
  })
  const actions = new Proxy({ windows: () => [], extensions: () => extensions, closedWindows: () => [], sessionStart: 0, window: () => ({}) } as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : () => {}) })
  const flat = (items: Item[]): Item[] => items.flatMap((item) => [item, ...flat(Array.isArray(item.submenu) ? item.submenu : [])])
  return flat(buildMenu(browser as never, { get: () => state } as never, actions as never) as unknown as Item[]).filter((item) => item.accelerator === 'Alt+F' || item.accelerator === 'F10')
}

beforeEach(() => {
  resetPlayedPlatform()
  openMenuByKey.mockClear()
})

describe('the keys of the menu of ☰', () => {
  it.each(['win32', 'linux'] as const)('are Alt+F and F10, never shown, and open the menu (%s)', (system) => {
    played.id = system
    const keys = menuKeys()
    expect(keys.map((item) => [item.accelerator, item.visible])).toEqual([['Alt+F', false], ['F10', false]])
    for (const item of keys) item.click!()
    expect(openMenuByKey).toHaveBeenCalledTimes(2)
  })

  it('are not taken on macOS, where the menu bar is the system’s', () => {
    expect(menuKeys()).toEqual([])
  })

  it('give way to a command the person gave one of them, and to a command of an extension', () => {
    played.id = 'win32'
    // The command keeps its own entry with the key; the hidden entry of the menu is gone.
    expect(menuKeys({ reload: 'F10' }).filter((item) => item.visible === false).map((item) => item.accelerator)).toEqual(['Alt+F'])
    const extension = { id: 'ext', name: 'Lecteur', commands: [{ name: 'save', description: 'Enregistrer', accelerator: 'Alt+F', label: 'Alt+F' }] }
    expect(menuKeys({}, [extension]).filter((item) => item.visible === false).map((item) => item.accelerator)).toEqual(['F10'])
  })
})
