// The offer of recent files, from the channel of the page to the window: who is heard, which sessions get the preload, when a page takes no offer.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FILE_OFFER } from '@shared/file-offer'

const ipcOn = vi.hoisted(() => vi.fn())
vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ ipcMain: { on: ipcOn } }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
const { ElectronEnginePreloads } = await import('./electron-engine-preloads')
const { SwitchedPreload } = await import('./switched-preload')
const { makePage } = await import('./electron-page.test-support')

afterEach(() => {
  ipcOn.mockClear()
  vi.restoreAllMocks()
})

const session = (persistent: boolean) => ({ isPersistent: () => persistent, registerPreloadScript: vi.fn(() => 'id'), unregisterPreloadScript: vi.fn() })

function engine() {
  const kept = session(true)
  const secret = session(false)
  const fileWanted = vi.fn()
  const self = Object.assign(Object.create(ElectronEnginePreloads.prototype) as Record<string, unknown>, {
    fileOffer: new SwitchedPreload({ id: 'lucium-file-offer', type: 'frame', path: () => '/p/file-offer.js' }, false),
    fileOfferServed: false,
    profiles: new Map([['default', { session: kept }]]),
    scopes: new Map([['ephemeral:1', { session: secret }]]),
    pageOfContents: (sender: { popup?: boolean }) => (sender.popup ? undefined : { fileWanted })
  })
  const set = (on: boolean): void => void (ElectronEnginePreloads.prototype as unknown as { setFileOffer(this: unknown, on: boolean): void }).setFileOffer.call(self, on)
  const ask = (mainFrame = true, multiple: unknown = false): void => {
    const frame = {}
    const event = { sender: { mainFrame: frame }, senderFrame: mainFrame ? frame : {} }
    ;(ipcOn.mock.calls.find(([channel]) => channel === FILE_OFFER.wanted)![1] as (event: unknown, accept: unknown, multiple: unknown) => void)(event, '.pdf', multiple)
  }
  /** The click of a popup window: its contents has the preload and is no page. */
  const askPopup = (run: () => Promise<unknown>) => {
    const frame = {}
    const sender = { popup: true, mainFrame: frame, executeJavaScriptInIsolatedWorld: vi.fn(run) }
    ;(ipcOn.mock.calls.find(([channel]) => channel === FILE_OFFER.wanted)![1] as (event: unknown, accept: unknown, multiple: unknown) => void)({ sender, senderFrame: frame }, '.pdf', false)
    return sender.executeJavaScriptInIsolatedWorld
  }
  return { kept, secret, fileWanted, set, ask, askPopup }
}

describe('the channel and the preload of the offer', () => {
  it('are nowhere until the offer is on, and never in a private session', () => {
    const w = engine()
    w.set(false)
    expect(ipcOn).not.toHaveBeenCalled()
    w.set(true)
    expect(w.kept.registerPreloadScript).toHaveBeenCalledTimes(1)
    expect(w.secret.registerPreloadScript).not.toHaveBeenCalled()
    w.set(false)
    expect(w.kept.unregisterPreloadScript).toHaveBeenCalledWith('lucium-file-offer')
  })

  it('hear the main frame only, and take `multiple` for nothing but a true', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const w = engine()
    w.set(true)
    w.ask(true, 'yes')
    w.ask(true, true)
    w.ask(false)
    expect(w.fileWanted.mock.calls).toEqual([['.pdf', false], ['.pdf', true]])
  })

  it('still answer a page loaded before the offer went off: its click is held', () => {
    const w = engine()
    w.set(true)
    w.set(false)
    w.ask()
    expect(w.fileWanted).toHaveBeenCalledTimes(1)
    w.set(true)
    expect(ipcOn).toHaveBeenCalledTimes(1)
  })

  it('open the system chooser of a popup window, whose click is held and which is no page, or say why they cannot', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const w = engine()
    w.set(true)
    expect(w.askPopup(async () => true)).toHaveBeenCalledWith(999, [{ code: `globalThis.${FILE_OFFER.reopen}?.() === true` }], true)
    w.askPopup(async () => Promise.reject(new Error('gone')))
    await vi.waitFor(() => expect(log).toHaveBeenCalledWith(expect.stringContaining('[file-offer]'), 'gone'))
    expect(w.fileWanted).not.toHaveBeenCalled()
  })

  it('say why when a field cannot be answered', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const w = engine()
    w.set(true)
    w.fileWanted.mockImplementationOnce(() => {
      throw new Error('boom')
    })
    w.ask()
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[file-offer]'), 'boom')
  })

  it('go into a new page unless it is private, and the window hears its pages', () => {
    expect(readFileSync(join(__dirname, 'electron-engine.ts'), 'utf8')).toContain("if (!opts.profileId.startsWith('ephemeral:')) this.fileOffer.ensure(sessionOfPage)")
    expect(readFileSync(join(__dirname, '../shell/browser-pages.ts'), 'utf8')).toContain('fileWanted: (accept, multiple, fresh) => (this.ownerOf(tab.id) ?? this).fileOffers().open(tab.id, accept, multiple, fresh),')
  })
})

describe('a page asked for a file', () => {
  const chooser = [999, [{ code: `globalThis.${FILE_OFFER.reopen}?.() === true` }], true]
  /** A real click in the page, as Chromium reports it. */
  const press = (wc: { emit(name: string, ...args: unknown[]): unknown }): void => void wc.emit('input-event', {}, { type: 'mouseDown', button: 'left' })

  it('tells the window that a real input explains the first ask, and no later one', async () => {
    const fileWanted = vi.fn((_accept: string, _multiple: boolean, _fresh: boolean) => true)
    const { page, wc } = await makePage({ events: { fileWanted } })
    page.fileWanted('.pdf', false)
    press(wc)
    page.fileWanted('.pdf', true)
    page.fileWanted(7, false)
    expect(fileWanted.mock.calls).toEqual([['.pdf', false, false], ['.pdf', true, true], ['', false, false]])
    expect(wc.executeJavaScriptInIsolatedWorld).not.toHaveBeenCalled()
  })

  it('has the system chooser opened when the window does not take it, or another debugger is on the page', async () => {
    const fileWanted = vi.fn(() => false)
    const { page, wc } = await makePage({ events: { fileWanted } })
    page.fileWanted('.pdf', false)
    expect(wc.executeJavaScriptInIsolatedWorld).toHaveBeenLastCalledWith(...chooser)
    wc.debugger.attach()
    page.fileWanted('.pdf', false)
    expect(wc.executeJavaScriptInIsolatedWorld).toHaveBeenCalledTimes(2)
    expect(fileWanted).toHaveBeenCalledTimes(1)
  })
})
