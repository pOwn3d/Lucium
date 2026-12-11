// The answers of `chrome.action` and `chrome.notifications` are corrected by wrappers (ece-router.ts) that a profile must install: this checks
// the installation, on a profile made by the real `ensureProfile` over the real library.

import { describe, expect, it, vi } from 'vitest'
import { inertEngine, madeSessions } from '../profile-made.test-support'
import { routerOf } from './ece-router'

vi.mock('electron', async () => (await import('../profile-made.test-support')).profileElectron())
vi.mock('electron-chrome-extensions', async () => ({ ElectronChromeExtensions: (await import('../profile-made.test-support')).realLibrary() }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const ID = 'abcdefghijklmnopabcdefghijklmnop'
const event = { extension: { id: ID, name: 'Sonde', manifest: { name: 'Sonde', permissions: ['notifications'] } }, sender: { id: 5, getURL: () => `chrome-extension://${ID}/page.html`, isDestroyed: () => false }, type: 'frame' }

function handlersOfAProfile() {
  // A session of its own for each: the library takes one instance per session.
  madeSessions.clear()
  const engine = Object.assign(
    Object.create(ElectronEngine.prototype) as Record<string, unknown>,
    inertEngine({
      extensionNets: new WeakMap(),
      forgottenListeners: [],
      extensionPaths: new Set(),
      optionalGrants: { effective: vi.fn(), forget: vi.fn() },
      extensionLedger: () => ({ idOfPath: () => undefined, rememberPath: vi.fn(), netChoices: () => undefined, keepNetChoices: vi.fn() }),
      announceLifecycle: vi.fn(),
      isDisabled: () => false,
      installShims: () => undefined,
      installPatches: () => undefined,
      relays: { close: vi.fn() },
      contextGone: vi.fn(),
      extensionsChanged: vi.fn(),
      webStore: { addProfile: vi.fn(), stored: vi.fn(async () => []), hasStored: () => false, suspendForSession: vi.fn() },
      loadFirst: vi.fn(async () => undefined)
    })
  )
  methods['ensureProfile']!.call(engine, 'p')
  const profile = (engine['profiles'] as Map<string, { extensions: unknown }>).get('p')!
  const router = routerOf(profile.extensions as never)
  return (name: string, ...args: unknown[]) => Promise.resolve(router.handlers.get(name)!.callback(event as never, ...args))
}

describe('the corrected answers in a profile', () => {
  it('gives chrome.action an empty badge, not nothing, for what was never set', async () => {
    expect(await handlersOfAProfile()('browserAction.getBadgeText', {})).toBe('')
  })

  it('lists the notifications in an object', async () => {
    expect(await handlersOfAProfile()('notifications.getAll')).toEqual({})
  })
})
