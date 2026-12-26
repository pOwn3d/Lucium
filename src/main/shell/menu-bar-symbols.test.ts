// The menus of the bar of macOS: every command of the Lucium and Edit menus wears a system symbol, so that their texts share one column, and an
// entry with a role keeps it (the system still does the work). Same harness as menu-appearance.test.ts.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = {
    Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} },
    nativeImage: { createMenuSymbol: (symbol: string) => ({ symbol, isEmpty: () => false }) }
  }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const platform = process.platform
beforeAll(() => void Object.defineProperty(process, 'platform', { value: 'darwin' }))
afterAll(() => void Object.defineProperty(process, 'platform', { value: platform }))

const { buildMenu } = await import('./menu')

interface Item {
  label?: string
  type?: string
  role?: string
  icon?: { symbol: string }
  submenu?: Item[]
}

function bar(): Item[] {
  const state = createInitialState({ now: 1_000, newId: ((n) => () => `id${++n}`)(0) })
  const browser = new Proxy({ menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false }) } as Record<string, unknown>, {
    get: (target, prop: string) => (prop in target ? target[prop] : () => false)
  })
  const actions = new Proxy({ windows: () => [], extensions: () => [], closedWindows: () => [], sessionStart: 0, window: () => ({}) } as Record<string, unknown>, { get: (target, prop: string) => (prop in target ? target[prop] : () => {}) })
  return buildMenu(browser as never, { get: () => state } as never, actions as never, {}) as unknown as Item[]
}

describe.each(['Lucium', 'Édition'])('the menu %s of the bar', (label) => {
  it('has a symbol on every command', () => {
    const commands = bar().find((menu) => menu.label === label)!.submenu!.filter((item) => item.type !== 'separator')
    expect(commands.length).toBeGreaterThan(8)
    expect(commands.filter((item) => item.icon === undefined).map((item) => item.label)).toEqual([])
  })
})

it('keeps the roles of the system on the entries that have a symbol', () => {
  const roles = bar().filter((menu) => menu.label === 'Édition').flatMap((menu) => menu.submenu!).filter((item) => item.role && item.icon).map((item) => item.role)
  expect(roles).toEqual(['redo', 'cut', 'copy', 'paste', 'pasteAndMatchStyle', 'delete', 'selectAll'])
})
