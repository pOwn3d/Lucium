// Away from macOS the menu bar settles two commands on one press with the defaults of the system it runs on, as Settings › Shortcuts does.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { effectiveAccelerator, findConflicts } from '@shared/keybindings'
import type { PlatformId } from '@shared/platform'
import { createInitialState, reduce } from '@shared/sidebar'
import { played, resetPlayedPlatform } from '../platform/platform.test-support'

const electron = vi.hoisted(() => ({ template: [] as unknown[] }))
vi.mock('electron', () => ({
  Menu: { buildFromTemplate: (template: unknown[]) => ((electron.template = template), { items: [] }) },
  webContents: { getFocusedWebContents: () => null },
  app: { getPath: () => '/tmp', getName: () => 'Lucium', getVersion: () => '0.0.0', isPackaged: false },
  shell: {},
  dialog: {},
  BrowserWindow: class {}
}))
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))

const { buildMenu } = await import('./menu')

afterEach(resetPlayedPlatform)

interface Item {
  label?: string
  accelerator?: string
  submenu?: Item[]
}

/** The labels of the entries of the menu bar that hold `accelerator`. */
function holders(keyBindings: Record<string, string>, accelerator: string): Array<string | undefined> {
  const ctx = { now: 1, newId: () => 'id' }
  const state = reduce(createInitialState(ctx), { type: 'settings/update', patch: { keyBindings } }, ctx)
  const browser = new Proxy({}, { get: () => () => undefined })
  const lists = new Set(['closedWindows', 'windows', 'extensions'])
  const actions = new Proxy({}, { get: (_target, name) => (lists.has(String(name)) ? () => [] : () => false) })
  buildMenu(browser as never, { get: () => state } as never, actions as never)
  const flat = (items: Item[]): Item[] => items.flatMap((item) => [item, ...flat(Array.isArray(item.submenu) ? item.submenu : [])])
  return flat(electron.template as Item[])
    .filter((item) => item.accelerator === accelerator)
    .map((item) => item.label)
}

// A press that is the default of a command on macOS and of none on the system played: the command keeps its own default there.
const FREE_HERE: Array<[PlatformId, string, string]> = [
  ['win32', 'CmdOrCtrl+Alt+I', 'devTools'],
  ['win32', 'CmdOrCtrl+Alt+J', 'jsConsole'],
  ['win32', 'CmdOrCtrl+Alt+U', 'viewSource'],
  ['win32', 'CmdOrCtrl+Alt+A', 'archive'],
  ['linux', 'CmdOrCtrl+Alt+Down', 'nextTab']
]

describe('the menu bar away from macOS', () => {
  it.each(FREE_HERE)('on %s keeps the default of the system when a command takes %s (%s)', (system, chosen, command) => {
    played.id = system
    expect(findConflicts({ muteTab: chosen }, system)).toEqual({})
    const own = effectiveAccelerator(command, undefined, system)!
    expect(own).toBeTruthy()
    expect(holders({}, own).length).toBeGreaterThan(0)
    expect(holders({ muteTab: chosen }, own)).toEqual(holders({}, own))
  })

  it.each<PlatformId>(['win32', 'linux'])('on %s leaves a default press to the command the user gave it to, alone', (system) => {
    played.id = system
    expect(holders({}, 'Alt+1')).toHaveLength(1)
    expect(holders({ muteTab: 'Alt+1' }, 'Alt+1')).toEqual([t('menu.couper-le-son-de-l-onglet')])
  })
})
