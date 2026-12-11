// A deleted profile leaves nothing of the sessions it had of its own in the containers (`container-<id>.<profile>`), and nothing of any other
// profile's, nor of the shared one, goes with them. Run on the real methods of the engine, over a folder of partitions on disk.

import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ userData: '', partitions: [] as string[], cleared: [] as string[], busy: '' }))
/** A session that takes every call of an erasure, and says which partition it was asked of. */
const named = (name: string): unknown => new Proxy(quiet() as object, { get: (target, prop) => (prop === 'clearData' ? async () => { if (name === held.busy) throw new Error('busy'); held.cleared.push(name) } : Reflect.get(target, prop)) })
const quiet = (): unknown => new Proxy({}, { get: (_target, prop) => (prop === 'then' ? undefined : prop === 'getStoragePath' ? () => null : prop === 'cookies' ? { get: async () => [], flushStore: async () => undefined } : () => Promise.resolve([])) })

vi.mock('electron', async () =>
  (await import('./electron-page.test-support')).electronStub({
    app: { getPath: () => held.userData },
    session: { defaultSession: quiet(), fromPartition: (name: string) => (held.partitions.push(name), named(name)) }
  })
)
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const FOLDERS = ['profile-b', 'profile-work', 'container-bank', 'container-bank.b', 'container-shop.b', 'container-bank.bb', 'container-bank.work', 'container-b']
const GONE = ['profile-b', 'container-bank.b', 'container-shop.b']
const roots: string[] = []

beforeEach(() => {
  held.userData = mkdtempSync(join(tmpdir(), 'lucium-profile-containers-'))
  roots.push(held.userData)
  held.partitions.length = 0
  held.cleared.length = 0
  held.busy = ''
  for (const folder of FOLDERS) mkdirSync(join(held.userData, 'Partitions', folder), { recursive: true })
})
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

function engineWith(containerScopes: Map<string, { erase: (name: string) => Promise<void> }> = new Map()) {
  return Object.assign(Object.create(ElectronEngine.prototype) as Record<string, unknown>, {
    containerScopes,
    loaded: new Map(),
    profiles: new Map(),
    known: new Map(),
    webStore: { uninstall: async () => undefined },
    siteIcons: { clear: () => undefined },
    resume: null
  })
}

describe('deleting a profile', () => {
  it('wipes the sessions it has in the containers, and no other', async () => {
    await methods['deleteProfileData']!.call(engineWith(), 'b')
    expect(held.partitions.filter((name) => name.includes('container-')).sort()).toEqual(['persist:container-bank.b', 'persist:container-shop.b'])
  })

  it('erases and closes the context still open, whatever the case of the folder, and leaves the others open', async () => {
    const own = vi.fn(async () => undefined)
    const other = vi.fn(async () => undefined)
    const open = new Map([['bank.B', { erase: own }], ['bank.work', { erase: other }]])
    await methods['deleteProfileData']!.call(engineWith(open), 'B')
    expect(own).toHaveBeenCalledTimes(1)
    expect(other).not.toHaveBeenCalled()
    expect([...open.keys()]).toEqual(['bank.work'])
    // Open, it was erased through its context: its partition is not opened a second time.
    expect(held.partitions).not.toContain('persist:container-bank.b')
    expect(held.partitions).toContain('persist:container-shop.b')
  })

  it('says it when a session could not be erased', async () => {
    const failing = new Map([['bank.b', { erase: async () => Promise.reject(new Error('kept')) }]])
    await expect(methods['deleteProfileData']!.call(engineWith(failing), 'b') as Promise<void>).rejects.toThrow('kept')
  })
})

describe('the folders of a retired profile, at the next launch', () => {
  it('go with its sessions in the containers, and no other profile’s', () => {
    expect(methods['removeRetiredProfiles']!.call(engineWith(), ['b'])).toEqual([])
    expect(FOLDERS.filter((folder) => !existsSync(join(held.userData, 'Partitions', folder)))).toEqual(GONE)
  })

  it('are all kept, and the id stays retired, while one of its container sessions is open', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(methods['removeRetiredProfiles']!.call(engineWith(new Map([['bank.b', { erase: async () => undefined }]])), ['b'])).toEqual(['b'])
    expect(FOLDERS.every((folder) => existsSync(join(held.userData, 'Partitions', folder)))).toBe(true)
  })
})

describe('clearing the data of a profile, which stays', () => {
  const containers = (): string[] => held.cleared.filter((name) => name.includes('container-')).sort()
  const clear = (...args: unknown[]) => methods['clearProfileData']!.call(engineWith(), ...args) as Promise<void>

  it('empties the sessions it has of its own in the containers, and no other', async () => {
    await clear('B')
    expect(containers()).toEqual(['persist:container-bank.b', 'persist:container-shop.b'])
    expect(FOLDERS.every((folder) => existsSync(join(held.userData, 'Partitions', folder)))).toBe(true)
  })

  it('empties the shared ones only when asked to', async () => {
    await clear('default')
    expect(containers()).toEqual([])
    await clear('default', [], true)
    expect(containers()).toEqual(['persist:container-b', 'persist:container-bank'])
  })

  it('empties a context still open once, under the name it is open with', async () => {
    await methods['clearProfileData']!.call(engineWith(new Map([['bank.B', { erase: async () => undefined }]])), 'b')
    expect(containers()).toEqual(['persist:container-bank.B', 'persist:container-shop.b'])
  })

  it('says it when a session kept its data, and still empties the others', async () => {
    held.busy = 'persist:container-bank.b'
    await expect(clear('b')).rejects.toThrow('busy')
    expect(containers()).toEqual(['persist:container-shop.b'])
  })
})
