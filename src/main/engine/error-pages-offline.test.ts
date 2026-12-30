// The page « Hors ligne » says it reloads by itself (mockup T04b): PageErrors watches for the network coming back, on a page without Electron.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeContents, fakeHost } from './page-errors.test-support'

const network = vi.hoisted(() => ({ online: false }))
vi.mock('electron', () => ({ clipboard: { writeText: vi.fn() }, shell: { openExternal: vi.fn(async () => undefined) }, net: { isOnline: () => network.online } }))
vi.mock('./page-cover', async () => ({ PageCover: (await import('./page-errors.test-support')).FakeCover }))

const { PageErrors, RECONNECT_POLL_MS } = await import('./error-pages')

/** A page whose load of `url` failed with `description`, and whose error document has been written. */
async function failed(description: string) {
  const wc = new FakeContents()
  const host = fakeHost()
  const errors = new PageErrors(wc as never, host as never)
  wc.emit('did-fail-load', {}, -106, description, 'https://site.example/', true)
  wc.emit('dom-ready')
  await vi.advanceTimersByTimeAsync(0)
  return { wc, host, errors }
}
const later = () => vi.advanceTimersByTimeAsync(RECONNECT_POLL_MS)

beforeEach(() => {
  vi.useFakeTimers()
  network.online = false
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the page « Hors ligne »', () => {
  it('asks for the address again once the network is back, and once only', async () => {
    const { host } = await failed('ERR_INTERNET_DISCONNECTED')
    await later()
    expect(host.reload).not.toHaveBeenCalled()
    network.online = true
    await later()
    await later()
    expect(host.reload).toHaveBeenCalledTimes(1)
  })

  it('does not loop when the system says it is online at the time of the failure: only the passage from no network counts', async () => {
    network.online = true
    const { host } = await failed('ERR_INTERNET_DISCONNECTED')
    await later()
    await later()
    expect(host.reload).not.toHaveBeenCalled()
  })

  it.each(['ERR_NETWORK_CHANGED', 'ERR_NAME_NOT_RESOLVED'])('asks again once the network is back after %s, the failures a lost network gives', async (description) => {
    const { host } = await failed(description)
    await later()
    network.online = true
    await later()
    expect(host.reload).toHaveBeenCalledTimes(1)
  })

  it.each(['ERR_CONNECTION_REFUSED'])('watches nothing for %s', async (description) => {
    const { host } = await failed(description)
    await later()
    network.online = true
    await later()
    expect(host.reload).not.toHaveBeenCalled()
  })

  it('stops watching when the tab goes elsewhere or is closed, and not on a button of the page', async () => {
    const left = await failed('ERR_INTERNET_DISCONNECTED')
    left.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: 'https://ailleurs.example/' })
    const closed = await failed('ERR_INTERNET_DISCONNECTED')
    closed.errors.dispose()
    const button = await failed('ERR_INTERNET_DISCONNECTED')
    button.wc.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false, url: 'lucium-error:copy-address?n=x' })
    await later()
    network.online = true
    await later()
    expect(left.host.reload).not.toHaveBeenCalled()
    expect(closed.host.reload).not.toHaveBeenCalled()
    expect(button.host.reload).toHaveBeenCalledTimes(1)
  })
})
