// The folder shared by the Macs of one person (docs/etude-synchro-mac.md §5 to §7): Macs of this code, each with its own state, data folder, keychain and clock, write and
// read real sealed files in one real temporary folder. What is asserted is what a person would see: the same spaces and tabs on every Mac whatever the order of the readings,
// nothing written while the switch is off, nothing written outside the folder, and every abuse of §7 refused with nothing of it taken.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SidebarState, TabItem } from '@shared/model'
import type { PlatformId } from '@shared/platform'
import { reduce } from '@shared/sidebar'
import type { ScryptParams } from '../export-crypto'
import { MacSyncError, type MacSyncLimits } from '../mac-sync-file'
import { takePersistenceNotices } from '../persistence-notices'
import { tempDir } from '../temp-dir'
import { BaseStore } from './bases'
import { FolderCodeError, MARKS_DELAY_MS, MacFolderSync, folderFileName, nodeFolderFs, type FolderFs, type FolderRead, type FolderStatus, type FolderTimers } from './mac-folder'
import { FOLDER_PHRASE_MAX, newFolderCode } from './folder-code'
import { MAX_INVALID_PROOFS, REFUSAL_MS } from './limits'
import { MarkStore } from './mark-store'
import type { SecretBox } from './secret-box'
import { NOW, stateOf, type Seed } from './session-rig.test-support'
import { guardSyncMemory } from './state-guard'
import { SyncStore } from './sync-store'

// Real work (scrypt, TLS, the real extension library): the default 5 s is passed on a loaded machine.
vi.setConfig({ testTimeout: 30_000 })

const CHEAP: ScryptParams = { N: 2 ** 14, r: 8, p: 1 }
const PHRASE = 'une phrase de groupe assez longue'
const OTHER_PHRASE = 'une autre phrase tout aussi longue'

let logged: string[] = []
beforeEach(() => {
  logged = []
  for (const method of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')))
})
afterEach(() => vi.restoreAllMocks())

/** The keychain of one machine: what it seals, only it opens (safeStorage seals with a key of this Mac's keychain). */
const keychainOf = (machine: string): SecretBox => ({
  available: () => true,
  seal: (plain) => Buffer.from(`${machine}:${plain.toString('base64')}`),
  open: (sealed) => {
    const text = sealed.toString()
    if (!text.startsWith(`${machine}:`)) throw new Error('sealed by another keychain')
    return Buffer.from(text.slice(machine.length + 1), 'base64')
  }
})

/** Timers run by hand: the delay of the marks after a gesture, nothing else unless asked. */
class HandTimers implements FolderTimers {
  pending = new Map<number, { run: () => void; ms: number }>()
  private next = 1
  set(run: () => void, ms: number): unknown {
    const handle = this.next++
    this.pending.set(handle, { run, ms })
    return { handle, unref: () => undefined }
  }
  clear(handle: unknown): void {
    this.pending.delete((handle as { handle: number }).handle)
  }
  runDelay(ms: number): void {
    for (const [handle, timer] of [...this.pending]) {
      if (timer.ms !== ms) continue
      this.pending.delete(handle)
      timer.run()
    }
  }
}

/** One Mac: its state moves only through the reducer; its data folder, keychain and clock are its own; the folder is shared. */
class Mac {
  state: SidebarState
  readonly data = tempDir('lucium-folder-mac-')
  readonly timers = new HandTimers()
  readonly listeners = new Set<() => void>()
  readonly applied: unknown[] = []
  readonly locked = new Set<string>()
  clock = NOW
  appLocked = false
  readonly store: SyncStore
  readonly bases = new BaseStore(this.data)
  readonly marks = new MarkStore(join(this.data, 'mac-folder-marks.json'))
  folder: MacFolderSync
  /** The identifier this Mac takes when it makes a new one (its own, unless a test says otherwise). */
  newId = (): string => this.id
  limits: Partial<MacSyncLimits> | undefined = undefined
  /** Called while this Mac seals its file (before the key is derived): a test locks the application there. */
  duringSeal: (() => void) | null = null
  /** The keychain refuses to seal. */
  sealRefused = false

  constructor(
    public id: string,
    seed: Seed,
    readonly shared: string,
    public machine = id,
    fs: FolderFs = nodeFolderFs,
    platform?: PlatformId
  ) {
    this.state = stateOf(seed)
    this.store = new SyncStore(join(this.data, 'sync.json'), platform)
    this.folder = this.make(fs)
  }

  make(fs: FolderFs = nodeFolderFs, stateHeld = false): MacFolderSync {
    return new MacFolderSync({
      stateHeld,
      store: this.store,
      // The keychain of the machine as it is at each call: a test changes `machine` while a key is being derived.
      box: { available: () => true, seal: (plain) => {
        if (this.sealRefused) throw new Error('refused')
        return keychainOf(this.machine).seal(plain)
      }, open: (sealed) => keychainOf(this.machine).open(sealed) },
      host: {
        state: () => this.state,
        apply: (patch) => {
          this.applied.push(patch)
          this.change(reduce(this.state, { type: 'sync/apply', patch }, { now: this.clock, newId: () => 'made' }))
        },
        isSpaceLocked: (spaceId) => this.locked.has(spaceId),
        isAppLocked: () => this.appLocked
      },
      subscribe: (listener) => {
        this.listeners.add(listener)
        return () => this.listeners.delete(listener)
      },
      marks: this.marks,
      bases: this.bases,
      deviceName: () => `Mac ${this.id}`,
      now: () => this.clock,
      fs,
      timers: this.timers,
      newId: () => this.newId(),
      ...(this.limits !== undefined ? { limits: this.limits } : {}),
      seal: {
        params: CHEAP,
        random: (bytes) => {
          this.duringSeal?.()
          return randomBytes(bytes)
        }
      }
    })
  }

  private change(next: SidebarState): void {
    this.state = next
    for (const listener of [...this.listeners]) listener()
  }

  /** The person changes a tab at `at`: the marks take the time of the gesture (sync-tracker.ts). */
  edit(tabId: string, fields: Partial<TabItem>, at: number): void {
    this.clock = at
    this.change({ ...this.state, tabs: this.state.tabs.map((tab) => (tab.id === tabId ? { ...tab, ...fields } : tab)) })
    this.timers.runDelay(MARKS_DELAY_MS)
  }

  /** Switched on, in the shared folder, with the phrase of the group. */
  async join(options: { create: boolean; phrase?: string }): Promise<FolderStatus> {
    this.folder.start()
    this.folder.setEnabled(true)
    await this.folder.chooseFolder(async () => this.shared)
    this.folder.setPassphrase(options.phrase ?? PHRASE, { create: options.create })
    return this.folder.readNow()
  }

  read = (at?: number): Promise<FolderStatus> => {
    if (at !== undefined) this.clock = at
    return this.folder.readNow()
  }

  tab = (id: string): TabItem | undefined => this.state.tabs.find((tab) => tab.id === id)
  /** What a person sees of the spaces and tabs, in a fixed order. */
  view = (): unknown => ({
    spaces: this.state.spaces.map((space) => [space.id, space.name]).sort(),
    tabs: this.state.tabs.map((tab) => [tab.id, tab.spaceId, tab.customTitle ?? null, tab.icon ?? null, tab.keepAwake ?? false]).sort()
  })
  file = (): string => join(this.shared, folderFileName(this.id))
}

/** Counts every call to the disk of the folder. */
const spyFs = (): FolderFs & { calls: string[] } => {
  const calls: string[] = []
  return {
    calls,
    isFolder: (path) => (calls.push('isFolder'), nodeFolderFs.isFolder(path)),
    list: (path) => (calls.push('list'), nodeFolderFs.list(path)),
    read: (path, max) => (calls.push('read'), nodeFolderFs.read(path, max)),
    write: (path, text) => (calls.push('write'), nodeFolderFs.write(path, text))
  }
}

const sharedFolder = (): { root: string; folder: string } => {
  const root = tempDir('lucium-folder-root-')
  const folder = join(root, 'Dossier partagé')
  writeFileSync(join(root, 'voisin.txt'), 'à ne pas toucher')
  mkdirSync(folder)
  return { root, folder }
}

const three = (folder: string): Mac[] => [
  new Mac('mac-a', { spaces: [{ id: 'sa', name: 'Travail' }], tabs: [{ id: 'ta', spaceId: 'sa' }] }, folder),
  new Mac('mac-b', { spaces: [{ id: 'sb', name: 'Maison' }], tabs: [{ id: 'tb', spaceId: 'sb' }] }, folder),
  new Mac('mac-c', { spaces: [{ id: 'sc', name: 'Voyage' }], tabs: [{ id: 'tc', spaceId: 'sc' }] }, folder)
]

const permutations = <T>(items: T[]): T[][] => (items.length <= 1 ? [items] : items.flatMap((item, index) => permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest])))

describe('off by default: nothing is read, written or listed', () => {
  it('starts OFF, and while it is off, without a folder or without a phrase, the disk of the folder is never touched and no timer runs', async () => {
    const { folder } = sharedFolder()
    const fs = spyFs()
    const mac = new Mac('mac-a', {}, folder, 'mac-a', fs)
    expect(mac.store.macFolder()).toEqual({ enabled: false, path: null, sealedId: null, sequence: 0, seen: {}, keepPhrase: false, sealedSecret: null })
    mac.folder.start()
    mac.folder.setPassphrase(PHRASE, { create: true })
    await mac.folder.chooseFolder(async () => folder)
    expect((await mac.read()).state).toBe('off')
    expect(mac.listeners.size).toBe(0)
    expect(mac.timers.pending.size).toBe(0)
    // On, but the phrase is not given yet.
    mac.folder.forgetPassphrase()
    expect(mac.folder.isOn()).toBe(false)
    mac.folder.setEnabled(true)
    expect(mac.folder.isOn()).toBe(true)
    expect((await mac.read()).state).toBe('no-passphrase')
    // On, a phrase, no folder.
    await mac.folder.chooseFolder(async () => null)
    const bare = new Mac('mac-b', {}, folder, 'mac-b', fs)
    bare.folder.start()
    bare.folder.setEnabled(true)
    bare.folder.setPassphrase(PHRASE, { create: true })
    expect((await bare.read()).state).toBe('no-folder')
    expect(fs.calls).toEqual([])
    expect(readdirSync(folder)).toEqual([])
    // Switched off again: every listener and timer goes.
    mac.folder.setEnabled(false)
    expect(mac.listeners.size).toBe(0)
    expect(mac.timers.pending.size).toBe(0)
  })

  it('has no way to the network: the module imports no network module', () => {
    const source = readFileSync(join(__dirname, 'mac-folder.ts'), 'utf8')
    const imports = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1])
    expect(imports.filter((name) => /^(node:)?(net|http|https|http2|dns|tls|dgram)$|^electron$/.test(name ?? ''))).toEqual([])
  })
})

