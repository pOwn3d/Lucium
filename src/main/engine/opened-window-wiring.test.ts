// `window.open('about:blank', '_blank')`: a shop opens an empty window on the click, asks its server for the address of the product, then writes it
// into that window. The real handler of the page runs over fakes; that Electron connects the contents it hands over to the page that asked is
// checked in a real application (tests/e2e/script-window.spec.ts).

import { describe, expect, it, vi } from 'vitest'
import { engineForPages, FakePageContents, madeViews, makePage } from './electron-page.test-support'
import { ElectronOpenedWindow } from './popup-windows'
import type { OpenedWindow } from './types'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

interface Answer {
  action: string
  outlivesOpener?: boolean
  overrideBrowserWindowOptions?: { webPreferences?: Record<string, unknown> }
  createWindow?: (options: { webContents?: unknown }) => unknown
}

const contentsOf = (session: object = {}) => ({ session, isDestroyed: () => false, close: vi.fn() })

async function shopPage(openScriptWindow?: (window: OpenedWindow, disposition: string) => void) {
  const made = await makePage({ events: openScriptWindow ? { openScriptWindow: vi.fn(openScriptWindow) } : {} })
  made.wc.url = 'https://boutique.example/escarpins'
  made.wc.click()
  return made
}

describe('an empty window a page opens and writes into', () => {
  it('is allowed, and the contents Electron connected to the page are the ones handed to the shell', async () => {
    let handed: OpenedWindow | undefined
    const contents = contentsOf()
    const { wc, events } = await shopPage((window) => {
      handed = window
      expect((window as ElectronOpenedWindow).take(contents.session as never)).toBe(contents)
    })
    const answer = wc.open('about:blank') as Answer
    expect(answer.action).toBe('allow')
    expect(answer.outlivesOpener).toBe(true)
    expect(answer.overrideBrowserWindowOptions?.webPreferences).toMatchObject({ sandbox: true, contextIsolation: true, nodeIntegration: false })
    expect(answer.createWindow!({ webContents: contents })).toBe(contents)
    expect(handed?.taken).toBe(true)
    expect(events.openWindow).not.toHaveBeenCalled()
    await new Promise((resolve) => setImmediate(resolve))
    expect(contents.close).not.toHaveBeenCalled()
  })

  it('is made with the smallest text size of the settings, as any tab: it cannot be set once the window exists', async () => {
    const { wc } = await makePage({ events: { openScriptWindow: vi.fn() }, minimumFontSize: 18 })
    wc.url = 'https://boutique.example/'
    wc.click()
    expect((wc.open('about:blank') as Answer).overrideBrowserWindowOptions?.webPreferences).toMatchObject({ minimumFontSize: 18 })
  })

  it('closes contents that no tab took, and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const contents = contentsOf()
    const { wc } = await shopPage(() => {})
    const answer = wc.open('about:blank') as Answer
    answer.createWindow!({ webContents: contents })
    await new Promise((resolve) => setImmediate(resolve))
    expect(contents.close).toHaveBeenCalledOnce()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no tab took the window'))
    warn.mockRestore()
  })

  it('closes contents whose tab could not be made, and logs why', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const contents = contentsOf()
    const { wc } = await shopPage(() => {
      throw new Error('no room')
    })
    const answer = wc.open('about:blank') as Answer
    expect(answer.createWindow!({ webContents: contents })).toBe(contents)
    await new Promise((resolve) => setImmediate(resolve))
    expect(contents.close).toHaveBeenCalledOnce()
    expect(error).toHaveBeenCalledWith(expect.stringContaining('cannot make a tab'), 'no room')
    error.mockRestore()
    warn.mockRestore()
  })

  it('stays a refused window and a link for a shell that cannot adopt it (a mini window, a web app)', async () => {
    const { wc, events } = await shopPage()
    expect(wc.open('about:blank')).toEqual({ action: 'deny' })
    expect(events.openWindow).toHaveBeenCalledWith('about:blank', 'foreground', true, 'foreground-tab', '')
  })

  it('is still one window per click: a script on its own opens nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const openScriptWindow = vi.fn()
    const { wc } = await makePage({ events: { openScriptWindow } })
    wc.url = 'https://boutique.example/'
    expect(wc.open('about:blank')).toEqual({ action: 'deny' })
    expect(openScriptWindow).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('the contents of a window a page opened', () => {
  it('are taken once, and never by a tab of another session', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const contents = contentsOf()
    const window = new ElectronOpenedWindow(contents as never)
    expect(window.take({} as never)).toBeUndefined()
    expect(window.taken).toBe(false)
    expect(window.take(contents.session as never)).toBe(contents)
    expect(window.take(contents.session as never)).toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  it('become the contents of the page the engine makes for the tab, a private one too', async () => {
    const { engine } = await engineForPages()
    const scope = (engine.scopes as Map<string, { session: object }>).get('private')!
    const contents = Object.assign(new FakePageContents(), { session: scope.session })
    const { ElectronEngine } = await import('./electron-engine')
    const createPage = (ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>)['createPage']!
    const window = new ElectronOpenedWindow(contents as never)
    createPage.call(engine, { id: 'tab-2', profileId: 'private', adopt: window }, { update: vi.fn(), focused: vi.fn(), domReady: vi.fn(), searchSelection: vi.fn(), found: vi.fn(), openWindow: vi.fn() })
    expect((madeViews.at(-1)!.options as { webContents?: unknown }).webContents).toBe(contents)
    expect(window.taken).toBe(true)
  })
})
