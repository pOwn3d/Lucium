// Three devices that never all meet: a Mac, a Windows PC and an iPhone, each with its own state, marks and clock, joined two by two by real sockets (docs/synchronisation.md §8).
// The Mac and the PC meet by the folder in real life and each of them meets the iPhone on the local network; here every link is a session, which is the same merge.
// What is asserted is what a person would see: the same tabs everywhere whatever the order of the meetings, no copy of a tab, no deletion undone, and no cookie, token or password on any device.
import { describe, expect, it } from 'vitest'
import { reduce } from '@shared/sidebar'
import { filterEntity } from './inbound-filter'
import type { SyncCategory } from '@shared/sync-ipc'
import { MarkBook } from './marks'
import { Device, NOW, sync, synced } from './session-rig.test-support'
import { snapshotOf, trackedViewOf } from './state-view'

const ctx = (): { now: number; newId: () => string } => ({ now: 0, newId: () => 'id' })
const MAC = 'mac-device-0000000001'
const PC = 'win-device-0000000001'
const PHONE = 'iphone-device-0000001'
const pinned = (device: Device): string[] => device.state.tabs.filter((tab) => tab.pinned).map((tab) => tab.id).sort()
const trio = (): { mac: Device; pc: Device; phone: Device } => {
  const mac = new Device(MAC, 'mac', { tabs: [{ id: 'tab-mac', spaceId: 'sp-main', anchorUrl: 'https://mac.example/' }, { id: 'tab-shared', spaceId: 'sp-main', anchorUrl: 'https://shared.example/', customTitle: 'Shared' }] })
  const pc = new Device(PC, 'windows', { tabs: [{ id: 'tab-pc', spaceId: 'sp-main', anchorUrl: 'https://pc.example/' }, { id: 'tab-shared', spaceId: 'sp-main', anchorUrl: 'https://shared.example/', customTitle: 'Shared' }] })
  const phone = new Device(PHONE, 'ios', { tabs: [{ id: 'tab-phone', spaceId: 'sp-main', anchorUrl: 'https://phone.example/' }] })
  for (const device of [mac, pc, phone]) device.edit((state) => state)
  return { mac, pc, phone }
}
type Trio = ReturnType<typeof trio>
const LINKS: Array<[keyof Trio, keyof Trio]> = [['mac', 'pc'], ['mac', 'phone'], ['pc', 'phone']]

/** Meets the links in the given order, as many rounds as asked; every session must succeed. */
async function meet(devices: Trio, order: number[], rounds = 1): Promise<void> {
  for (let round = 0; round < rounds; round++)
    for (const index of order) {
      const [a, b] = LINKS[index]!
      const result = await sync(devices[a], devices[b])
      expect(result.mac, `${a}-${b}`).toMatchObject({ ok: true })
      expect(result.phone, `${b}-${a}`).toMatchObject({ ok: true })
    }
}
const same = (devices: Trio): void => {
  expect(synced(devices.pc)).toEqual(synced(devices.mac))
  expect(synced(devices.phone)).toEqual(synced(devices.mac))
}
const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]
const rename = (device: Device, title: string, advanceMs = 1000): void =>
  device.edit((state) => reduce(state, { type: 'tab/rename', id: 'tab-shared', title }, ctx()), advanceMs)