describe('three Macs in one folder converge, whatever the order of the readings', () => {
  it.each(permutations([0, 1, 2]))('order %j', async (...order) => {
    const { root, folder } = sharedFolder()
    const macs = three(folder)
    const [a, b, c] = macs as [Mac, Mac, Mac]
    await a.join({ create: true })
    await b.join({ create: false })
    await c.join({ create: false })
    // Each one changes something, without reading the others.
    a.edit('ta', { customTitle: 'Rapport' }, NOW + 1000)
    b.edit('tb', { icon: '📚' }, NOW + 2000)
    c.edit('tc', { keepAwake: true }, NOW + 3000)
    for (const round of [1, 2]) for (const index of order) await macs[index]!.read(NOW + 10_000 * round + index)
    const seen = macs.map((mac) => mac.view())
    expect(seen[1]).toEqual(seen[0])
    expect(seen[2]).toEqual(seen[0])
    expect(a.tab('ta')?.customTitle).toBe('Rapport')
    expect(a.tab('tb')?.icon).toBe('📚')
    expect(a.tab('tc')?.keepAwake).toBe(true)
    expect(a.view()).toMatchObject({ spaces: [['sa', 'Travail'], ['sb', 'Maison'], ['sc', 'Voyage']] })
    // The status says « 2 fichiers lus, 0 illisible ».
    expect(await c.read(NOW + 40_000)).toMatchObject({ state: 'ok', read: 2, unreadable: 0, notDownloaded: 0, oldVersions: 0 })
    // Nothing outside the folder; in it, one file per Mac and nothing else.
    expect(readdirSync(root).sort()).toEqual(['Dossier partagé', 'voisin.txt'])
    expect(readFileSync(join(root, 'voisin.txt'), 'utf8')).toBe('à ne pas toucher')
    expect(readdirSync(folder).sort()).toEqual(macs.map((mac) => folderFileName(mac.id)).sort())
  })
})

// A PC of Windows, played from any machine (AGENTS.md §1: no application is started; the platform is handed to the store, the disk is a memory one). What is asserted is
// what the folder does with the paths of Windows: a drive path with spaces and accents is taken, the file lands inside it under its plain name, and a path of another system
// or one with a `..` part is refused with nothing read or written.
describe('a folder on a Windows PC', () => {
  /** A disk in memory: the files of one folder, keyed by the path the folder builds. */
  const memoryDisk = (folder: string): FolderFs & { files: Map<string, string>; touched: string[] } => {
    const files = new Map<string, string>()
    const touched: string[] = []
    return {
      files,
      touched,
      isFolder: (path) => path === folder,
      list: (path) => (path === folder ? [...files.keys()].map((key) => key.slice(join(folder, 'x').length - 1)) : null),
      read: (path) => {
        touched.push(path)
        const text = files.get(path)
        return text === undefined ? { ok: false, reason: 'gone' } : { ok: true, bytes: Buffer.from(text) }
      },
      write: (path, text) => void (touched.push(path), files.set(path, text))
    }
  }
  const FOLDER = 'C:\\Users\\Zoé\\OneDrive - Société\\Lucium'

  it('is taken as a drive path, written inside as lucium-sync-<id>.json only, and read by the other PC', async () => {
    const disk = memoryDisk(FOLDER)
    const a = new Mac('pc-a', { spaces: [{ id: 'sa', name: 'Travail' }], tabs: [{ id: 'ta', spaceId: 'sa' }] }, FOLDER, 'pc-a', disk, 'win32')
    const b = new Mac('pc-b', { spaces: [{ id: 'sb', name: 'Maison' }], tabs: [{ id: 'tb', spaceId: 'sb' }] }, FOLDER, 'pc-b', disk, 'win32')
    expect(await a.join({ create: true })).toMatchObject({ state: 'ok' })
    expect(await b.join({ create: false })).toMatchObject({ state: 'ok' })
    await a.read(NOW + 10_000)
    expect(a.store.macFolder().path).toBe(FOLDER)
    expect([...disk.files.keys()].sort()).toEqual([join(FOLDER, 'lucium-sync-pc-a.json'), join(FOLDER, 'lucium-sync-pc-b.json')])
    expect(disk.touched.every((path) => path.startsWith(FOLDER))).toBe(true)
    expect(a.view()).toEqual(b.view())
    expect(a.view()).toMatchObject({ spaces: [['sa', 'Travail'], ['sb', 'Maison']] })
  })

  it.each([
    ['a path of macOS', '/Users/example/Lucium'],
    ['a path with no drive', '\\Users\\example\\Lucium'],
    ['a path that climbs', 'C:\\Users\\example\\..\\Autre']
  ])('refuses %s as the folder: nothing is chosen, read or written', async (_name, bad) => {
    const disk = memoryDisk(bad)
    const a = new Mac('pc-a', { spaces: [{ id: 'sa', name: 'Travail' }], tabs: [{ id: 'ta', spaceId: 'sa' }] }, bad, 'pc-a', disk, 'win32')
    a.folder.start()
    a.folder.setEnabled(true)
    await expect(a.folder.chooseFolder(async () => bad)).rejects.toThrow('absolute path')
    a.folder.setPassphrase(PHRASE, { create: true })
    expect(await a.folder.readNow()).toMatchObject({ state: 'no-folder' })
    expect(a.store.macFolder().path).toBeNull()
    expect(disk.touched).toEqual([])
    expect(disk.files.size).toBe(0)
  })
})

describe('§6: the same pinned tab changed on two Macs that do not see each other', () => {
  const seed: Seed = { spaces: [{ id: 'S' }], tabs: [{ id: 'T', spaceId: 'S', customTitle: 'Docs', icon: '📄', keepAwake: false }] }

  it.each([['BUR', 'POR'], ['POR', 'BUR']])('ends as « Docs perso », 📚, kept awake on both, when %s reads first', async (first, second) => {
    const { folder } = sharedFolder()
    const bureau = new Mac('BUR', seed, folder)
    const portable = new Mac('POR', seed, folder)
    // The base: both read each other once.
    await bureau.join({ create: true })
    await portable.join({ create: false })
    await bureau.read(NOW + 5000)
    bureau.edit('T', { customTitle: 'Docs équipe' }, 1_790_000_010_250)
    bureau.edit('T', { keepAwake: true }, 1_790_000_012_000)
    portable.edit('T', { customTitle: 'Docs perso' }, 1_790_000_020_100)
    portable.edit('T', { icon: '📚' }, 1_790_000_021_000)
    const macs = { BUR: bureau, POR: portable }
    const one = macs[first as 'BUR']
    const other = macs[second as 'BUR']
    // Each writes its file of the gestures (the other's file it reads is the old one, already taken)...
    await one.read(1_790_000_030_000)
    // ...the other reads it, merges and writes; the first reads that.
    await other.read(1_790_000_031_000)
    await one.read(1_790_000_032_000)
    for (const mac of [bureau, portable]) expect(mac.tab('T')).toMatchObject({ customTitle: 'Docs perso', icon: '📚', keepAwake: true })
    // Idempotent: more readings change nothing.
    await other.read(1_790_000_033_000)
    await one.read(1_790_000_034_000)
    expect(portable.view()).toEqual(bureau.view())
    expect(bureau.tab('T')).toMatchObject({ customTitle: 'Docs perso', icon: '📚', keepAwake: true })
  })
})

