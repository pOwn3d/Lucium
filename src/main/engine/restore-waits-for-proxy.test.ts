// A tab brought back with its pages (a reopened tab, a rebuilt one, one that wakes) loads through the history, not through `loadURL`: it must wait for the
// proxy change of its session like any other load, so that nothing of it leaves by a route the person did not choose.

import { describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const ENTRIES = [
  { title: 'A', url: 'https://a.example/' },
  { title: 'B', url: 'https://b.example/' }
]

function pending() {
  let settle!: () => void
  const proxy = new Promise<void>((resolve) => (settle = resolve))
  return { networkSettled: () => proxy, settle }
}

describe('the pages a tab comes back with', () => {
  it('are restored once the proxy of the session is set, not before', async () => {
    const proxy = pending()
    const { page, wc } = await makePage({ networkSettled: proxy.networkSettled })
    expect(page.restoreHistory({ entries: ENTRIES, index: 1 })).toBe(true)
    await Promise.resolve()
    expect(wc.navigationHistory.restore).not.toHaveBeenCalled()
    proxy.settle()
    await vi.waitFor(() => expect(wc.navigationHistory.restore).toHaveBeenCalledTimes(1))
    expect(wc.navigationHistory.restore).toHaveBeenCalledWith({ entries: ENTRIES, index: 1 })
  })

  it('are restored at once when nothing is to be waited for', async () => {
    const { page, wc } = await makePage()
    page.restoreHistory({ entries: ENTRIES, index: 0 })
    expect(wc.navigationHistory.restore).toHaveBeenCalledTimes(1)
    void page.restoreClosedHistory(ENTRIES, 0)
    expect(wc.navigationHistory.restore).toHaveBeenCalledTimes(2)
  })

  it('of a closed tab are replayed once the proxy of the session is set, and the answer comes after', async () => {
    const proxy = pending()
    const { page, wc } = await makePage({ networkSettled: proxy.networkSettled })
    let done = false
    void page.restoreClosedHistory(ENTRIES, 1).then(() => (done = true))
    await Promise.resolve()
    expect(wc.navigationHistory.restore).not.toHaveBeenCalled()
    expect(done).toBe(false)
    proxy.settle()
    await vi.waitFor(() => expect(done).toBe(true))
    expect(wc.navigationHistory.restore).toHaveBeenCalledWith({ entries: ENTRIES, index: 1 })
  })

  it('are not restored into a page that was closed while it waited', async () => {
    const proxy = pending()
    const { page, wc } = await makePage({ networkSettled: proxy.networkSettled })
    page.restoreHistory({ entries: ENTRIES, index: 0 })
    const closed = page.restoreClosedHistory(ENTRIES, 0)
    page.destroy()
    proxy.settle()
    await closed
    expect(wc.navigationHistory.restore).not.toHaveBeenCalled()
  })
})
