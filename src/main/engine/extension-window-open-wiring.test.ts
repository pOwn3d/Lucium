// The windows of extensions that are not tabs answer `window.open` themselves: the popup of an icon (on a profile made over the real library) and the
// background page of a Manifest V2 extension (on the engine constructed). What is left, a real popup in a real window, is not checked here.

import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { constructEngine, emitApp } from './engine-constructed.test-support'
import { inertEngine, LibraryWindow, madeSessions } from '../profile-made.test-support'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())
vi.mock('electron-chrome-extensions', async () => ({ ElectronChromeExtensions: (await import('../profile-made.test-support')).realLibrary() }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const engineMethods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const ID = 'abcdefghijklmnopabcdefghijklmnop'
type Handler = (details: { url: string; disposition: string }) => { action: string }

class ExtensionContents extends EventEmitter {
  handler: Handler | null = null
  readonly debugger = { isAttached: () => false }
  constructor(
    private readonly type = 'window',
    readonly session: unknown = {},
    private readonly url = `chrome-extension://${ID}/popup.html`
  ) {
    super()
  }
  getType(): string {
    return this.type
  }
  getURL(): string {
    return this.url
  }
  setWindowOpenHandler(handler: Handler): void {
    this.handler = handler
  }
  click(): void {
    this.emit('input-event', {}, { type: 'mouseDown' })
  }
  open(url: string, disposition = 'foreground-tab'): { action: string } {
    if (!this.handler) throw new Error('no window open handler: Electron would make a window')
    return this.handler({ url, disposition })
  }
}

const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

beforeEach(() => {
  warn.mockClear()
  madeSessions.clear()
})

/** The popup of an icon, shown by the library of profile `p` over window 5. */
function popupOfProfile(createTab = vi.fn(async (..._args: unknown[]) => 'tab-1')) {
  const notice = vi.fn()
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as object, inertEngine({ requireHooks: () => ({ createTab }), notice, popupCount: 0, closePopupOnPageClick: () => undefined }))
  const profile = engineMethods['ensureProfile']!.call(engine, 'p') as { extensions: EventEmitter }
  const contents = new ExtensionContents()
  const browserWindow = Object.assign(new EventEmitter(), { webContents: contents, isDestroyed: () => false })
  profile.extensions.emit('browser-action-popup-created', Object.assign(new EventEmitter(), { browserWindow, parent: new LibraryWindow(5), extensionId: ID }))
  return { contents, createTab, notice }
}

describe('window.open in the popup of an extension icon', () => {
  it('ouvre un onglet pour un lien web, in the window and the profile of the icon, and no window', () => {
    const { contents, createTab } = popupOfProfile()
    contents.click()
    expect(contents.open('https://example.com/login')).toEqual({ action: 'deny' })
    expect(createTab).toHaveBeenCalledExactlyOnceWith('https://example.com/login', true, 5, 'p')
  })

  it('opens one tab for one click', () => {
    const { contents, createTab } = popupOfProfile()
    contents.click()
    contents.open('https://example.com/a')
    contents.open('https://example.com/b')
    expect(createTab).toHaveBeenCalledOnce()
    expect(warn).toHaveBeenCalledWith('[extensions] refused a window.open that no click explains, from the popup of an extension')
  })

  it('opens a page of its own extension, as `window.open(chrome.runtime.getURL(…))` asks', () => {
    const { contents, createTab } = popupOfProfile()
    contents.click()
    contents.open(`chrome-extension://${ID}/options.html`)
    expect(createTab).toHaveBeenCalledExactlyOnceWith(`chrome-extension://${ID}/options.html`, true, 5, 'p')
  })

  it('refuse sans geste', () => {
    const { contents, createTab } = popupOfProfile()
    expect(contents.open('https://example.com/')).toEqual({ action: 'deny' })
    expect(createTab).not.toHaveBeenCalled()
  })

  it('refuse un schéma non web, and names the scheme alone', () => {
    const { contents, createTab } = popupOfProfile()
    contents.click()
    expect(contents.open('file:///Users/someone/secret')).toEqual({ action: 'deny' })
    expect(createTab).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith('[extensions] refused a window.open to file:, from the popup of an extension')
  })

  it('tells the user when the tab cannot be opened', async () => {
    const { contents, notice } = popupOfProfile(
      vi.fn(async () => {
        throw new Error('the space is locked')
      })
    )
    contents.click()
    contents.open('https://example.com/')
    await new Promise((resolve) => setImmediate(resolve))
    expect(notice).toHaveBeenCalledExactlyOnceWith(t('engine.impossible-d-ouvrir-un-onglet-dans-cette-fenetre-pour'))
    expect(warn).toHaveBeenCalledWith('[extensions] cannot open the tab asked by the popup of an extension:', 'the space is locked')
  })
})

describe('window.open in the background page of a Manifest V2 extension', () => {
  async function backgroundPage() {
    const engine = await constructEngine()
    const session = {}
    const createTab = vi.fn(async (..._args: unknown[]) => 'tab-1')
    engine.setExtensionTabHooks({ createTab } as never)
    Object.assign(engine, { profiles: new Map([['p', { session }]]) })
    const contents = new ExtensionContents('backgroundPage', session, `chrome-extension://${ID}/_generated_background_page.html`)
    emitApp('web-contents-created', contents)
    /** A click anywhere else in the application (the icon of the extension): a background page has no input of its own. */
    const elsewhere = new ExtensionContents()
    emitApp('web-contents-created', elsewhere)
    return { contents, elsewhere, createTab }
  }

  it('opens a tab of its profile for a click made elsewhere, once', async () => {
    const { contents, elsewhere, createTab } = await backgroundPage()
    elsewhere.click()
    expect(contents.open('https://example.com/')).toEqual({ action: 'deny' })
    expect(contents.open('https://example.com/again')).toEqual({ action: 'deny' })
    expect(createTab).toHaveBeenCalledExactlyOnceWith('https://example.com/', true, undefined, 'p')
  })

  it('opens a page of its own extension', async () => {
    const { contents, elsewhere, createTab } = await backgroundPage()
    elsewhere.click()
    contents.open(`chrome-extension://${ID}/options.html`)
    expect(createTab).toHaveBeenCalledExactlyOnceWith(`chrome-extension://${ID}/options.html`, true, undefined, 'p')
  })

  it('refuses without a click', async () => {
    const { contents, createTab } = await backgroundPage()
    expect(contents.open('https://example.com/')).toEqual({ action: 'deny' })
    expect(createTab).not.toHaveBeenCalled()
  })

  it('leaves every other web contents as it is', async () => {
    const { elsewhere } = await backgroundPage()
    expect(elsewhere.handler).toBeNull()
  })
})