describe('§7 abuse 3: an older file put back, and a clone', () => {
  it('refuses an older file of a Mac put back over a newer one, and takes nothing of it', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main', customTitle: 'Un' }] }, folder)
    const b = new Mac('mac-b', {}, folder)
    await a.join({ create: true })
    await b.join({ create: false })
    const kept = join(tempDir('lucium-folder-copy-'), 'old.json')
    copyFileSync(a.file(), kept)
    a.edit('t1', { customTitle: 'Deux' }, NOW + 1000)
    await a.read(NOW + 2000)
    await b.read(NOW + 3000)
    expect(b.tab('t1')?.customTitle).toBe('Deux')
    // The copy of the folder from before is put back.
    copyFileSync(kept, a.file())
    const status = await b.read(NOW + 4000)
    expect(status).toMatchObject({ oldVersions: 1, read: 0 })
    expect(status.files).toEqual([expect.objectContaining({ id: 'mac-a', state: 'old-version', sequence: 1 })])
    expect(b.tab('t1')?.customTitle).toBe('Deux')
  })

  it('does not take again the file it already took when it is read again after a launch, and does not call it old', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder)
    const b = new Mac('mac-b', {}, folder)
    await a.join({ create: true })
    await b.join({ create: false })
    const before = b.applied.length
    b.folder.dispose()
    b.folder = b.make()
    const status = await b.join({ create: false })
    expect(status.files).toEqual([expect.objectContaining({ id: 'mac-a', state: 'read' })])
    expect(b.applied.length).toBe(before)
  })

  it('stops writing when a file under its own identifier is newer than the last one it wrote (a profile copied with its keychain)', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder)
    await a.join({ create: true })
    // The same profile and the same keychain on a second Mac: same identifier, same sequence.
    const twin = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main', customTitle: 'Jumeau' }] }, folder)
    copyFileSync(join(a.data, 'sync.json'), join(twin.data, 'sync.json'))
    twin.folder = twin.make()
    Object.assign(twin, { store: new SyncStore(join(twin.data, 'sync.json')) })
    twin.folder = twin.make()
    expect((await twin.join({ create: false })).wrote).toBe(true)
    const theirs = readFileSync(a.file(), 'utf8')
    a.edit('t1', { customTitle: 'Original' }, NOW + 1000)
    const status = await a.read(NOW + 2000)
    expect(status.state).toBe('clone')
    expect(status.wrote).toBe(false)
    expect(readFileSync(a.file(), 'utf8')).toBe(theirs)
    expect(logged.some((line) => line.includes('another Mac uses this identity'))).toBe(true)
  })

  it('does not make an identifier of its own when its keychain cannot open the sealed one (a profile copied to another Mac): nothing is read or written until the person asks', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder)
    await a.join({ create: true })
    const theirs = readFileSync(a.file(), 'utf8')
    const copy = new Mac('mac-copy', {}, folder, 'another-machine')
    copyFileSync(join(a.data, 'sync.json'), join(copy.data, 'sync.json'))
    Object.assign(copy, { store: new SyncStore(join(copy.data, 'sync.json')) })
    copy.folder = copy.make()
    const sealed = copy.store.macFolder().sealedId
    const status = await copy.join({ create: false })
    expect(status).toMatchObject({ state: 'identity-unreadable', wrote: false, read: 0 })
    // The files are only named, for the person (card 5): nothing of them is taken.
    expect(status.files.map((file) => file.state)).toEqual(['listed'])
    expect(copy.applied).toEqual([])
    expect(readdirSync(folder)).toEqual([folderFileName('mac-a')])
    expect(readFileSync(a.file(), 'utf8')).toBe(theirs)
    expect(copy.store.macFolder()).toMatchObject({ sealedId: sealed, sequence: 1 })
    expect(logged.filter((line) => line.includes('cannot be opened on this Mac'))).toHaveLength(1)
    // The person asks for an identity of its own (the page of card 5): this Mac joins the group under it, and the file of the other Mac is left as it is.
    copy.folder.newIdentity()
    expect(await copy.read()).toMatchObject({ state: 'ok', wrote: true })
    expect(readdirSync(folder).sort()).toEqual([folderFileName('mac-a'), folderFileName('mac-copy')])
    expect(copy.store.macFolder().sequence).toBe(1)
    expect(readFileSync(a.file(), 'utf8')).toBe(theirs)
  })

  it('leaves no file behind when the keychain refuses for a while: four Macs, one of them cannot open its identifier, then can again, and goes on under its own', async () => {
    const { folder } = sharedFolder()
    const [a, b, c] = three(folder) as [Mac, Mac, Mac]
    const d = new Mac('mac-d', {}, folder)
    await a.join({ create: true })
    await b.join({ create: false })
    await c.join({ create: false })
    expect((await d.join({ create: false })).state).toBe('ok')
    expect(readdirSync(folder)).toHaveLength(4)
    const before = d.store.macFolder()
    // Another keychain answers (a keychain made again, a restore): a new identifier made on the spot would be a fifth file and stop this Mac at « too many files ».
    d.machine = 'keychain-made-again'
    d.newId = () => 'mac-d-again'
    d.folder.dispose()
    d.folder = d.make()
    expect(await d.join({ create: false })).toMatchObject({ state: 'identity-unreadable', wrote: false })
    expect(d.store.macFolder()).toMatchObject({ sealedId: before.sealedId, sequence: before.sequence })
    expect(readdirSync(folder).sort()).toEqual(['mac-a', 'mac-b', 'mac-c', 'mac-d'].map(folderFileName))
    // The keychain answers again: it is the same Mac, with the same file.
    d.machine = 'mac-d'
    d.folder.dispose()
    d.folder = d.make()
    expect(await d.join({ create: false })).toMatchObject({ state: 'ok', read: 3 })
    expect(readdirSync(folder).sort()).toEqual(['mac-a', 'mac-b', 'mac-c', 'mac-d'].map(folderFileName))
    expect(d.store.macFolder().sealedId).toBe(before.sealedId)
  })
})

describe('the passphrase', () => {
  it('a Mac whose phrase opens no file of the folder writes nothing, even when it says it starts a group: a typo makes no second group', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    const b = new Mac('mac-b', {}, folder)
    for (const create of [false, true]) {
      const status = await b.join({ create, phrase: OTHER_PHRASE })
      expect(status).toMatchObject({ state: 'not-joined', wrote: false, read: 0, unreadable: 1 })
      expect(status.files).toEqual([{ id: 'mac-a', state: 'wrong-passphrase' }])
    }
    expect(readdirSync(folder)).toEqual([folderFileName('mac-a')])
  })

  it('does not open again a file that did not open, while its bytes are the same (no key derived in a loop)', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    const b = new Mac('mac-b', {}, folder)
    await b.join({ create: false, phrase: OTHER_PHRASE })
    const opened = (): number => logged.filter((line) => line.includes('the file of mac-a is not read')).length
    expect(opened()).toBe(1)
    await b.read(NOW + 1000)
    await b.read(NOW + 2000)
    expect(opened()).toBe(1)
  })

  it('is forgotten at the lock and at the quit: nothing is read or written until it is given again', async () => {
    const { folder } = sharedFolder()
    const fs = spyFs()
    const a = new Mac('mac-a', {}, folder, 'mac-a', fs)
    await a.join({ create: true })
    a.folder.lockChanged(true)
    expect(a.folder.hasPassphrase()).toBe(false)
    let calls = fs.calls.length
    a.folder.lockChanged(false)
    expect((await a.read(NOW + 1000)).state).toBe('no-passphrase')
    expect(fs.calls.length).toBe(calls)
    a.folder.setPassphrase(PHRASE, { create: false })
    expect((await a.read(NOW + 2000)).state).toBe('ok')
    calls = fs.calls.length
    a.folder.dispose()
    expect(a.folder.hasPassphrase()).toBe(false)
    expect((await a.read(NOW + 3000)).state).toBe('no-passphrase')
    expect(fs.calls.length).toBe(calls)
  })

  it('is written nowhere: neither sync.json, the marks, the bases, the files of the folder, the status, a log line nor an error message', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder)
    const b = new Mac('mac-b', {}, folder)
    await a.join({ create: true })
    await b.join({ create: false, phrase: OTHER_PHRASE })
    await b.join({ create: false })
    let error: unknown
    try {
      a.folder.setPassphrase('court', { create: false })
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(MacSyncError)
    const everything = [
      ...[a, b].flatMap((mac) => readdirSync(mac.data).map((name) => readFileSync(join(mac.data, name), 'utf8'))),
      ...readdirSync(folder).map((name) => readFileSync(join(folder, name), 'utf8')),
      JSON.stringify([a.folder.status(), b.folder.status()]),
      ...logged,
      String((error as Error).message)
    ].join('\n')
    for (const phrase of [PHRASE, OTHER_PHRASE, 'court']) expect(everything).not.toContain(phrase)
    expect(readFileSync(join(a.data, 'sync.json'), 'utf8')).toContain('"macFolder"')
  })
})

