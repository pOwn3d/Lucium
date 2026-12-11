// The windows of extensions that are not tabs answer `window.open` themselves: the popup of an icon (on a profile made over the real library) and the
// background page of a Manifest V2 extension (on the engine constructed). The popup and the hidden relay page also keep their main frame on the pages of
// their extension. What is left, a real popup in a real window, is not checked here.

import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { constructEngine, emitApp } from './engine-constructed.test-support'
import { inertEngine, LibraryWindow, madeSessions } from '../profile-made.test-support'

/** The views the engine makes for its relay pages, with the contents a test drives. */
const views = vi.hoisted(() => ({ make: (): unknown => ({}), made: [] as unknown[] }))
vi.mock('electron', async () => ({
  ...(await (await import('./engine-constructed.test-support')).engineElectron()),
  WebContentsView: class {
    readonly webContents = views.make()
    constructor() {
      views.made.push(this)
    }
  }
}))
vi.mock('electron-chrome-extensions', async () => ({ ElectronChromeExtensions: (await import('../profile-made.test-support')).realLibrary() }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const engineMethods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const ID = 'abcdefghijklmnopabcdefghijklmnop'
type Handler = (details: { url: string; disposition: string }) => { action: string }
const NAVIGATIONS = ['will-navigate', 'will-redirect', 'will-frame-navigate'] as const
type NavigationName = (typeof NAVIGATIONS)[number]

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
  /** The frames of the window: its own document alone, unless a test puts others. */
  frames: Array<{ origin: string }> = [{ origin: `chrome-extension://${ID}` }]
  get mainFrame(): { framesInSubtree: Array<{ origin: string }> } {
    return { framesInSubtree: this.frames }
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
  /** A navigation as Electron tells of it; whether it was stopped. */
  navigate(name: NavigationName, url: string, isMainFrame = true): boolean {
    const preventDefault = vi.fn()
    this.emit(name, { url, isMainFrame, preventDefault })
    return preventDefault.mock.calls.length > 0
  }
  loadURL(): Promise<void> {
    return Promise.resolve()
  }
  isDestroyed(): boolean {
    return false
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

/** The engine as `main()` makes it, with profile `p` made for real over the library. */
async function engineWithProfile(createTab: ReturnType<typeof vi.fn>) {
  const engine = await constructEngine()
  engine.setExtensionTabHooks({ createTab } as never)
  const notice = vi.fn()
  Object.assign(engine, inertEngine({ notice, closePopupOnPageClick: () => undefined }))
  const profile = engineMethods['ensureProfile']!.call(engine, 'p') as { session: unknown; extensions: EventEmitter }
  return { engine, profile, notice }
}

/** The popup of an icon, shown by the library over window 5: Electron tells of its web contents first, the library of the popup after. */
function showPopup(extensions: EventEmitter) {
  const contents = new ExtensionContents()
  emitApp('web-contents-created', contents)
  const browserWindow = Object.assign(new EventEmitter(), { webContents: contents, isDestroyed: () => false })
  const popup = Object.assign(new EventEmitter(), { browserWindow, parent: new LibraryWindow(5) as LibraryWindow | undefined, extensionId: ID })
  extensions.emit('browser-action-popup-created', popup)
  return { contents, popup }
}

async function popupOfProfile(createTab = vi.fn(async (..._args: unknown[]) => 'tab-1')) {
  const { profile, notice } = await engineWithProfile(createTab)
  return { ...showPopup(profile.extensions), createTab, notice }
}

/** The background page of a profile (of none when `held` is false), and another web contents where the user can click. */
async function backgroundPage(held = true) {
  const createTab = vi.fn(async (..._args: unknown[]) => 'tab-1')
  const { profile, notice } = await engineWithProfile(createTab)
  const contents = new ExtensionContents('backgroundPage', held ? profile.session : {}, `chrome-extension://${ID}/_generated_background_page.html`)
  emitApp('web-contents-created', contents)
  /** A click anywhere else in the application (the icon of the extension): a background page has no input of its own. */
  const elsewhere = new ExtensionContents()
  emitApp('web-contents-created', elsewhere)
  return { contents, elsewhere, createTab, notice, profile }
}

describe('window.open in the popup of an extension icon', () => {
  it('ouvre un onglet pour un lien web, in the window and the profile of the icon, and no window', async () => {
    const { contents, createTab } = await popupOfProfile()
    contents.click()
    expect(contents.open('https://example.com/login')).toEqual({ action: 'deny' })
    expect(createTab).toHaveBeenCalledExactlyOnceWith('https://example.com/login', true, 5, 'p')
  })

  it('opens one tab for one click', async () => {
    const { contents, createTab } = await popupOfProfile()
    contents.click()
    contents.open('https://example.com/a')
    contents.open('https://example.com/b')
    expect(createTab).toHaveBeenCalledOnce()
    expect(warn).toHaveBeenCalledWith('[extensions] refused a window.open that no click explains, from the popup of an extension')
  })

  it('opens a page of its own extension, as `window.open(chrome.runtime.getURL(…))` asks', async () => {
    const { contents, createTab } = await popupOfProfile()
    contents.click()
    contents.open(`chrome-extension://${ID}/options.html`)
    expect(createTab).toHaveBeenCalledExactlyOnceWith(`chrome-extension://${ID}/options.html`, true, 5, 'p')
  })

  it('refuse sans geste', async () => {
    const { contents, createTab } = await popupOfProfile()
    expect(contents.open('https://example.com/')).toEqual({ action: 'deny' })
    expect(createTab).not.toHaveBeenCalled()
  })

  it('refuse un schéma non web, and names the scheme alone', async () => {
    const { contents, createTab } = await popupOfProfile()
    contents.click()
    expect(contents.open('file:///Users/someone/secret')).toEqual({ action: 'deny' })
    expect(createTab).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith('[extensions] refused a window.open to file:, from the popup of an extension')
  })

  it('tells the user when the tab cannot be opened', async () => {
    const { contents, notice } = await popupOfProfile(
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

describe('the gesture behind a window.open of an extension', () => {
  afterEach(() => void vi.useRealTimers())

  const routes = {
    'the popup': async () => {
      const made = await popupOfProfile()
      return { ...made, click: () => made.contents.click() }
    },
    'the background page': async () => {
      const made = await backgroundPage()
      return { ...made, click: () => made.elsewhere.click() }
    }
  }

  describe.each(Object.entries(routes))('in %s', (_name, route) => {
    it.each([
      [5000, 1],
      [5001, 0]
    ])('a click %i ms old opens %i tab', async (age, tabs) => {
      const { contents, click, createTab } = await route()
      vi.useFakeTimers({ now: 1_000_000 })
      click()
      vi.advanceTimersByTime(age)
      contents.open('https://example.com/')
      expect(createTab).toHaveBeenCalledTimes(tabs)
    })

    it('opens no page of the extension while a web frame is in the window, and keeps the click', async () => {
      const { contents, click, createTab } = await route()
      contents.frames.push({ origin: 'https://evil.example' })
      click()
      contents.open(`chrome-extension://${ID}/options.html?x=1`)
      expect(createTab).not.toHaveBeenCalled()
      contents.open('https://example.com/')
      expect(createTab).toHaveBeenCalledOnce()
    })

    it('opens no page of the extension when the frames cannot be read, and says so', async () => {
      const { contents, click, createTab } = await route()
      Object.defineProperty(contents, 'mainFrame', {
        get: () => {
          throw new Error('frame was disposed')
        }
      })
      click()
      contents.open(`chrome-extension://${ID}/options.html`)
      expect(createTab).not.toHaveBeenCalled()
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot read the frames of'), 'frame was disposed')
    })
  })

  it.each(['popup', 'background page'])('is spent for both once the %s has used it', async (first) => {
    const { contents: background, createTab, profile } = await backgroundPage()
    const { contents: popup } = showPopup(profile.extensions)
    popup.click()
    const [one, other] = first === 'popup' ? [popup, background] : [background, popup]
    one.open('https://example.com/a')
    other.open('https://example.com/b')
    expect(createTab).toHaveBeenCalledOnce()
    expect(createTab.mock.calls[0]![0]).toBe('https://example.com/a')
  })

  describe('between the popup and the background page', () => {
    /** Both windows of one profile, on a clock the test moves: two clicks are never of the same millisecond. */
    async function both() {
      const made = await backgroundPage()
      const { contents: popup } = showPopup(made.profile.extensions)
      vi.useFakeTimers({ now: 1_000_000 })
      const later = () => vi.advanceTimersByTime(10)
      const opened = () => made.createTab.mock.calls.map((call) => call[0])
      return { popup, background: made.contents, elsewhere: made.elsewhere, later, opened }
    }

    it('gives the popup nothing for a click the background page used, even after a click elsewhere', async () => {
      const { popup, background, elsewhere, later, opened } = await both()
      popup.click()
      background.open('https://example.com/bg')
      later()
      elsewhere.click()
      popup.open('https://example.com/p2')
      expect(opened()).toEqual(['https://example.com/bg'])
    })

    it('gives the popup nothing for a click older than the one the background page used', async () => {
      const { popup, background, elsewhere, later, opened } = await both()
      popup.click()
      later()
      elsewhere.click()
      background.open('https://example.com/bg')
      popup.open('https://example.com/p2')
      expect(opened()).toEqual(['https://example.com/bg'])
    })

    it('opens no second tab of the popup for a click made elsewhere', async () => {
      const { popup, elsewhere, later, opened } = await both()
      popup.click()
      popup.open('https://example.com/p1')
      later()
      elsewhere.click()
      popup.open('https://example.com/p2')
      expect(opened()).toEqual(['https://example.com/p1'])
    })

    it('spends, with the click of the popup, the one made elsewhere since', async () => {
      const { popup, background, elsewhere, later, opened } = await both()
      popup.click()
      later()
      elsewhere.click()
      popup.open('https://example.com/p1')
      background.open('https://example.com/bg')
      expect(opened()).toEqual(['https://example.com/p1'])
    })

    it('takes a click made elsewhere alone for none of the popup', async () => {
      const { popup, elsewhere, opened } = await both()
      elsewhere.click()
      popup.open('https://example.com/p')
      expect(opened()).toEqual([])
    })

    it.each([
      ['a move of the mouse', 'mouseMove', false],
      ['a click a debugger sends', 'mouseDown', true]
    ])('takes %s in the popup for no click of it', async (_what, type, debugged) => {
      const { popup, elsewhere, opened } = await both()
      elsewhere.click()
      popup.debugger.isAttached = () => debugged
      popup.emit('input-event', {}, { type })
      popup.open('https://example.com/p')
      expect(opened()).toEqual([])
    })

    it('judges the age of the click of the popup, not of the last one made', async () => {
      const { popup, elsewhere, opened } = await both()
      popup.click()
      vi.advanceTimersByTime(5001)
      elsewhere.click()
      popup.open('https://example.com/p')
      expect(opened()).toEqual([])
    })

    it('opens again for a new click in the popup', async () => {
      const { popup, background, later, opened } = await both()
      popup.click()
      background.open('https://example.com/bg')
      later()
      popup.click()
      popup.open('https://example.com/p')
      expect(opened()).toEqual(['https://example.com/bg', 'https://example.com/p'])
    })

    it('dates the click once for both, on a clock that moves between two readings', async () => {
      const { popup, background, opened } = await both()
      let now = 2_000_000
      const clock = vi.spyOn(Date, 'now').mockImplementation(() => ++now)
      popup.click()
      background.open('https://example.com/bg')
      popup.open('https://example.com/p')
      clock.mockRestore()
      expect(opened()).toEqual(['https://example.com/bg'])
    })
  })

  it('leaves a popup that has no window alone', async () => {
    const engine = await constructEngine()
    expect(() => engineMethods['guardPopupWindows']!.call(engine, { extensionId: ID }, 'p')).not.toThrow()
  })

  it('opens in the window of the icon even once the popup has forgotten it', async () => {
    const { contents, popup, createTab } = await popupOfProfile()
    contents.click()
    popup.parent = undefined
    contents.open('https://example.com/')
    expect(createTab).toHaveBeenCalledExactlyOnceWith('https://example.com/', true, 5, 'p')
  })

  it('opens nothing for a background page no profile holds, and tells the user', async () => {
    const { contents, elsewhere, createTab, notice } = await backgroundPage(false)
    elsewhere.click()
    contents.open('https://example.com/')
    await new Promise((resolve) => setImmediate(resolve))
    expect(createTab).not.toHaveBeenCalled()
    expect(notice).toHaveBeenCalledExactlyOnceWith(t('engine.impossible-d-ouvrir-un-onglet-dans-cette-fenetre-pour'))
    expect(warn).toHaveBeenCalledWith('[extensions] cannot open the tab asked by the background page of an extension:', 'no profile holds this background page')
  })
})

describe('navigation of the popup of an extension icon', () => {
  const WEB = 'https://example.com/login?token=secret'
  // The engine made without a Chromium version says so as it starts: what is read here is what the navigation logs.
  const popupOfEngine = async (createTab?: ReturnType<typeof vi.fn>) => {
    const made = await popupOfProfile(createTab as never)
    warn.mockClear()
    return made
  }

  it.each(NAVIGATIONS)('refuses %s to the web, and logs the scheme alone', async (name) => {
    const { contents, createTab } = await popupOfEngine()
    expect(contents.navigate(name, WEB)).toBe(true)
    expect(createTab).not.toHaveBeenCalled()
    expect(warn.mock.calls).toEqual([['[extensions] kept the popup of an extension from going to https:']])
  })

  it.each(NAVIGATIONS)('opens the web address of a %s in a tab after a click', async (name) => {
    const { contents, createTab } = await popupOfEngine()
    contents.click()
    expect(contents.navigate(name, WEB)).toBe(true)
    expect(createTab).toHaveBeenCalledExactlyOnceWith(WEB, true, 5, 'p')
  })

  it('opens one tab when two events tell of one navigation', async () => {
    const { contents, createTab } = await popupOfEngine()
    contents.click()
    contents.navigate('will-frame-navigate', WEB)
    contents.navigate('will-navigate', WEB)
    expect(createTab).toHaveBeenCalledOnce()
  })

  it('tells the user when that tab cannot be opened', async () => {
    const { contents, notice } = await popupOfProfile(
      vi.fn(async () => {
        throw new Error('the space is locked')
      })
    )
    contents.click()
    contents.navigate('will-navigate', WEB)
    await new Promise((resolve) => setImmediate(resolve))
    expect(notice).toHaveBeenCalledExactlyOnceWith(t('engine.impossible-d-ouvrir-un-onglet-dans-cette-fenetre-pour'))
  })

  it.each([`chrome-extension://${ID}/options.html#a`, `blob:chrome-extension://${ID}/0b6e1c1a`])('lets the popup go to %s', async (url) => {
    const { contents, createTab } = await popupOfEngine()
    contents.click()
    for (const name of NAVIGATIONS) expect(contents.navigate(name, url)).toBe(false)
    expect(createTab).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it.each([
    'file:///Users/someone/secret',
    'data:text/html,hello',
    'about:blank',
    'chrome-extension://ponmlkjihgfedcbaponmlkjihgfedcba/page.html',
    `ftp://${ID}/`,
    'blob:https://example.com/0b6e1c1a',
    'not an address'
  ])('refuses %s and opens no tab, even after a click', async (url) => {
    const { contents, createTab } = await popupOfEngine()
    contents.click()
    expect(contents.navigate('will-navigate', url)).toBe(true)
    expect(createTab).not.toHaveBeenCalled()
  })

  // Sign-in, captcha and payment frames of a popup go from web page to web page.
  it.each(['will-redirect', 'will-frame-navigate'] as const)('leaves the %s of a frame alone', async (name) => {
    const { contents, createTab } = await popupOfEngine()
    contents.click()
    expect(contents.navigate(name, WEB, false)).toBe(false)
    expect(createTab).not.toHaveBeenCalled()
  })

  it.each(['mailto:someone@example.com', 'tel:+33100000000', 'zoommtg://join'])('leaves %s, which replaces no document, as it was', async (url) => {
    const { contents } = await popupOfEngine()
    expect(contents.navigate('will-navigate', url)).toBe(false)
  })
})

describe('the hidden relay page of an extension', () => {
  async function relayPage() {
    views.made.length = 0
    views.make = () => new ExtensionContents('window', {}, `chrome-extension://${ID}/manifest.json`)
    const createTab = vi.fn(async (..._args: unknown[]) => 'tab-1')
    const { engine } = await engineWithProfile(createTab)
    engine.relayNativeEvent(ID, 'p', 'storage.onChanged')
    const contents = (views.made[0] as { webContents: ExtensionContents }).webContents
    warn.mockClear()
    return { contents, createTab }
  }

  it.each(NAVIGATIONS)('refuses %s to the web, opens no tab and logs the scheme alone', async (name) => {
    const { contents, createTab } = await relayPage()
    expect(contents.navigate(name, 'https://example.com/?token=secret')).toBe(true)
    expect(createTab).not.toHaveBeenCalled()
    expect(warn.mock.calls).toEqual([['[extensions] kept the relay page of an extension from going to https:']])
  })

  it('goes to the pages of its extension', async () => {
    const { contents } = await relayPage()
    for (const name of NAVIGATIONS) expect(contents.navigate(name, `chrome-extension://${ID}/manifest.json`)).toBe(false)
  })

  it('hands no link to another application', async () => {
    const { contents } = await relayPage()
    expect(contents.navigate('will-navigate', 'mailto:someone@example.com')).toBe(true)
  })

  it('opens no window', async () => {
    const { contents, createTab } = await relayPage()
    expect(contents.open('https://example.com/?token=secret')).toEqual({ action: 'deny' })
    expect(createTab).not.toHaveBeenCalled()
    expect(warn.mock.calls).toEqual([['[extensions] refused a window.open to https:, from the relay page of an extension']])
  })
})

describe('the background page of an extension, as the engine knows it', () => {
  it('is kept for the events of Lucium’s own APIs', async () => {
    const createTab = vi.fn(async () => 'tab-1')
    const { engine } = await engineWithProfile(createTab)
    const contents = new ExtensionContents('backgroundPage')
    emitApp('web-contents-created', contents)
    expect((engine as unknown as { backgroundPages: Set<unknown> }).backgroundPages.has(contents)).toBe(true)
  })
})
