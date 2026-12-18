// « Redémarrer sans extensions » (`--no-extensions`) crosses the engine port: with it, a profile made by the real `ensureProfile` loads nothing, neither a folder
// loaded by hand nor an extension of the Web Store, and the Web Store neither reads its folder nor schedules an update nor clears a staging folder.

import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { inertEngine, madeSessions } from '../profile-made.test-support'
import { expectMode } from '../windows.test-support'

vi.mock('electron', async () => (await import('../profile-made.test-support')).profileElectron())
vi.mock('electron-chrome-extensions', async () => ({ ElectronChromeExtensions: (await import('../profile-made.test-support')).realLibrary() }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const { WebStore } = await import('./web-store')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

function profileMade(off: boolean) {
  madeSessions.clear()
  const loadFirst = vi.fn(async () => undefined)
  const stored = vi.fn(async () => [{ id: 'abcdefghijklmnopabcdefghijklmnop', path: '/store/ext' }])
  const engine = Object.assign(
    Object.create(ElectronEngine.prototype) as Record<string, unknown>,
    inertEngine({
      extensionNets: new WeakMap(),
      forgottenListeners: [],
      extensionPaths: new Set(['/by-hand']),
      optionalGrants: { effective: vi.fn(), forget: vi.fn() },
      extensionLedger: () => ({ idOfPath: () => undefined, rememberPath: vi.fn(), netChoices: () => undefined, keepNetChoices: vi.fn() }),
      announceLifecycle: vi.fn(),
      isDisabled: () => false,
      installShims: () => undefined,
      installPatches: () => undefined,
      relays: { close: vi.fn() },
      contextGone: vi.fn(),
      extensionsChanged: vi.fn(),
      webStore: { addProfile: vi.fn(), stored, suspendForSession: vi.fn() },
      loadFirst
    })
  )
  if (off) (engine as unknown as { disableExtensionsForSession(): void }).disableExtensionsForSession()
  methods['ensureProfile']!.call(engine, 'p')
  return { loadFirst, stored }
}

describe('a profile made in a session without extensions', () => {
  it('loads no folder and reads no Web Store extension', () => {
    const { loadFirst, stored } = profileMade(true)
    expect(loadFirst).not.toHaveBeenCalled()
    expect(stored).not.toHaveBeenCalled()
  })

  it('a normal session still loads both', () => {
    const { loadFirst, stored } = profileMade(false)
    expect(stored).toHaveBeenCalledWith('p')
    expect(loadFirst).toHaveBeenCalledWith('p', expect.anything(), '/by-hand', undefined)
  })
})

describe('the Web Store in a session without extensions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lucium-noext-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const make = () => new WebStore({ userData: () => dir, ledger: () => ({ lastUpdateCheck: () => 0, recordUpdateCheck: vi.fn() }), notify: vi.fn() } as never)

  it('schedules no update, answers no installed extension, and refuses a scheduled check', async () => {
    const store = make()
    store.suspendForSession()
    store.configure({ install: true, updates: 'daily' })
    expect(store.isScheduled()).toBe(false)
    expect(await store.checkIfDue(Date.now())).toBeNull()
    mkdirSync(join(dir, 'WebStoreExtensions', 'p', 'abcdefghijklmnopabcdefghijklmnop', '1.0_0'), { recursive: true })
    writeFileSync(join(dir, 'WebStoreExtensions', 'p', 'abcdefghijklmnopabcdefghijklmnop', '1.0_0', 'manifest.json'), '{}')
    expect(await store.stored('p')).toEqual([])
  })

  // configure() starts clearStaging() (which also closes the store folder) without waiting for it: the spy sees the call and hands back its promise, which the test waits for.
  const staged = (suspended: boolean) => {
    const root = mkdtempSync(join(tmpdir(), 'lucium-noext-staging-'))
    const left = join(root, 'WebStoreStaging', 'left-by-an-install')
    mkdirSync(left, { recursive: true })
    mkdirSync(join(root, 'WebStoreExtensions'), { mode: 0o755 })
    chmodSync(join(root, 'WebStoreExtensions'), 0o755)
    const clearing = vi.spyOn(WebStore.prototype, 'clearStaging')
    const store = new WebStore({ userData: () => root } as never)
    if (suspended) store.suspendForSession()
    store.configure({ install: true, updates: 'manual' })
    return { root, left, clearing, storeFolder: join(root, 'WebStoreExtensions') }
  }
  afterEach(() => vi.restoreAllMocks())

  it('writes nothing in its folders: clearStaging is not called, the staging folder is kept and the store folder keeps its mode', () => {
    const { root, left, clearing, storeFolder } = staged(true)
    expect(clearing).not.toHaveBeenCalled()
    expect(existsSync(left)).toBe(true)
    // POSIX modes only: Windows reports the same bits whatever was done (windows.test-support.ts); the spy above holds there too.
    expectMode(storeFolder, 0o755)
    rmSync(root, { recursive: true, force: true })
  })

  it('a normal session does clear the staging folder and closes the store folder (so the check above can fail)', async () => {
    const { root, left, clearing, storeFolder } = staged(false)
    expect(clearing).toHaveBeenCalledTimes(1)
    // The clearing's own end, not a delay: a loaded machine takes longer than any fixed one.
    await clearing.mock.results[0]!.value
    expect(existsSync(left)).toBe(false)
    expectMode(storeFolder, 0o700)
    rmSync(root, { recursive: true, force: true })
  })

  it('a normal session still schedules its updates', () => {
    const store = make()
    store.configure({ install: true, updates: 'daily' })
    expect(store.isScheduled()).toBe(true)
    store.configure({ install: false, updates: 'manual' })
  })
})