describe('what is read of the folder', () => {
  it('says a file whose content is not on the disk yet is not downloaded, and reads nothing of it', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    // A file with a size and no block on the disk: what a folder whose files are fetched on demand shows.
    const away = join(folder, folderFileName('mac-away'))
    writeFileSync(away, '')
    truncateSync(away, 4096)
    const status = await a.read(NOW + 1000)
    // Windows gives no block count to tell by (mac-folder.ts): the file is read there, holds nothing but zeros and is refused.
    const state = process.platform === 'win32' ? 'unreadable' : 'not-downloaded'
    expect(status).toMatchObject(state === 'unreadable' ? { notDownloaded: 0, unreadable: 1 } : { notDownloaded: 1, unreadable: 0 })
    expect(status.files).toEqual([{ id: 'mac-away', state }])
  })

  it('does not follow a link put under the name of a Mac, even to a good file of the group', async () => {
    const { root, folder } = sharedFolder()
    const elsewhere = join(root, 'ailleurs')
    mkdirSync(elsewhere)
    const c = new Mac('mac-c', { tabs: [{ id: 'secret-tab', spaceId: 'sp-main' }] }, elsewhere)
    await c.join({ create: true })
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    symlinkSync(c.file(), join(folder, folderFileName('mac-c')))
    const status = await a.read(NOW + 1000)
    expect(status.files).toEqual([{ id: 'mac-c', state: 'unreadable' }])
    expect(a.tab('secret-tab')).toBeUndefined()
  })

  it('refuses a file under the name of one Mac written by another', async () => {
    const { root, folder } = sharedFolder()
    const elsewhere = join(root, 'ailleurs')
    mkdirSync(elsewhere)
    const c = new Mac('mac-c', { tabs: [{ id: 'ct', spaceId: 'sp-main' }] }, elsewhere)
    await c.join({ create: true })
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    copyFileSync(c.file(), join(folder, folderFileName('mac-d')))
    const status = await a.read(NOW + 1000)
    expect(status.files).toEqual([{ id: 'mac-d', state: 'unreadable' }])
    expect(a.tab('ct')).toBeUndefined()
  })

  it('refuses an identifier that is not a file name: nothing is written outside the folder', async () => {
    const { root, folder } = sharedFolder()
    const a = new Mac('../dehors', {}, folder)
    await expect(a.join({ create: true })).rejects.toThrow('not a file name')

    expect(readdirSync(root).sort()).toEqual(['Dossier partagé', 'voisin.txt'])
    expect(readdirSync(folder)).toEqual([])
  })

  it('says in the log that a reading it started on its own failed (a folder the system refuses to list)', async () => {
    const { folder } = sharedFolder()
    const refusing: FolderFs = {
      ...nodeFolderFs,
      list: () => {
        throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
      }
    }
    const a = new Mac('mac-a', {}, folder, 'mac-a', refusing)
    await expect(a.join({ create: true })).rejects.toThrow('EACCES')
    await vi.waitFor(() => expect(logged.some((line) => line.includes('[mac-folder] the reading of the folder failed') && line.includes('EACCES'))).toBe(true))
  })

  it('says the folder is missing when it is gone (a disk taken out), and creates nothing', async () => {
    const { root, folder } = sharedFolder()
    const a = new Mac('mac-a', {}, join(root, 'disque-absent'))
    expect((await a.join({ create: true })).state).toBe('folder-missing')
    expect(readdirSync(root).sort()).toEqual(['Dossier partagé', 'voisin.txt'])
    expect(readdirSync(folder)).toEqual([])
  })

  it('writes its own file again, and says so, when the one in the folder does not open any more', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder)
    await a.join({ create: true })
    writeFileSync(a.file(), 'abîmé')
    expect(await a.read(NOW + 1000)).toMatchObject({ state: 'ok', wrote: true })
    expect(logged.some((line) => line.includes('the file of this Mac in the folder does not open'))).toBe(true)
    expect(readFileSync(a.file(), 'utf8')).toContain('"lucium-mac-sync"')
  })

  it('reads no file and writes none when the folder holds more Macs than four', async () => {
    const { folder } = sharedFolder()
    for (const id of ['m1', 'm2', 'm3', 'm4']) writeFileSync(join(folder, folderFileName(id)), '{}')
    const a = new Mac('mac-a', {}, folder)
    const status = await a.join({ create: true })
    expect(status.state).toBe('too-many-files')
    expect(existsSync(a.file())).toBe(false)
  })

  it('stops a reading under way at the lock: what is left of it neither reads another file nor writes', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    const b = new Mac('mac-b', { tabs: [{ id: 'tb', spaceId: 'sp-main' }] }, folder)
    await a.join({ create: true })
    await b.join({ create: false })
    const before = readFileSync(b.file(), 'utf8')
    const sequence = b.store.macFolder().sequence
    b.edit('tb', { customTitle: 'Après' }, NOW + 1000)
    const reading = b.read(NOW + 2000)
    b.appLocked = true
    b.folder.lockChanged(true)
    const status = await reading
    expect(status.wrote).toBe(false)
    expect(readFileSync(b.file(), 'utf8')).toBe(before)
    // Not even a number taken: the file was not sealed.
    expect(b.store.macFolder().sequence).toBe(sequence)
  })

  it('does not write the file it was sealing when the application locked during the key derivation', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 'ta', spaceId: 'sp-main' }] }, folder)
    await a.join({ create: true })
    const before = readFileSync(a.file(), 'utf8')
    a.edit('ta', { customTitle: 'Après' }, NOW + 1000)
    a.duringSeal = () => {
      a.appLocked = true
      a.folder.lockChanged(true)
    }
    expect((await a.read(NOW + 2000)).wrote).toBe(false)
    expect(readFileSync(a.file(), 'utf8')).toBe(before)
  })

  it('reads no other file once the application locked during a reading', async () => {
    const { folder } = sharedFolder()
    const reads: string[] = []
    let lockAt: string | null = null
    const fs: FolderFs = {
      ...nodeFolderFs,
      read: (path, max) => {
        reads.push(path)
        if (lockAt !== null && path.endsWith(lockAt)) {
          a.appLocked = true
          a.folder.lockChanged(true)
        }
        return nodeFolderFs.read(path, max)
      }
    }
    const a = new Mac('mac-a', {}, folder, 'mac-a', fs)
    await a.join({ create: true })
    for (const id of ['mac-b', 'mac-c']) await new Mac(id, { tabs: [{ id: `t-${id}`, spaceId: 'sp-main' }] }, folder).join({ create: false })
    reads.length = 0
    lockAt = folderFileName('mac-b')
    await a.read(NOW + 1000)
    expect(reads.filter((path) => path.endsWith(folderFileName('mac-c')))).toEqual([])
    expect(a.tab('t-mac-c')).toBeUndefined()
  })

  it('does not read a file heavier than a file of the group can be, and opens nothing of it', async () => {
    const { folder } = sharedFolder()
    const reads: FolderRead[] = []
    const fs: FolderFs = { ...nodeFolderFs, read: (path, max) => (reads.push(nodeFolderFs.read(path, max)), reads[reads.length - 1] as FolderRead) }
    const a = new Mac('mac-a', {}, folder, 'mac-a', fs)
    a.limits = { fileBytes: 2000 }
    a.folder = a.make(fs)
    writeFileSync(join(folder, folderFileName('mac-b')), 'x'.repeat(5000))
    const status = await a.join({ create: false })
    // Refused from its size alone, before a byte of it is read: no key was derived for it (the log says nothing of an opening).
    expect(reads.length).toBeGreaterThan(0)
    expect(reads.every((one) => !one.ok && one.reason === 'too-large')).toBe(true)
    expect(status.files).toEqual([{ id: 'mac-b', state: 'unreadable' }])
    expect(logged.some((line) => line.includes('is not read'))).toBe(false)
  })

  it('tries a file again at the next reading when this Mac could not write its base after taking it, without the file having to change', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main', customTitle: 'Venu de A' }] }, folder)
    const b = new Mac('mac-b', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder)
    await a.join({ create: true })
    vi.spyOn(b.bases, 'save').mockImplementationOnce(() => {
      throw new Error('disk full')
    })
    const bytes = readFileSync(a.file(), 'utf8')
    // The first attempt (the one the phrase starts) fails; the reading that asked for the second finds the same bytes and tries again.
    const status = await b.join({ create: false })
    expect(logged.some((line) => line.includes('was not taken: internal'))).toBe(true)
    expect(readFileSync(a.file(), 'utf8')).toBe(bytes)
    expect(status.files).toEqual([expect.objectContaining({ id: 'mac-a', state: 'read', sequence: 1 })])
    expect(b.store.macFolder().seen).toEqual({ 'mac-a': 1 })
  })

  it('takes nothing of a file whose key was being derived when the phrase was forgotten by hand', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main', customTitle: 'Un' }] }, folder)
    const b = new Mac('mac-b', { tabs: [{ id: 't1', spaceId: 'sp-main', customTitle: 'Un' }] }, folder)
    await a.join({ create: true })
    await b.join({ create: false })
    a.edit('t1', { customTitle: 'Deux' }, NOW + 1000)
    await a.read(NOW + 2000)
    const reading = b.read(NOW + 3000)
    b.folder.forgetPassphrase()
    expect(await reading).toMatchObject({ wrote: false })
    expect(b.tab('t1')?.customTitle).toBe('Un')
    expect(b.store.macFolder().seen).toEqual({ 'mac-a': 1 })
    // The phrase given again: the file is read as if it had never been tried.
    b.folder.setPassphrase(PHRASE, { create: false })
    await b.read(NOW + 4000)
    expect(b.tab('t1')?.customTitle).toBe('Deux')
  })

  it('does not write a file that holds a space locked while it was being sealed', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { spaces: [{ id: 'sp-x', name: 'Privé' }], tabs: [{ id: 'tx', spaceId: 'sp-x' }] }, folder)
    await a.join({ create: true })
    const before = readFileSync(a.file(), 'utf8')
    a.edit('tx', { customTitle: 'Après' }, NOW + 1000)
    a.duringSeal = () => a.locked.add('sp-x')
    expect(await a.read(NOW + 2000)).toMatchObject({ wrote: false })
    expect(readFileSync(a.file(), 'utf8')).toBe(before)
    // The next reading writes it, the space set aside.
    a.duringSeal = null
    expect(await a.read(NOW + 3000)).toMatchObject({ wrote: true })
    const b = new Mac('mac-b', {}, folder)
    await b.join({ create: false })
    expect(b.tab('tx')).toBeUndefined()
  })

  it('keeps the marks of the reading under the identifier it began with, even when the keychain refuses while a key is being derived', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main', customTitle: 'Un' }] }, folder)
    const b = new Mac('mac-b', { tabs: [{ id: 't1', spaceId: 'sp-main', customTitle: 'Un' }] }, folder)
    await a.join({ create: true })
    await b.join({ create: false })
    a.edit('t1', { customTitle: 'Deux' }, NOW + 1000)
    await a.read(NOW + 2000)
    const load = vi.spyOn(b.marks, 'load')
    const reading = b.read(NOW + 3000)
    b.machine = 'keychain-made-again'
    await reading
    expect(b.tab('t1')?.customTitle).toBe('Deux')
    // Never the book of the other Mac (the identifier of the file read).
    expect(load.mock.calls.map(([device]) => device).filter((device) => device !== 'mac-b')).toEqual([])
  })

  it('writes its file again only when what it holds changed', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder)
    expect((await a.join({ create: true })).state).toBe('ok')
    expect(a.store.macFolder().sequence).toBe(1)
    expect((await a.read(NOW + 1000))).toMatchObject({ state: 'ok', wrote: false })
    a.edit('t1', { customTitle: 'Nouveau' }, NOW + 2000)
    expect((await a.read(NOW + 3000)).wrote).toBe(true)
    expect(a.store.macFolder().sequence).toBe(2)
  })
})