describe('three devices converge', () => {
  it.each(ORDERS)('to the union of their tabs, with no copy, whatever the order of the meetings (%j)', async (...order) => {
    const devices = trio()
    await meet(devices, order, 2)
    same(devices)
    for (const device of [devices.mac, devices.pc, devices.phone]) {
      expect(pinned(device)).toEqual(['tab-mac', 'tab-pc', 'tab-phone', 'tab-shared'])
      expect(device.state.spaces.map((space) => space.id)).toEqual(['sp-main'])
    }
  })

  it('in one round for a chain and two for the worst order, then writes nothing more', async () => {
    const devices = trio()
    await meet(devices, [0, 1, 2], 1)
    same(devices)
    const applied = [devices.mac, devices.pc, devices.phone].map((device) => device.applied.length)
    await meet(devices, [2, 1, 0], 1)
    expect([devices.mac, devices.pc, devices.phone].map((device) => device.applied.length)).toEqual(applied)
  })

  it.each(ORDERS)('settles one field changed on the three devices at once the same way everywhere (%j)', async (...order) => {
    const devices = trio()
    await meet(devices, [0, 1, 2], 2)
    rename(devices.mac, 'from mac', 1000)
    rename(devices.pc, 'from pc', 2000)
    rename(devices.phone, 'from phone', 3000)
    await meet(devices, order, 2)
    same(devices)
    expect(devices.mac.state.tabs.find((tab) => tab.id === 'tab-shared')?.customTitle).toBe('from phone')
  })

  it.each(ORDERS)('carries a deletion to every device and never brings the tab back (%j)', async (...order) => {
    const devices = trio()
    await meet(devices, [0, 1, 2], 2)
    devices.pc.edit((state) => ({ ...state, tabs: state.tabs.filter((tab) => tab.id !== 'tab-mac') }))
    await meet(devices, order, 3)
    same(devices)
    for (const device of [devices.mac, devices.pc, devices.phone]) expect(pinned(device)).toEqual(['tab-pc', 'tab-phone', 'tab-shared'])
  })

  it('keeps a change on a tab over its deletion on another device, on all three', async () => {
    const devices = trio()
    await meet(devices, [0, 1, 2], 2)
    devices.mac.edit((state) => ({ ...state, tabs: state.tabs.filter((tab) => tab.id !== 'tab-shared') }))
    rename(devices.phone, 'kept', 3000)
    await meet(devices, [1, 2, 0], 3)
    same(devices)
    expect(pinned(devices.pc)).toContain('tab-shared')
  })

  it('does not copy a tab that two devices made apart with the same address and a different identifier into one', async () => {
    const devices = trio()
    await meet(devices, [0, 1, 2], 2)
    devices.mac.edit((state) => ({ ...state, tabs: [...state.tabs, { ...state.tabs[0]!, id: 'tab-x1', anchorUrl: 'https://same.example/', pinned: true }] }))
    devices.pc.edit((state) => ({ ...state, tabs: [...state.tabs, { ...state.tabs[0]!, id: 'tab-x2', anchorUrl: 'https://same.example/', pinned: true }] }))
    await meet(devices, [0, 1, 2], 2)
    same(devices)
    for (const device of [devices.mac, devices.pc, devices.phone]) expect(pinned(device).filter((id) => id.startsWith('tab-x'))).toEqual(['tab-x1', 'tab-x2'])
  })
})

describe('nothing of an authentication crosses between the three', () => {
  const LEAK = /user:pass|SECRETVALUE|SIDVALUE|hunter2/
  const traps = { cookie: 'SID=SIDVALUE', session: 'SIDVALUE', password: 'hunter2', authToken: 'SECRETVALUE' }

  it.each(['mac', 'pc', 'phone'] as const)('keeps cookies, passwords and tokens held by the %s off the two others, in every order', async (origin) => {
    const devices = trio()
    const holder = devices[origin]
    const own = `tab-${origin}`
    holder.edit((state) => ({
      ...state,
      tabs: state.tabs.map((tab) => (tab.id === own ? ({ ...tab, ...traps, anchorUrl: 'https://user:pass@h.example/?token=SECRETVALUE&a=1' } as never) : tab)),
      favorites: [{ id: 'fav-x', url: 'https://f.example/?access_token=SECRETVALUE&b=2', title: 'f', profileId: 'default' } as never]
    }))
    await meet(devices, [LINKS.findIndex(([a, b]) => a === origin || b === origin), 0, 1, 2], 2)
    for (const [name, device] of Object.entries(devices)) {
      if (name === origin) continue
      expect(JSON.stringify(device.state), name).not.toMatch(LEAK)
      expect(JSON.stringify(device.applied), name).not.toMatch(LEAK)
      expect(JSON.stringify(device.marks), name).not.toMatch(LEAK)
      expect(device.state.favorites.find((favorite) => favorite.id === 'fav-x')?.url, name).toBe('https://f.example/?b=2')
      expect(device.state.tabs.find((tab) => tab.id === own)?.anchorUrl, name).toBe('https://h.example/?a=1')
    }
  })

  it('does not even put a field named like an authentication in what it sends, whatever the state holds', () => {
    const state = trio().pc.state
    const dirty = { ...state, tabs: state.tabs.map((tab) => ({ ...tab, ...traps })) as never, favorites: [{ id: 'f', url: 'https://f.example/', title: 'f', profileId: 'default', ...traps } as never] }
    const marks = new MarkBook(PC)
    marks.update(trackedViewOf(dirty), NOW)
    const snapshot = snapshotOf(dirty, marks, { categories: new Set<SyncCategory>(['structure']), withheld: new Set(), base: null })
    expect(JSON.stringify(snapshot)).not.toMatch(LEAK)
    expect(Object.keys(snapshot.entities['tab'] ?? {}).length).toBeGreaterThan(0)
  })

  it('takes a field named like an authentication off what comes in, whatever the kind', () => {
    for (const kind of ['tab', 'favorite', 'space', 'folder', 'archived']) {
      const result = filterEntity({ kind, id: 'x', fields: { pinned: true, url: 'https://h.example/', cookie: 'v', sessionId: 'v', passwordHash: 'v', apiToken: 'v', name: 'ok' } })
      expect(result.accepted, kind).toBe(true)
      expect(Object.keys((result as { fields: object }).fields).filter((name) => /cookie|session|passw|token/i.test(name)), kind).toEqual([])
    }
  })
})
