// The menu bar after the audit of 27 December 2026: « Ouvrir un fichier… », the favourite of the page, and no entry that is greyed out for ever.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))

import { NON_MAC_SECONDS } from '@shared/platform'
import { secondAccelerator } from '@shared/keybindings'
import { buildMenu } from './menu'
import { played } from '../platform/platform.test-support'

interface Item {
  label?: string
  enabled?: boolean
  accelerator?: string
  submenu?: Item[]
  click?: () => void
}

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
const run = (s: SidebarState, ...actions: Action[]): SidebarState => actions.reduce((acc, a) => reduce(acc, a, ctx), s)

function build(state: SidebarState) {
  const dispatched: Action[] = []
  const openFile = vi.fn()
  const browser = new Proxy({ dispatch: (a: Action) => dispatched.push(a), menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false }) } as Record<string, unknown>, {
    get: (target, prop: string) => (prop in target ? target[prop] : () => false)
  })
  const actions = new Proxy({ openFile, windows: () => [], extensions: () => [], closedWindows: () => [], sessionStart: 0, window: () => ({}) } as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : () => {}) })
  const menu = buildMenu(browser as never, { get: () => state } as never, actions as never) as unknown as Item[]
  const flat = (items: Item[]): Item[] => items.flatMap((item) => [item, ...flat(Array.isArray(item.submenu) ? item.submenu : [])])
  const find = (label: string) => flat(menu).find((item) => item.label === label)
  const keys = flat(menu).flatMap((item) => item.accelerator ?? [])
  return { menu, find, keys, dispatched, openFile }
}

describe('the entries added to the menu bar', () => {
  it('has « Ouvrir un fichier… » with ⌘O', () => {
    const { find, openFile } = build(createInitialState(ctx))
    expect(find('Ouvrir un fichier…')?.accelerator).toBe('CmdOrCtrl+O')
    find('Ouvrir un fichier…')!.click!()
    expect(openFile).toHaveBeenCalled()
  })

  it('adds the page on screen to the favourites, and takes it out once it is one', () => {
    const page = run(createInitialState(ctx), { type: 'tab/open', url: 'https://example.org/' })
    const first = build(page)
    first.find('Ajouter aux favoris')!.click!()
    expect(first.dispatched.map((a) => a.type)).toEqual(['favorite/add'])
    const kept = run(page, first.dispatched[0]!)
    const second = build(kept)
    second.find('Retirer des favoris')!.click!()
    expect(second.dispatched.map((a) => a.type)).toEqual(['favorite/remove'])
  })

  it('lists no spelling or substitution entry that can never be chosen', () => {
    const { find } = build(createInitialState(ctx))
    for (const top of ['Orthographe et grammaire', 'Substitutions']) {
      expect(find(top)!.submenu!.filter((item) => item.enabled === false), top).toEqual([])
    }
  })

  // A second press that no entry carries is announced by the sheet of the shortcuts and answers nothing: F5 and Alt+D did so.
  it.each(['win32', 'linux'] as const)('carries the second press of every command that has one (%s)', (system) => {
    played.id = system
    try {
      const { keys } = build(run(createInitialState(ctx), { type: 'tab/open', url: 'https://example.org/' }))
      const seconds = Object.keys(NON_MAC_SECONDS).flatMap((id) => secondAccelerator(id, undefined, system) ?? [])
      expect(seconds).toEqual(expect.arrayContaining(['F5', 'Alt+D', 'CmdOrCtrl+Shift+J']))
      expect(seconds.filter((press) => !keys.includes(press))).toEqual([])
    } finally {
      played.id = 'darwin'
    }
  })

  it('quits keeping the windows with a Shift on Windows', () => {
    played.id = 'win32'
    try {
      expect(build(createInitialState(ctx)).find('Quitter et garder les fenêtres')?.accelerator).toBe('CmdOrCtrl+Alt+Shift+Q')
    } finally {
      played.id = 'darwin'
    }
  })
})