describe('the folder changed while a reading is under way', () => {
  /** Two Macs in the first folder, a third one with another phrase in the second. */
  const twoFolders = async () => {
    const first = sharedFolder()
    const second = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main', customTitle: 'Un' }] }, first.folder)
    const c = new Mac('mac-c', {}, second.folder)
    await a.join({ create: true })
    await c.join({ create: true, phrase: OTHER_PHRASE })
    return { a, second: second.folder, ownInSecond: join(second.folder, folderFileName('mac-a')) }
  }
  const expectNotJoined = async (a: Mac, ownInSecond: string): Promise<void> => {
    expect(await a.read(NOW + 9000)).toMatchObject({ state: 'not-joined', wrote: false })
    expect(existsSync(ownInSecond)).toBe(false)
  }

  it('does not write in the new folder on the proof a file of the old one gave', async () => {
    const { a, second, ownInSecond } = await twoFolders()
    const b = new Mac('mac-b', {}, a.shared)
    await b.join({ create: false })
    const reading = a.read(NOW + 1000)
    await a.folder.chooseFolder(async () => second)
    await reading
    await expectNotJoined(a, ownInSecond)
  })

  it('does not take its own file of the old folder, being opened, as a proof for the new one', async () => {
    const { a, second, ownInSecond } = await twoFolders()
    // The phrase given again forgets what was written: its own file is opened again.
    a.folder.setPassphrase(PHRASE, { create: false })
    const reading = a.read(NOW + 1000)
    await a.folder.chooseFolder(async () => second)
    await reading
    await expectNotJoined(a, ownInSecond)
  })

  it('does not write the file it was sealing for the old folder', async () => {
    const { a, second, ownInSecond } = await twoFolders()
    const before = readFileSync(a.file(), 'utf8')
    a.edit('t1', { customTitle: 'Deux' }, NOW + 1000)
    let chosen: Promise<boolean> | null = null
    a.duringSeal = () => void (chosen ??= a.folder.chooseFolder(async () => second))
    await a.read(NOW + 2000)
    await chosen
    expect(readFileSync(a.file(), 'utf8')).toBe(before)
    await expectNotJoined(a, ownInSecond)
  })
})

describe('when it reads (§5.3)', () => {
  it('reads at once when switched on, every minute after, and 30 s after a change of this Mac', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder)
    await a.join({ create: true })
    const delays = (): number[] => [...a.timers.pending.values()].map((timer) => timer.ms).sort((x, y) => x - y)
    expect(delays()).toEqual([60_000])
    a.edit('t1', { customTitle: 'Changé' }, NOW + 1000)
    expect(delays()).toEqual([30_000, 60_000])
    a.timers.runDelay(30_000)
    await vi.waitFor(() => expect(a.folder.status().at).toBe(NOW + 1000))
    expect(a.folder.status().wrote).toBe(true)
  })
})

describe('what the page of the settings needs (card 5)', () => {
  it('writes nothing when the switch is turned off while its file is being sealed', async () => {
    const shared = tempDir('lucium-folder-')
    const mac = new Mac('aaaa', {}, shared)
    mac.duringSeal = () => mac.folder.setEnabled(false)
    await mac.join({ create: true })
    expect(readdirSync(shared)).toEqual([])
    expect(mac.folder.view()).toMatchObject({ enabled: false, status: { state: 'off' } })
  })

  it('asks the keychain nothing while the switch is off', () => {
    const mac = new Mac('aaaa', {}, tempDir('lucium-folder-'))
    mac.store.setMacFolderIdentity(keychainOf('aaaa').seal(Buffer.from('aaaa')).toString('base64'))
    mac.machine = 'another'
    expect(mac.folder.view().ownFile).toBeNull()
    expect(logged).toEqual([])
  })

  it('names its own file, and says whose are the files of a folder with more Macs than four, taking nothing of them', async () => {
    const shared = tempDir('lucium-folder-')
    const first = new Mac('aaaa', {}, shared)
    await first.join({ create: true })
    expect(first.folder.view()).toMatchObject({ path: shared, hasPassphrase: true, ownFile: folderFileName('aaaa') })
    for (const id of ['bbbb', 'cccc', 'dddd']) await new Mac(id, {}, shared).join({ create: false })
    const fifth = new Mac('eeee', {}, shared)
    const status = await fifth.join({ create: false })
    expect(status.state).toBe('too-many-files')
    expect(status.files.map((file) => [file.id, file.state, file.name])).toEqual(['aaaa', 'bbbb', 'cccc', 'dddd'].map((id) => [id, 'listed', `Mac ${id}`]))
    expect(fifth.applied).toEqual([])
    expect(existsSync(join(shared, folderFileName('eeee')))).toBe(false)
  })

  it('says whose are the files when its identity cannot be opened any more', async () => {
    const shared = tempDir('lucium-folder-')
    const mac = new Mac('aaaa', {}, shared)
    await mac.join({ create: true })
    mac.machine = 'another'
    const status = await mac.folder.readNow()
    expect(status.state).toBe('identity-unreadable')
    expect(status.files).toMatchObject([{ id: 'aaaa', state: 'listed', name: 'Mac aaaa', sequence: 1 }])
  })

  it('keeps the number of the conflicts of the last merge that had some', async () => {
    const shared = tempDir('lucium-folder-')
    const seed: Seed = { spaces: [{ id: 's', name: 'S' }], tabs: [{ id: 't', spaceId: 's', url: 'https://example.org/' }] }
    const desk = new Mac('aaaa', seed, shared)
    const laptop = new Mac('bbbb', seed, shared)
    await desk.join({ create: true })
    await laptop.join({ create: false })
    await desk.folder.readNow()
    await laptop.folder.readNow()
    desk.edit('t', { customTitle: 'on the desk' }, NOW + 1000)
    laptop.edit('t', { customTitle: 'on the road' }, NOW + 2000)
    await laptop.folder.readNow()
    await desk.folder.readNow()
    expect(desk.folder.view().lastConflicts).toEqual({ count: 1, at: desk.clock })
  })

  /** Two Macs that gave the tab `t` another title each: the laptop's, the later one, is in force on the desk. */
  const crossed = async (): Promise<{ desk: Mac; laptop: Mac }> => {
    const shared = tempDir('lucium-folder-')
    const seed: Seed = { spaces: [{ id: 's', name: 'S' }], tabs: [{ id: 't', spaceId: 's', url: 'https://example.org/' }] }
    const desk = new Mac('aaaa', seed, shared)
    const laptop = new Mac('bbbb', seed, shared)
    await desk.join({ create: true })
    await laptop.join({ create: false })
    await desk.folder.readNow()
    await laptop.folder.readNow()
    desk.edit('t', { customTitle: 'on the desk' }, NOW + 1000)
    laptop.edit('t', { customTitle: 'on the road' }, NOW + 2000)
    await laptop.folder.readNow()
    await desk.read(NOW + 3000)
    return { desk, laptop }
  }

  it('shows the value that was set aside, and puts it back on both Macs when the person asks', async () => {
    const { desk, laptop } = await crossed()
    expect(desk.tab('t')?.customTitle).toBe('on the road')
    const lines = desk.folder.conflicts()
    expect(lines).toMatchObject([{ kind: 'tab', entityId: 't', from: 'Mac bbbb', winner: 'remote', kept: { text: 'on the road' }, lost: { text: 'on the desk' } }])
    desk.clock = NOW + 4000
    expect(desk.folder.restoreConflict(lines[0]!.id)).toBe(true)
    expect(desk.tab('t')?.customTitle).toBe('on the desk')
    expect(desk.folder.view().lastConflicts).toBeNull()
    await desk.folder.readNow()
    await laptop.read(NOW + 5000)
    expect(laptop.tab('t')?.customTitle).toBe('on the desk')
    expect(desk.folder.restoreConflict(lines[0]!.id)).toBe(false)
  })

  it('tells nothing of a conflict in a space locked since, of a tab gone since, or once the switch is off, the application locked or the group left', async () => {
    const { desk } = await crossed()
    const told = () => desk.folder.conflicts().length
    const { id } = desk.folder.conflicts()[0]!
    desk.locked.add('s')
    expect(told()).toBe(0)
    expect(desk.folder.restoreConflict(id)).toBe(false)
    desk.locked.clear()
    desk.appLocked = true
    expect(told()).toBe(0)
    desk.appLocked = false
    const before = desk.state
    desk.state = { ...before, tabs: before.tabs.filter((tab) => tab.id !== 't') }
    expect(told()).toBe(0)
    desk.state = before
    expect(told()).toBe(1)
    desk.folder.setEnabled(false)
    expect(told()).toBe(0)
    desk.folder.setEnabled(true)
    expect(told()).toBe(1)
    desk.folder.forgetSecret()
    expect(told()).toBe(0)
  })

  it('writes no value set aside on the disk of this Mac', async () => {
    const { desk } = await crossed()
    const files = readdirSync(desk.data, { recursive: true, withFileTypes: true }).filter((one) => one.isFile())
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) expect(readFileSync(join(file.parentPath, file.name), 'utf8'), file.name).not.toContain('on the desk')
  })

  it('logs the code of a failed reading it started on its own, never the path', async () => {
    const shared = tempDir('lucium-folder-')
    const refusing: FolderFs = {
      ...nodeFolderFs,
      list: () => {
        throw Object.assign(new Error(`EACCES: permission denied, scandir '${shared}'`), { code: 'EACCES' })
      }
    }
    const mac = new Mac('aaaa', {}, shared, 'aaaa', refusing)
    mac.folder.start()
    mac.folder.setEnabled(true)
    await mac.folder.chooseFolder(async () => shared)
    mac.folder.setPassphrase(PHRASE, { create: true })
    await vi.waitFor(() => expect(logged.join('\n')).toContain('the reading of the folder failed: EACCES'))
    expect(logged.join('\n')).not.toContain(shared)
  })
})

