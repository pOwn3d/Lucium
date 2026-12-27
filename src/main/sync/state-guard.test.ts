// A Mac whose state.json cannot be read starts from a fresh state (store.ts). What the synchronisation does then, asserted as a person sees it: nothing is removed anywhere.

import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { noticeDialog, takePersistenceNotices } from '../persistence-notices'
import { allowWrites, refuseWrites } from '../persist'
import { readState } from '../store'
import { tempDir } from '../temp-dir'
import { MarkStore } from './mark-store'
import { guardSyncMemory } from './state-guard'
import { SyncStore } from './sync-store'
import { Device, MAC_ID, PHONE_ID, sync } from './session-rig.test-support'

/** The Mac and the iPhone after a first session that went through. */
async function synchronised(): Promise<{ mac: Device; phone: Device }> {
  const mac = new Device(MAC_ID, 'mac', { spaces: [{ id: 'sp-main', name: 'Perso' }, { id: 'sp-work', name: 'Travail' }], tabs: [{ id: 'tab-1', spaceId: 'sp-main' }, { id: 'tab-2', spaceId: 'sp-work' }], favorites: [{ id: 'fav-1' }] })
  const phone = new Device(PHONE_ID, 'ios', { spaces: [{ id: 'sp-main', name: 'Perso' }] })
  mac.edit((s) => s)
  phone.edit((s) => s)
  expect((await sync(mac, phone)).mac).toMatchObject({ ok: true })
  return { mac, phone }
}

/** The next launch of the Mac, over a state file cut short: the files next to it are those of the last run. */
async function relaunchOverDamagedState(mac: Device): Promise<void> {
  const marks = new MarkStore(join(mac.dir, 'sync-marks.json'))
  marks.save(mac.marks)
  const statePath = join(mac.dir, 'state.json')
  writeFileSync(statePath, '{"version":1,"spaces":[')
  const loaded = readState(statePath)
  expect(loaded.readable).toBe(false)
  guardSyncMemory({ userData: mac.dir, store: new SyncStore(join(mac.dir, 'sync.json')), statePath, loaded })
  mac.state = loaded.state
  mac.marks = marks.load(MAC_ID)
  // The tracker's look at the launch.
  mac.edit((s) => s)
}

describe('a Mac whose state could not be read (card 2231)', () => {
  it('removes nothing from the iPhone, and takes back what the iPhone has', async () => {
    const { mac, phone } = await synchronised()
    await relaunchOverDamagedState(mac)
    expect((await sync(mac, phone)).mac).toMatchObject({ ok: true })
    for (const device of [phone, mac]) {
      expect(device.state.tabs.map((tab) => tab.id).sort()).toEqual(['tab-1', 'tab-2'])
      expect(device.state.favorites.map((favorite) => favorite.id)).toEqual(['fav-1'])
      expect(device.state.spaces.map((space) => space.id)).toEqual(expect.arrayContaining(['sp-main', 'sp-work']))
    }
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  takePersistenceNotices()
})

const launch = (dir: string, readable: boolean, store = new SyncStore(join(dir, 'sync.json'))): ReturnType<typeof guardSyncMemory> =>
  guardSyncMemory({ userData: dir, store, statePath: join(dir, 'state.json'), loaded: { readable, state: new Device(MAC_ID, 'mac', {}).state } })

describe('what the fresh state may not do', () => {
  it('does not overwrite a synchronised setting of the iPhone with its default', async () => {
    const mac = new Device(MAC_ID, 'mac', { settings: { autoArchiveHours: 48 } }, ['structure', 'settings'])
    const phone = new Device(PHONE_ID, 'ios', {}, ['structure', 'settings'])
    mac.edit((s) => s)
    phone.edit((s) => s)
    await sync(mac, phone)
    expect(phone.state.settings.autoArchiveHours).toBe(48)
    await relaunchOverDamagedState(mac)
    expect((await sync(mac, phone)).mac).toMatchObject({ ok: true })
    expect([phone.state.settings.autoArchiveHours, mac.state.settings.autoArchiveHours]).toEqual([48, 48])
  })
})

describe('when the guard acts', () => {
  it('does nothing on a new profile: no file is made, nothing is said, the synchronisation runs', () => {
    const dir = tempDir('lucium-guard-')
    expect(launch(dir, false)).toEqual({ run: true })
    expect(readdirSync(dir)).toEqual([])
    expect(takePersistenceNotices()).toEqual([])
  })

  it('keeps the memory of the exchanges of a state that was read', () => {
    const dir = tempDir('lucium-guard-')
    writeFileSync(join(dir, `sync-base-${PHONE_ID}.json`), '{}')
    expect(launch(dir, true)).toEqual({ run: true })
    expect(existsSync(join(dir, `sync-base-${PHONE_ID}.json`))).toBe(true)
  })

  it('tells the person, with a sentence about the folder only when the folder was used', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const dir = tempDir('lucium-guard-')
    writeFileSync(join(dir, `sync-base-${PHONE_ID}.json`), '{}')
    launch(dir, false)
    const [notice] = takePersistenceNotices()
    expect(notice).toEqual({ kind: 'sync-restarted', folder: false })
    expect(noticeDialog(notice!).detail).not.toContain('dossier partagé')
    expect(noticeDialog({ kind: 'sync-restarted', folder: true }).detail).toContain('dossier partagé')
  })

  it('exchanges nothing in a run that does not write the state', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const dir = tempDir('lucium-guard-')
    const statePath = join(dir, 'state.json')
    refuseWrites(statePath, 'test')
    try {
      expect(launch(dir, true)).toEqual({ run: false })
      expect(launch(dir, false)).toEqual({ run: false })
    } finally {
      allowWrites(statePath)
    }
  })

  it('switches the synchronisation off when the memory cannot be forgotten, and says so', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const dir = tempDir('lucium-guard-')
    const store = new SyncStore(join(dir, 'sync.json'))
    store.setEnabled(true)
    store.setMacFolderEnabled(true)
    // A directory where the book of marks goes: it cannot be written.
    mkdirSync(join(dir, 'sync-marks.json'))
    expect(launch(dir, false, store)).toEqual({ run: false })
    expect([store.config().enabled, store.macFolder().enabled]).toEqual([false, false])
    expect(takePersistenceNotices()).toEqual([{ kind: 'sync-off' }])
    expect(noticeDialog({ kind: 'sync-off' }).message).toBe('La synchronisation a été coupée')
    expect(errors).toHaveBeenCalled()
  })
})
