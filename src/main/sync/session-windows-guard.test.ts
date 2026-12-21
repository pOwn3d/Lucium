// The guard of docs/synchronisation.md §10.6 on the way IN, for a Windows PC (card 1955): an iPhone that sends an address with credentials or a token without having cleaned
// it (a hostile or older one) is not believed. The way out is stubbed to a no-op here so that only the gate on reception can be what keeps the credentials out.
import { describe, expect, it, vi } from 'vitest'
import { Device, MAC_ID, PHONE_ID, sync } from './session-rig.test-support'
import { trackedViewOf } from './state-view'

vi.mock('@shared/sync-address', async (importOriginal) => ({ ...(await importOriginal<typeof import('@shared/sync-address')>()), sendableAddress: <T>(value: T): T => value }))

describe('a Windows PC receiving from an iPhone that does not clean its addresses', () => {
  it('refuses an address with a user name and a password, and takes the token off an address that has one', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const windows = new Device(MAC_ID, 'windows', { spaces: [{ id: 'sp-main' }] })
    const phone = new Device(PHONE_ID, 'ios', { spaces: [{ id: 'sp-main' }], favorites: [{ id: 'fav-ok', url: 'https://ok.example/' }] })
    windows.edit((s) => s)
    phone.edit((s) => s)
    phone.state = {
      ...phone.state,
      favorites: [
        ...phone.state.favorites,
        { id: 'fav-cred', url: 'https://user:pass@a.example/', title: 'x', profileId: 'default' },
        { id: 'fav-token', url: 'https://b.example/?access_token=abc123&a=1', title: 'y', profileId: 'default' }
      ]
    }
    phone.marks.update(trackedViewOf(phone.state), phone.clock)
    const result = await sync(windows, phone)
    expect(result.mac).toMatchObject({ ok: true })
    const ids = windows.state.favorites.map((f) => f.id)
    expect(ids).toContain('fav-ok')
    expect(ids).not.toContain('fav-cred')
    expect(windows.state.favorites.map((f) => f.url).join(' ')).not.toMatch(/user:pass|abc123/)
    log.mockRestore()
  })
})