describe('the pairing code (docs/synchronisation.md §33.5)', () => {
  /** Switched on, in the shared folder, with no passphrase: the code does the rest. */
  const open = async (mac: Mac): Promise<void> => {
    mac.folder.start()
    mac.folder.setEnabled(true)
    await mac.folder.chooseFolder(async () => mac.shared)
  }
  const refusal = async (run: () => Promise<unknown> | unknown): Promise<string> => {
    try {
      await run()
    } catch (error) {
      if (error instanceof FolderCodeError) return error.kind
      throw error
    }
    return 'accepted'
  }
  const filesOf = (folder: string): string[] => readdirSync(folder).sort()

  it('the first Mac draws a code and writes at once; the second one pastes it, opens the file and the two converge', async () => {
    const { folder } = sharedFolder()
    const [a, b] = three(folder) as [Mac, Mac]
    await open(a)
    const code = await a.folder.startGroup()
    expect(code).toMatch(/^[A-Z2-7]{5}(-[A-Z2-7]{5}){4}-[A-Z2-7]$/)
    expect(filesOf(folder)).toEqual([folderFileName('mac-a')])
    expect(a.folder.view()).toMatchObject({ hasPassphrase: true, hasCode: true, status: { state: 'ok' } })
    await open(b)
    // What a person pastes: lower case, spaces for dashes.
    await b.folder.joinWithCode(` ${code.toLowerCase().replace(/-/g, ' ')} `)
    expect(b.folder.view()).toMatchObject({ hasCode: true, status: { state: 'ok', read: 1 } })
    expect(filesOf(folder)).toEqual([folderFileName('mac-a'), folderFileName('mac-b')])
    await a.read(NOW + 1000)
    expect(b.view()).toEqual(a.view())
    expect(a.view()).toEqual({ spaces: [['sa', 'Travail'], ['sb', 'Maison']].sort(), tabs: expect.any(Array) })
  })

  it('a code that opens nothing, or that is not a code, writes nothing to the folder and joins nothing', async () => {
    const { folder } = sharedFolder()
    const fs = spyFs()
    const a = new Mac('mac-a', {}, folder)
    await open(a)
    await a.folder.startGroup()
    const b = new Mac('mac-b', {}, folder, 'mac-b', fs)
    await open(b)
    const calls = fs.calls.length
    for (const bad of ['', '   ', 'pas un code', 'ABCDE-FGHIJ', 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-1']) expect(await refusal(() => b.folder.joinWithCode(bad)), bad).toBe('invalid')
    // A text that is not a code never reaches the disk, nor sets a passphrase.
    expect(fs.calls.length).toBe(calls)
    expect(b.folder.hasPassphrase()).toBe(false)
    await b.folder.joinWithCode(newFolderCode())
    expect(b.folder.view().status).toMatchObject({ state: 'not-joined', wrote: false, read: 0 })
    expect(filesOf(folder)).toEqual([folderFileName('mac-a')])
    expect(b.applied).toEqual([])
  })

  it('a pasted code never starts a group, even in an empty folder: only Lucium draws one, so nothing is written', async () => {
    const { folder } = sharedFolder()
    const b = new Mac('mac-b', {}, folder)
    await open(b)
    await b.folder.joinWithCode(newFolderCode())
    expect(b.folder.view().status).toMatchObject({ state: 'not-joined', wrote: false })
    expect(filesOf(folder)).toEqual([])
  })

  it(`refuses new tries for REFUSAL_MS after ${MAX_INVALID_PROOFS} wrong codes, even with the right one, then lets the person try again`, async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await open(a)
    const code = await a.folder.startGroup()
    const b = new Mac('mac-b', {}, folder)
    await open(b)
    for (let wrong = 1; wrong < MAX_INVALID_PROOFS; wrong++) {
      await b.folder.joinWithCode(newFolderCode())
      expect(b.folder.view().codeLockedMs).toBeNull()
    }
    await b.folder.joinWithCode(newFolderCode())
    expect(b.folder.view()).toMatchObject({ hasPassphrase: false, codeLockedMs: REFUSAL_MS })
    expect(await refusal(() => b.folder.joinWithCode(code))).toBe('locked')
    expect(b.folder.hasPassphrase()).toBe(false)
    expect(filesOf(folder)).toEqual([folderFileName('mac-a')])
    b.clock += REFUSAL_MS
    expect(b.folder.view().codeLockedMs).toBeNull()
    await b.folder.joinWithCode(code)
    expect(b.folder.view().status.state).toBe('ok')
    expect(existsSync(b.file())).toBe(true)
  })

  it('counts the wrong codes since the last one that opened the group, not since the start', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await open(a)
    const code = await a.folder.startGroup()
    const b = new Mac('mac-b', {}, folder)
    await open(b)
    for (let round = 0; round < 3; round++) {
      for (let wrong = 1; wrong < MAX_INVALID_PROOFS; wrong++) await b.folder.joinWithCode(newFolderCode())
      await b.folder.joinWithCode(code)
      expect(b.folder.view().status.state).toBe('ok')
    }
    expect(b.folder.view().codeLockedMs).toBeNull()
  })

  it('a code does not start a group in a folder that already holds one: nothing is written and nothing is kept', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await open(a)
    await a.folder.startGroup()
    const b = new Mac('mac-b', {}, folder)
    await open(b)
    expect(await refusal(() => b.folder.startGroup())).toBe('not-empty')
    expect(b.folder.hasPassphrase()).toBe(false)
    expect(filesOf(folder)).toEqual([folderFileName('mac-a')])
    // A Mac that already holds a group's phrase or code does not lose it to a second « start ».
    expect(await refusal(() => a.folder.startGroup())).toBe('held')
    expect(a.folder.view().hasCode).toBe(true)
  })

  it('rotation: the new code is the one the files are sealed with; a Mac with the old code reads nothing of it, loses nothing, and joins again with the new one', async () => {
    const { folder } = sharedFolder()
    const [a, b, c] = three(folder) as [Mac, Mac, Mac]
    await open(a)
    const first = await a.folder.startGroup()
    await open(b)
    await b.folder.joinWithCode(first)
    await a.read(NOW + 500)
    const second = a.folder.rotateCode()
    expect(second).not.toBe(first)
    expect(a.folder.shownCode()).toBe(second)
    expect((await a.read(NOW + 1000)).wrote).toBe(false)
    // B still has the old code: the file of A does not open for it, and what B holds is untouched.
    const before = b.view()
    expect((await b.read(NOW + 2000)).files).toEqual([{ id: 'mac-a', state: 'wrong-passphrase' }])
    expect(b.view()).toEqual(before)
    // The old code still opens what was sealed with it and not yet written again: the file of B. Rotation evicts nobody until every Mac has the new code (§33.5).
    await open(c)
    await c.folder.joinWithCode(first)
    expect(c.folder.view().status).toMatchObject({ state: 'ok', read: 1 })
    c.folder.forgetPassphrase()
    await c.folder.readNow()
    expect(existsSync(c.file())).toBe(true)
    rmSync(c.file())
    // B takes the new code: both read and write again, and their changes cross.
    await b.folder.joinWithCode(second)
    expect(b.folder.view().status.state).toBe('ok')
    expect(b.folder.view().status.files).toMatchObject([{ id: 'mac-a', state: 'read' }])
    // Every file of the folder is now sealed with the new code: a Mac with the OLD code opens nothing and writes nothing.
    c.folder.forgetPassphrase()
    await c.folder.joinWithCode(first)
    expect(c.folder.view().status).toMatchObject({ state: 'not-joined', wrote: false, read: 0 })
    expect(existsSync(c.file())).toBe(false)
    b.edit('tb', { customTitle: 'après la rotation' }, NOW + 4000)
    await b.read(NOW + 4100)
    await a.read(NOW + 5000)
    expect(a.tab('tb')?.customTitle).toBe('après la rotation')
    // And the new Mac, with the new code, joins.
    await c.folder.joinWithCode(second)
    expect(c.folder.view().status.state).toBe('ok')
  })

  it('rotation is for a Mac that is in the group, and so is showing the code', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await open(a)
    expect(await refusal(() => a.folder.rotateCode())).toBe('no-group')
    expect(await refusal(() => a.folder.shownCode())).toBe('no-group')
    // A passphrase that opened no file proves nothing: a Mac that only typed it cannot start rotating.
    const b = new Mac('mac-b', {}, folder)
    await open(b)
    b.folder.setPassphrase(PHRASE, { create: true })
    await b.folder.readNow()
    const c = new Mac('mac-c', {}, folder)
    await open(c)
    c.folder.setPassphrase(OTHER_PHRASE, { create: false })
    await c.folder.readNow()
    expect(await refusal(() => c.folder.rotateCode())).toBe('no-group')
    // A group made with a phrase has no code to show, but it can move to one by a rotation.
    expect(await refusal(() => b.folder.shownCode())).toBe('no-group')
    expect(b.folder.rotateCode()).toMatch(/^[A-Z2-7]{5}-/)
    expect(b.folder.view().hasCode).toBe(true)
  })

  it('the code is forgotten at the lock and at the quit, like a phrase: nothing is read or written until it is entered again', async () => {
    const { folder } = sharedFolder()
    const fs = spyFs()
    const a = new Mac('mac-a', {}, folder, 'mac-a', fs)
    await open(a)
    const code = await a.folder.startGroup()
    a.folder.lockChanged(true)
    expect(a.folder.view()).toMatchObject({ hasPassphrase: false, hasCode: false })
    expect(await refusal(() => a.folder.shownCode())).toBe('no-group')
    a.folder.lockChanged(false)
    const calls = fs.calls.length
    expect((await a.read(NOW + 1000)).state).toBe('no-passphrase')
    expect(fs.calls.length).toBe(calls)
    await a.folder.joinWithCode(code)
    expect(a.folder.view().status.state).toBe('ok')
  })

  it('is written nowhere: neither sync.json, the marks, the bases, the files, the status, the view, a log line nor an error message', async () => {
    const { folder } = sharedFolder()
    const [a, b] = three(folder) as [Mac, Mac]
    await open(a)
    const first = await a.folder.startGroup()
    await open(b)
    const typed = newFolderCode()
    await b.folder.joinWithCode(typed)
    await b.folder.joinWithCode(first)
    const second = a.folder.rotateCode()
    await a.read(NOW + 1000)
    await b.read(NOW + 2000)
    const messages = [await refusal(() => b.folder.joinWithCode('pas un code')), await refusal(() => b.folder.startGroup())]
    const everything = [
      ...[a, b].flatMap((mac) => readdirSync(mac.data).map((name) => readFileSync(join(mac.data, name), 'utf8'))),
      ...readdirSync(folder).map((name) => readFileSync(join(folder, name), 'utf8')),
      JSON.stringify([a.folder.status(), b.folder.status(), a.folder.view(), b.folder.view()]),
      ...logged,
      ...messages
    ].join('\n')
    for (const code of [first, second, typed]) {
      expect(everything).not.toContain(code)
      expect(everything).not.toContain(code.replace(/-/g, ''))
    }
  })

  describe('the phrase typed once with the code (the files are sealed with both)', () => {
    const PHRASE = 'quatre mots que je retiendrai'

    it('the second device opens the group with the code AND the phrase: the code alone, the phrase alone and a wrong phrase open nothing and write nothing', async () => {
      const { folder } = sharedFolder()
      const [a, b] = three(folder) as [Mac, Mac]
      await open(a)
      const code = await a.folder.startGroup(PHRASE)
      expect(a.folder.view()).toMatchObject({ hasPassphrase: true, hasCode: true, status: { state: 'ok' } })
      await open(b)
      // The code alone (a group begun by 1.1.25 would open with it), a wrong phrase, and the phrase with another code: none opens a file of the group.
      for (const [input, phrase] of [[code, null], [code, 'une autre phrase longue'], [newFolderCode(), PHRASE]] as const) {
        await b.folder.joinWithCode(input, phrase)
        expect(b.folder.view().status, `${input} ${phrase}`).toMatchObject({ state: 'not-joined', wrote: false, read: 0 })
        expect(filesOf(folder)).toEqual([folderFileName('mac-a')])
        b.folder.forgetPassphrase()
      }
      await b.folder.joinWithCode(` ${code.toLowerCase().replace(/-/g, ' ')} `, PHRASE)
      expect(b.folder.view()).toMatchObject({ hasCode: true, status: { state: 'ok', read: 1 } })
      expect(filesOf(folder)).toEqual([folderFileName('mac-a'), folderFileName('mac-b')])
      await a.read(NOW + 1000)
      expect(b.view()).toEqual(a.view())
    })

    it('a phrase too short or too long is refused before anything is drawn, kept or written, and says nothing of it', async () => {
      const { folder } = sharedFolder()
      const a = new Mac('mac-a', {}, folder)
      await open(a)
      for (const bad of ['courte', 'x'.repeat(FOLDER_PHRASE_MAX + 1)]) {
        const error = await a.folder.startGroup(bad).then(() => null, (e: unknown) => e)
        expect(error).toBeInstanceOf(MacSyncError)
        expect((error as MacSyncError).kind).toBe('weak-passphrase')
        expect((error as MacSyncError).message).not.toContain(bad.slice(0, 5))
        expect(a.folder.view()).toMatchObject({ hasPassphrase: false, hasCode: false })
        expect(filesOf(folder)).toEqual([])
      }
      // Joining with a phrase that short cannot be right either: refused at once, nothing kept, and it does not count as a wrong try.
      await expect(a.folder.joinWithCode(newFolderCode(), 'courte')).rejects.toMatchObject({ kind: 'weak-passphrase' })
      expect(a.folder.view()).toMatchObject({ hasPassphrase: false, hasCode: false })
    })

    it('a new code keeps the phrase: the others enter the new code with the same phrase, and the old code with the phrase opens nothing any more', async () => {
      const { folder } = sharedFolder()
      const [a, b] = three(folder) as [Mac, Mac]
      await open(a)
      const first = await a.folder.startGroup(PHRASE)
      await open(b)
      await b.folder.joinWithCode(first, PHRASE)
      await a.read(NOW + 500)
      const second = a.folder.rotateCode()
      await a.read(NOW + 1000)
      expect((await b.read(NOW + 2000)).files).toEqual([{ id: 'mac-a', state: 'wrong-passphrase' }])
      // The new code alone is not enough (the phrase is part of the secret), and with the phrase it opens.
      await b.folder.joinWithCode(second, null)
      expect(b.folder.view().status).toMatchObject({ state: 'not-joined' })
      b.folder.forgetPassphrase()
      await b.folder.joinWithCode(second, PHRASE)
      expect(b.folder.view().status).toMatchObject({ state: 'ok' })
      expect(b.folder.view().status.files).toMatchObject([{ id: 'mac-a', state: 'read' }])
    })

    it('reads the same phrase typed with composed or decomposed letters (a Mac and a PC do not type é the same way)', async () => {
      const { folder } = sharedFolder()
      const [a, b] = three(folder) as [Mac, Mac]
      await open(a)
      const code = await a.folder.startGroup('la phrase de l\u00e9a est secr\u00e8te')
      await open(b)
      await b.folder.joinWithCode(code, 'la phrase de le\u0301a est secre\u0300te')
      expect(b.folder.view().status).toMatchObject({ state: 'ok', read: 1 })
    })

    it('the phrase is written nowhere either: not in the folder, the settings, the status, the view, a log line or an error message', async () => {
      const { folder } = sharedFolder()
      const [a, b] = three(folder) as [Mac, Mac]
      await open(a)
      const code = await a.folder.startGroup(PHRASE)
      await open(b)
      await b.folder.joinWithCode(code, 'une phrase qui ne marche pas')
      await b.folder.joinWithCode(code, PHRASE)
      a.folder.rotateCode()
      await a.read(NOW + 1000)
      await b.read(NOW + 2000)
      const messages = [await refusal(() => b.folder.startGroup(PHRASE)), await refusal(() => b.folder.joinWithCode('pas un code', PHRASE))]
      const everything = [
        ...[a, b].flatMap((mac) => readdirSync(mac.data).map((name) => readFileSync(join(mac.data, name), 'utf8'))),
        ...readdirSync(folder).map((name) => readFileSync(join(folder, name), 'utf8')),
        JSON.stringify([a.folder.status(), b.folder.status(), a.folder.view(), b.folder.view()]),
        ...logged,
        ...messages
      ].join('\n')
      for (const phrase of [PHRASE, 'une phrase qui ne marche pas']) expect(everything).not.toContain(phrase)
    })
  })
})

