// The mini window and a window of a web application hand their keys to the shared rules with the system they run on.

import { describe, expect, it, vi } from 'vitest'
import type { PlatformId } from '@shared/platform'

const system = vi.hoisted(() => ({ id: 'win32' }))
vi.mock('electron', () => ({ BrowserWindow: class {}, clipboard: {}, dialog: {}, ipcMain: { on: vi.fn() }, screen: {} }))
vi.mock('../platform', async (original) => {
  const actual = await original<typeof import('../platform')>()
  return { ...actual, currentPlatform: () => actual.createPlatform(system.id as PlatformId) }
})

const { LittleArc } = await import('./little')
const { WebAppWindows } = await import('./web-apps')

const input = (key: string, mods: Record<string, unknown> = {}) => ({ key, meta: false, shift: false, alt: false, control: false, ...mods })
type Shortcut = (this: unknown, target: unknown, press: unknown) => boolean

function run(kind: 'mini' | 'web app', press: unknown): string[] {
  const done: string[] = []
  const target = { state: { bar: false } }
  const self = {
    deps: { store: { get: () => ({ settings: { keyBindings: {} } }) } },
    windows: new Map([['a', target]]),
    act: (_: unknown, command: string) => done.push(command),
    openTools: (_: unknown, request: string) => done.push(request)
  }
  const owner = kind === 'mini' ? LittleArc : WebAppWindows
  const shortcut = (owner.prototype as unknown as { shortcut: Shortcut }).shortcut
  shortcut.call(self, kind === 'mini' ? target : 'a', press)
  return done
}

describe.each(['mini', 'web app'] as const)('the keys of a %s window', (kind) => {
  it.each(['win32', 'linux'] as const)('answer to Ctrl on %s', (id) => {
    system.id = id
    expect(run(kind, input('o', { control: true }))).toEqual(['open-in-main'])
    expect(run(kind, input('r', { control: true }))).toEqual(['reload'])
    expect(run(kind, input('I', { control: true, alt: true, shift: id === 'win32', code: 'KeyI' }))).toEqual(['tools'])
  })

  it('answer to Command on macOS', () => {
    system.id = 'darwin'
    expect(run(kind, input('r', { meta: true }))).toEqual(['reload'])
    expect(run(kind, input('r', { control: true }))).toEqual([])
    expect(run(kind, input('i', { meta: true, alt: true, code: 'KeyI' }))).toEqual(['tools'])
  })
})
