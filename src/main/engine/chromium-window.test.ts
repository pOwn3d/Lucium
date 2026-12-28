// A link or a `window.open` that becomes a tab: the shell takes the window Chromium made, which loads itself with its form, cookies and opener.
// The real handler of the page runs over fakes; what Chromium does with the window is checked in a real application (tests/e2e/).

import { describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'
import type { WindowTaker } from './types'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

interface Answer {
  action: string
  outlivesOpener?: boolean
  overrideBrowserWindowOptions?: { webPreferences?: Record<string, unknown> }
  createWindow?: (options: { webContents?: unknown }) => unknown
}

const contentsOf = () => ({ session: {}, isDestroyed: () => false, close: vi.fn() })
const postBody = { contentType: 'application/x-www-form-urlencoded', data: [{ type: 'rawData', bytes: Buffer.from('mois=12') }] }
const elsewhere = { referrer: { url: 'https://boutique.example/', policy: 'default' } }

/** A page of a shop, clicked, whose shell takes every window it is offered (`taker` is what it answers; null: it says no). */
async function shopPage(taker: Partial<WindowTaker> | null = {}) {
  const take = vi.fn()
  const takeWindow = vi.fn(() => (taker === null ? null : { autoplay: 'allow' as const, ownSpace: false, take, ...taker }))
  const made = await makePage({ events: { takeWindow } })
  made.wc.url = 'https://boutique.example/panier'
  made.wc.click()
  return { ...made, take, takeWindow }
}

describe('a window that becomes a tab', () => {
  it('is left to Chromium to load: the form to another site goes to the tab without being replayed', async () => {
    const { wc, take, events, takeWindow } = await shopPage()
    const answer = wc.open('https://banque.example/payer', { postBody, ...elsewhere }) as Answer
    expect(answer.action).toBe('allow')
    expect(answer.outlivesOpener).toBe(true)
    expect(takeWindow).toHaveBeenCalledExactlyOnceWith({ url: 'https://banque.example/payer', disposition: 'foreground', chromium: 'foreground-tab', features: '' })
    const contents = contentsOf()
    take.mockImplementation((window) => window.take(contents.session))
    expect(answer.createWindow!({ webContents: contents })).toBe(contents)
    expect(events.openWindow).not.toHaveBeenCalled()
    await new Promise((resolve) => setImmediate(resolve))
    expect(contents.close).not.toHaveBeenCalled()
  })

  it('is made with the autoplay rule and the full screen of the address it goes to, and no looser setting than any window of a page', async () => {
    const { wc } = await shopPage({ autoplay: 'block', ownSpace: true })
    const preferences = (wc.open('https://video.example/') as Answer).overrideBrowserWindowOptions?.webPreferences
    expect(preferences).toMatchObject({ sandbox: true, contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'document-user-activation-required', disableHtmlFullscreenWindowResize: true })
  })

  it('tells the tab that the window was made for a Space of its own, which the engine cannot read from it', async () => {
    const { wc, take } = await shopPage({ ownSpace: true })
    ;(wc.open('https://video.example/') as Answer).createWindow!({ webContents: contentsOf() })
    expect(take.mock.calls[0]![0]).toMatchObject({ ownSpace: true })
  })

  it('stays an address the shell opens when the shell says no', async () => {
    const { wc, events } = await shopPage(null)
    expect(wc.open('https://banque.example/payer')).toEqual({ action: 'deny' })
    expect(events.openWindow).toHaveBeenCalledOnce()
  })

  it.each([
    ['a ⌘-click on a link: its tab makes its page when it is shown', { disposition: 'background-tab' }],
    ['a ⌥⌘-click, whose window Electron would close', { disposition: 'other' }],
    ['a Shift+click, a Glance', { disposition: 'new-window' }]
  ])('is not offered for %s', async (_what, details) => {
    const { wc, takeWindow } = await shopPage()
    expect(wc.open('https://banque.example/', details)).toEqual({ action: 'deny' })
    expect(takeWindow).not.toHaveBeenCalled()
  })

  it('is offered for a form sent behind (⌘-click on its button), which only the window carries', async () => {
    const { wc, takeWindow } = await shopPage()
    expect((wc.open('https://banque.example/', { disposition: 'background-tab', postBody, ...elsewhere }) as Answer).action).toBe('allow')
    expect(takeWindow).toHaveBeenCalledOnce()
  })

  it('is not offered without a click that explains the window', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const takeWindow = vi.fn()
    const { wc } = await makePage({ events: { takeWindow } })
    wc.url = 'https://boutique.example/'
    expect(wc.open('https://banque.example/')).toEqual({ action: 'deny' })
    expect(takeWindow).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('is not offered to a page that is not a web page (the page of an extension in a tab)', async () => {
    const takeWindow = vi.fn()
    const { wc, events } = await makePage({ events: { takeWindow }, popupPolicy: () => true })
    wc.url = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/page.html'
    expect(wc.open('https://banque.example/')).toEqual({ action: 'deny' })
    expect(takeWindow).not.toHaveBeenCalled()
    expect(events.openWindow).toHaveBeenCalledOnce()
  })
})