// Windows refuses a file another process holds open (antivirus, indexer, the tool that copies the folder, the other computer on a share): EBUSY or EPERM.
describe('a disk that refuses a file, as Windows does with a file held open', () => {
  const refusal = (code: string): Error => Object.assign(new Error(`${code}: resource busy or locked`), { code })

  it('reads the other files and writes its own when the file of one device is held', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder)
    const b = new Mac('mac-b', {}, folder)
    await a.join({ create: true })
    await b.join({ create: false })
    let held = true
    const fs: FolderFs = {
      ...nodeFolderFs,
      read: (path, maxBytes) => {
        if (held && path.endsWith(folderFileName('mac-b'))) throw refusal('EBUSY')
        return nodeFolderFs.read(path, maxBytes)
      }
    }
    const c = new Mac('mac-c', {}, folder, 'mac-c', fs)
    const status = await c.join({ create: false })
    expect(status).toMatchObject({ state: 'ok', read: 1, unreadable: 1 })
    expect(existsSync(c.file())).toBe(true)
    expect(status.files).toContainEqual({ id: 'mac-b', state: 'unreadable' })
    expect(c.tab('t1')).toBeDefined()
    expect(logged.some((line) => line.includes('EBUSY'))).toBe(true)
    // Let go of: the file is read at the next reading.
    held = false
    expect(await c.read(NOW + 1000)).toMatchObject({ read: 2, unreadable: 0 })
  })

  it('still names the other files of a folder it refuses when one of them is held', async () => {
    const { folder } = sharedFolder()
    for (const id of ['mac-a', 'mac-b', 'mac-c', 'mac-d']) await new Mac(id, {}, folder).join({ create: id === 'mac-a' })
    const fs: FolderFs = {
      ...nodeFolderFs,
      read: (path, maxBytes) => {
        if (path.endsWith(folderFileName('mac-b'))) throw refusal('EPERM')
        return nodeFolderFs.read(path, maxBytes)
      }
    }
    const status = await new Mac('mac-e', {}, folder, 'mac-e', fs).join({ create: false })
    expect(status.state).toBe('too-many-files')
    expect(status.files.map((file) => [file.id, file.state])).toEqual([['mac-a', 'listed'], ['mac-b', 'unreadable'], ['mac-c', 'listed'], ['mac-d', 'listed']])
  })

  it('says on the page that the reading failed, with the code of the refusal and no path', async () => {
    const { folder } = sharedFolder()
    let refused = false
    const fs: FolderFs = {
      ...nodeFolderFs,
      write: (path, text) => {
        if (refused) throw refusal('EPERM')
        nodeFolderFs.write(path, text)
      }
    }
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder, 'mac-a', fs)
    await a.join({ create: true })
    refused = true
    a.edit('t1', { customTitle: 'Deux' }, NOW + 1000)
    await expect(a.read(NOW + 2000)).rejects.toThrow('EPERM')
    expect(a.folder.status()).toMatchObject({ state: 'failed', code: 'EPERM', wrote: false, at: NOW + 2000 })
    expect(JSON.stringify(a.folder.status())).not.toContain(folder)
    // The next reading that goes through says so again.
    refused = false
    expect(await a.read(NOW + 3000)).toMatchObject({ state: 'ok', wrote: true })
  })
})

