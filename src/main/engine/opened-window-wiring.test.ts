// `window.open('about:blank', '_blank')`: a shop opens an empty window on the click, asks its server for the address of the product, then writes it
// into that window. The real handler of the page runs over fakes; that Electron connects the contents it hands over to the page that asked is
// checked in a real application (tests/e2e/script-window.spec.ts).

import { describe, expect, it, vi } from 'vitest'
import { engineForPages, FakePageContents, madeViews, makePage } from './electron-page.test-support'
import { ElectronOpenedWindow, openerAddressOf } from './popup-windows'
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

  it('has the address of its opener read when it is made, before that page can go elsewhere', async () => {
    const opener = { url: 'https://boutique.example/escarpins' }
    const contents = { ...contentsOf(), opener }
    const { wc } = await shopPage((window) => void (window as ElectronOpenedWindow).take(contents.session as never))
    ;(wc.open('about:blank') as Answer).createWindow!({ webContents: contents })
    opener.url = 'https://ailleurs.example/'
    expect(openerAddressOf(contents as never)).toBe('https://boutique.example/escarpins')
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
    expect(error).toHaveBeenCalledWith(expect.stringContaining('cannot make a page'), 'no room')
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

  it('is not given to a page that is not a web page (the page of an extension in a tab): it keeps getting a link', async () => {
    const openScriptWindow = vi.fn()
    // The user's setting lets this page open windows: the refusal is not the one of a click that is missing.
    const { wc, events } = await makePage({ events: { openScriptWindow }, popupPolicy: () => true })
    wc.url = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/page.html'
    expect(wc.open('about:blank')).toEqual({ action: 'deny' })
    expect(openScriptWindow).not.toHaveBeenCalled()
    expect(events.openWindow).toHaveBeenCalledWith('about:blank', 'foreground', true, 'foreground-tab', '')
  })
})

describe('the contents of a window a page opened', () => {
  it('are not taken once they are destroyed', () => {
    const contents = { ...contentsOf(), isDestroyed: () => true }
    const window = new ElectronOpenedWindow(contents as never)
    expect(window.take(contents.session as never)).toBeUndefined()
    expect(window.taken).toBe(false)
  })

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

  /** The real `createPage` of the engine, run on the stand-in. */
  async function realCreatePage(engine: unknown) {
    const { ElectronEngine } = await import('./electron-engine')
    const createPage = (ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>)['createPage']!
    return (...args: unknown[]) => createPage.call(engine, ...args)
  }

  const pageEvents = () => ({ update: vi.fn(), focused: vi.fn(), domReady: vi.fn(), searchSelection: vi.fn(), found: vi.fn(), openWindow: vi.fn() })

  it('become the contents of the page a private window asks its own scope for', async () => {
    const { engine } = await engineForPages()
    const session = (engine.scopes as Map<string, { session: object }>).get('private')!.session
    const contents = Object.assign(new FakePageContents(), { session })
    const { EphemeralScope } = await import('./ephemeral-scope')
    const host = { createPage: await realCreatePage(engine) }
    const privateWindow = new EphemeralScope(host as never, { key: 'private', prefix: 'private/', windowId: 'main', session } as never)
    const window = new ElectronOpenedWindow(contents as never)
    privateWindow.createPage({ id: 'tab-2', profileId: 'default', adopt: window }, pageEvents() as never)
    expect((madeViews.at(-1)!.options as { webContents?: unknown }).webContents).toBe(contents)
    expect(window.taken).toBe(true)
  })

  it('say of the page made of them what they were made with: a Space of its own for full screen, whatever the tab asks', async () => {
    const { engine } = await engineForPages()
    const session = (engine.scopes as Map<string, { session: object }>).get('private')!.session
    const create = await realCreatePage(engine)
    for (const prepared of [true, false]) {
      const contents = Object.assign(new FakePageContents(), { session })
      const window = new ElectronOpenedWindow(contents as never, prepared)
      const page = create({ id: `tab-${prepared}`, profileId: 'private', adopt: window, ownSpace: !prepared }, pageEvents()) as { ownSpace: boolean }
      expect(page.ownSpace).toBe(prepared)
    }
  })

  it('are closed when the page of the tab cannot be made of them, and the failure is passed on', async () => {
    const { engine } = await engineForPages()
    const session = (engine.scopes as Map<string, { session: object }>).get('private')!.session
    const contents = Object.assign(new FakePageContents(), { session })
    // Something of the wiring of the page fails, after the window was taken.
    vi.spyOn(engine.popups as unknown as { watch: () => void }, 'watch').mockImplementation(() => {
      throw new Error('no page')
    })
    const create = await realCreatePage(engine)
    const window = new ElectronOpenedWindow(contents as never)
    expect(() => create({ id: 'tab-2', profileId: 'private', adopt: window }, pageEvents())).toThrow('no page')
    await new Promise((resolve) => setImmediate(resolve))
    expect(contents.close).toHaveBeenCalledOnce()
  })
})
