// Fichier › « Rouvrir une fenêtre fermée »: the windows that can come back, the latest first; greyed out when there is none and in a private window.
// The menu is the real one, with Electron's `Menu` replaced by a function that hands the template back.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

// The menu of macOS on any machine, and of another system when a test asks (the shortcuts differ: shared/platform.ts, NON_MAC_DEFAULTS).
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))

import { buildMenu } from './menu'
import { resetPlayedPlatform } from '../platform/platform.test-support'

afterEach(resetPlayedPlatform)

interface Item {
  label?: string
  type?: string
  checked?: boolean
  enabled?: boolean
  accelerator?: string
  click?: () => void
  submenu?: Item[]
}

const ctx = { now: 1_000, newId: ((n) => () => `id${++n}`)(0) }

/** The File menu with the closed windows given (the latest first); what a click asks is recorded. */
function file(labels: readonly string[], options: { private?: boolean } = {}) {
  const state = createInitialState(ctx)
  const asked: string[] = []
  const browser = new Proxy(
    { menuFacts: () => ({ canGoBack: false, canGoForward: false, loading: false, finding: false, scrollSynced: false, saverAsked: false, sound: 'silent' }) } as Record<string, unknown>,
    { get: (target, prop: string) => (prop in target ? target[prop] : () => false) }
  )
  const actions = new Proxy(
    { windows: () => [], extensions: () => [], sessionStart: 0, window: () => ({}), closedWindows: () => labels.map((label) => ({ label, reopen: () => void asked.push(label) })), reopenWindow: () => void asked.push('latest') } as Record<string, unknown>,
    { get: (target, prop: string) => (prop in target ? target[prop] : () => {}) }
  )
  const store = { get: () => state } as unknown as Parameters<typeof buildMenu>[1]
  const menus = buildMenu(browser as never, store, actions as never, options as never) as unknown as Item[]
  const items = menus.find((m) => m.label === 'Fichier')!.submenu!
  return { items, asked, entry: items.find((item) => item.label === 'Rouvrir une fenêtre fermée')! }
}

describe('File › Rouvrir une fenêtre fermée', () => {
  it('comes right after « Rouvrir le dernier onglet fermé », and lists the closed windows in the order given', () => {
    const { items, entry } = file(['B — 2 onglets', 'A — 1 onglet'])
    const at = items.findIndex((item) => item.label === 'Rouvrir le dernier onglet fermé')
    expect(at).toBeGreaterThan(-1)
    expect(items[at + 1]).toBe(entry)
    expect(entry.submenu!.map((item) => item.label)).toEqual(['B — 2 onglets', 'A — 1 onglet'])
  })

  it('is disabled when the list is empty, and lists nothing in a private window', () => {
    expect(file(['A']).entry.enabled).toBe(true)
    expect(file([]).entry.enabled).toBe(false)
    const inPrivate = file(['A'], { private: true }).entry
    expect(inPrivate.enabled).toBe(false)
    expect(inPrivate.submenu).toEqual([])
  })

  it('rouvre celle choisie ; la première reste la commande « reopenWindow »', () => {
    const { entry, asked } = file(['C', 'B', 'A'])
    entry.submenu![1]!.click!()
    entry.submenu![0]!.click!()
    expect(asked).toEqual(['B', 'latest'])
  })
})