describe('a folder that keeps refusing (card 2019)', () => {
  /** A Mac in a folder whose listing is refused while `refused.on`. */
  async function refusing() {
    const { folder } = sharedFolder()
    const refused = { on: false }
    const fs: FolderFs = {
      ...nodeFolderFs,
      list: (path) => {
        if (refused.on) throw Object.assign(new Error('EBUSY: resource busy'), { code: 'EBUSY' })
        return nodeFolderFs.list(path)
      }
    }
    const a = new Mac('mac-a', { tabs: [{ id: 't1', spaceId: 'sp-main' }] }, folder, 'mac-a', fs)
    await a.join({ create: true })
    const delays = (): number[] => [...a.timers.pending.values()].map((timer) => timer.ms).sort((x, y) => x - y)
    const fail = async (times: number): Promise<void> => {
      refused.on = true
      for (let i = 0; i < times; i++) await expect(a.folder.readNow()).rejects.toThrow('EBUSY')
    }
    return { a, refused, delays, fail }
  }

  it('keeps reading on its own after two failures, and stops after the third: no timer left, a change of this Mac starts none', async () => {
    const { a, delays, fail } = await refusing()
    await fail(2)
    expect(delays()).toEqual([60_000])
    expect(a.folder.status()).toMatchObject({ state: 'failed', code: 'EBUSY' })
    expect(a.folder.status().stopped).toBeUndefined()
    a.edit('t1', { customTitle: 'Deux' }, NOW + 1000)
    await fail(1)
    expect(a.folder.status().stopped).toBe(true)
    expect(delays()).toEqual([])
    a.edit('t1', { customTitle: 'Trois' }, NOW + 2000)
    expect(delays()).toEqual([])
  })

  it('still reads when asked, stays stopped while it fails, and reads on its own again once it succeeds', async () => {
    const { a, refused, delays, fail } = await refusing()
    await fail(4)
    expect(a.folder.status().stopped).toBe(true)
    refused.on = false
    expect((await a.folder.readNow()).state).toBe('ok')
    expect(delays()).toEqual([60_000])
    // The count starts again from zero.
    await fail(2)
    expect(a.folder.status().stopped).toBeUndefined()
  })

  it('starts counting again when the switch is turned off and on', async () => {
    const { a, fail } = await refusing()
    await fail(3)
    a.folder.setEnabled(false)
    a.folder.setEnabled(true)
    await vi.waitFor(() => expect(a.folder.status().state).toBe('failed'))
    expect(a.folder.status().stopped).toBeUndefined()
  })
})

describe('a Mac whose state could not be read (card 2231)', () => {
  /** Two Macs that have converged through the folder. */
  async function converged(): Promise<[Mac, Mac, string]> {
    const { folder } = sharedFolder()
    const [a, b] = three(folder) as [Mac, Mac, Mac]
    await a.join({ create: true })
    await b.join({ create: false })
    await a.read(NOW + 60_000)
    await b.read(NOW + 120_000)
    expect(a.view()).toEqual(b.view())
    return [a, b, folder]
  }

  /** The next launch of `mac` over a fresh state: the guard of the launch, then a new object of the folder, the phrase typed again. */
  async function relaunchFresh(mac: Mac, stateHeld = false): Promise<FolderStatus> {
    mac.folder.dispose()
    // A new process: no timer of the last run is left (the hand timers of this bench outlive the object).
    mac.timers.pending.clear()
    mac.state = stateOf({ spaces: [{ id: 'fresh', name: 'Perso' }] })
    guardSyncMemory({ userData: mac.data, store: mac.store, statePath: join(mac.data, 'state.json'), loaded: { readable: false, state: mac.state } })
    mac.id = `${mac.id}-again`
    mac.clock = NOW + 200_000
    mac.folder = mac.make(nodeFolderFs, stateHeld)
    mac.folder.start()
    mac.folder.setPassphrase(PHRASE, { create: false })
    return mac.folder.readNow()
  }

  it('removes nothing from the other Mac, and takes back what the folder has', async () => {
    const [a, b] = await converged()
    const before = b.state.tabs.map((tab) => tab.id).sort()
    await relaunchFresh(a)
    await b.read(NOW + 260_000)
    expect(b.state.tabs.map((tab) => tab.id).sort()).toEqual(before)
    expect(a.state.tabs.map((tab) => tab.id).sort()).toEqual(before)
    takePersistenceNotices()
  })

  it('reads and writes nothing while the state is held', async () => {
    const [a, , folder] = await converged()
    const files = readdirSync(folder).sort()
    const book = join(a.data, 'mac-folder-marks.json')
    const status = await relaunchFresh(a, true)
    // Nothing follows the held state either: the book stays the one of the guard, which holds no entity this state was given since.
    const marked = readFileSync(book, 'utf8')
    a.clock = NOW + 210_000
    a.state = stateOf({ spaces: [{ id: 'later' }] })
    for (const listener of [...a.listeners]) listener()
    a.timers.runDelay(MARKS_DELAY_MS)
    expect(readFileSync(book, 'utf8')).toBe(marked)
    expect(status).toMatchObject({ state: 'failed', code: 'state-held' })
    expect(readdirSync(folder).sort()).toEqual(files)
    expect(a.state.tabs).toEqual([])
    takePersistenceNotices()
  })
})

describe('the phrase kept in the keychain (off by default)', () => {
  const sealedOf = (mac: Mac): string | null => mac.store.macFolder().sealedSecret
  /** The same Mac after Lucium was quit and started again: the memory is gone, the disk and the keychain stay. */
  const relaunch = async (mac: Mac): Promise<FolderStatus> => {
    mac.folder.dispose()
    mac.folder = mac.make()
    mac.folder.start()
    return mac.folder.readNow()
  }

  it('is not on the disk until the person asks: a launch asks for the phrase again', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    expect(a.folder.view()).toMatchObject({ keepPhrase: false, phraseKept: false })
    expect(sealedOf(a)).toBeNull()
    expect((await relaunch(a)).state).toBe('no-passphrase')
  })

  it('on, comes back after a launch and after a lock, sealed by the keychain and never in clear', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    a.folder.setKeepPhrase(true)
    expect(a.folder.view()).toMatchObject({ keepPhrase: true, phraseKept: true })
    const disk = readFileSync(join(a.data, 'sync.json'), 'utf8')
    expect(disk).not.toContain(PHRASE)
    expect(disk).not.toContain(Buffer.from(PHRASE).toString('base64').slice(0, 24))
    a.appLocked = true
    a.folder.lockChanged(true)
    expect(a.folder.hasPassphrase()).toBe(false)
    // Still locked: the keychain is not read back.
    await a.read(NOW + 1000)
    expect(a.folder.hasPassphrase()).toBe(false)
    a.appLocked = false
    a.folder.lockChanged(false)
    expect((await a.read(NOW + 2000)).state).toBe('ok')
    expect((await relaunch(a)).state).toBe('ok')
    expect(logged.join('\n')).not.toContain(PHRASE)
  })

  it('brings back a code and its phrase, and a new code at once', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    a.folder.start()
    a.folder.setEnabled(true)
    await a.folder.chooseFolder(async () => folder)
    a.folder.setKeepPhrase(true)
    const code = await a.folder.startGroup(PHRASE)
    expect((await relaunch(a)).state).toBe('ok')
    expect(a.folder.shownCode()).toBe(code)
    const next = a.folder.rotateCode()
    // Quit before the reading that writes with the new code.
    a.folder.dispose()
    a.folder = a.make()
    a.folder.start()
    await a.folder.readNow()
    expect(a.folder.shownCode()).toBe(next)
  })

  it('keeps only a phrase that opened the group: a typo is not sealed over the good one', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    const b = new Mac('mac-b', {}, folder)
    await a.join({ create: true })
    b.folder.start()
    b.folder.setEnabled(true)
    await b.folder.chooseFolder(async () => folder)
    b.folder.setKeepPhrase(true)
    b.folder.setPassphrase(OTHER_PHRASE, { create: false })
    expect((await b.folder.readNow()).state).toBe('not-joined')
    expect(sealedOf(b)).toBeNull()
  })

  it.each([
    ['the switch goes off', (mac: Mac) => mac.folder.setKeepPhrase(false)],
    ['the person forgets the phrase', (mac: Mac) => mac.folder.forgetSecret()]
  ])('is dropped from the disk when %s', async (_case, drop) => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    a.folder.setKeepPhrase(true)
    drop(a)
    expect(sealedOf(a)).toBeNull()
    expect((await relaunch(a)).state).toBe('no-passphrase')
  })

  it('that the keychain cannot open leaves the page asking for it, with a line in the log that does not quote it', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    a.folder.setKeepPhrase(true)
    a.store.setMacFolderSecret(keychainOf('mac-a').seal(Buffer.from(`not json ${PHRASE}`)).toString('base64'))
    expect((await relaunch(a)).state).toBe('no-passphrase')
    expect(logged.join('\n')).toContain('the phrase kept in the keychain cannot be read back')
    expect(logged.join('\n')).not.toContain(PHRASE)
  })

  it('that the keychain refuses to seal is not said as kept', async () => {
    const { folder } = sharedFolder()
    const a = new Mac('mac-a', {}, folder)
    await a.join({ create: true })
    a.sealRefused = true
    a.folder.setKeepPhrase(true)
    expect(a.folder.view()).toMatchObject({ keepPhrase: true, phraseKept: false })
    expect(logged.join('\n')).toContain('the keychain did not seal the phrase')
  })
})

describe('a Mac whose clock is ahead', () => {
  it('has the changes that are not taken counted, as long as its file says them', async () => {
    const { folder } = sharedFolder()
    const [a, b] = three(folder) as [Mac, Mac, Mac]
    await a.join({ create: true })
    await b.join({ create: false })
    b.edit('tb', { customTitle: 'Demain' }, NOW + 30 * 86_400_000)
    await b.read()
    const first = await a.read(NOW + 10_000)
    expect(first.clockAhead).toBeGreaterThan(0)
    // The same file read again says the same.
    expect((await a.read(NOW + 20_000)).clockAhead).toBe(first.clockAhead)
    rmSync(b.file())
    expect((await a.read(NOW + 30_000)).clockAhead).toBeUndefined()
  })
})
