import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', async () => {
  const stub = (await import('./electron-page.test-support')).electronStub() as Record<string, unknown>
  return { ...stub, app: { ...(stub['app'] as object), setBadgeCount: vi.fn() }, nativeImage: { createFromBitmap: vi.fn(() => 'dot') } }
})
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
const { ElectronEnginePreloads } = await import('./electron-engine-preloads')
const { Browser } = await import('../shell/browser')
const { app } = await import('electron')
const { makePage } = await import('./electron-page.test-support')
const { fakeBrowser, methodsOf } = await import('../shell/browser-fake.test-support')

type Method = (this: unknown, ...args: unknown[]) => void
const engine = ElectronEnginePreloads.prototype as unknown as { notificationClick: Method }
const shell = Browser.prototype as unknown as { showNotificationTab: Method }

const realPlatform = process.platform
afterEach(() => {
  Object.defineProperty(process, 'platform', { value: realPlatform })
  vi.restoreAllMocks()
})

describe('a click on a notification, in the main process', () => {
  const event = (mainFrame: boolean) => {
    const frame = {}
    return { sender: { mainFrame: frame }, senderFrame: mainFrame ? frame : {} }
  }

  it('reaches the page of the sender, from its main frame only', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const notificationClicked = vi.fn()
    const self = { pageOfContents: () => ({ notificationClicked }) }
    engine.notificationClick.call(self, event(false))
    expect(notificationClicked).not.toHaveBeenCalled()
    engine.notificationClick.call(self, event(true))
    expect(notificationClicked).toHaveBeenCalledTimes(1)
  })

  const windowOf = (tab: { private?: boolean }, locked = false) => ({
    store: { get: () => ({ tabs: [{ id: 'a', spaceId: 's', ...tab }] }) },
    isPrivate: () => false,
    isTabLocked: () => locked,
    win: { isDestroyed: () => false, isMinimized: () => true, restore: vi.fn(), show: vi.fn(), focus: vi.fn() },
    dispatch: vi.fn()
  })

  it('brings the window to the front and selects the tab', () => {
    const self = windowOf({})
    shell.showNotificationTab.call(self, 'a')
    expect(self.win.restore).toHaveBeenCalled()
    expect(self.win.focus).toHaveBeenCalled()
    expect(self.dispatch).toHaveBeenCalledWith({ type: 'tab/select', id: 'a' })
  })

  it('does nothing for a private tab or a locked one', () => {
    for (const self of [windowOf({ private: true }), windowOf({}, true)]) {
      shell.showNotificationTab.call(self, 'a')
      expect(self.win.show).not.toHaveBeenCalled()
      expect(self.dispatch).not.toHaveBeenCalled()
    }
  })

  it('goes from the page to the window that made it', async () => {
    const notificationClicked = vi.fn()
    const { page } = await makePage({ events: { notificationClicked } })
    page.notificationClicked()
    expect(notificationClicked).toHaveBeenCalledTimes(1)
    expect(readFileSync(join(__dirname, '../shell/browser-pages.ts'), 'utf8')).toContain('notificationClicked: () => this.showNotificationTab(tab.id),')
  })

  it('is heard on its channel', () => {
    expect(readFileSync(join(__dirname, 'electron-engine-base.ts'), 'utf8')).toContain('ipcMain.on(NOTIFICATION_CLICK, (event: IpcMainEvent) => this.notificationClick(event))')
  })
})

describe('the Dock badge, wired to the windows', () => {
  const start = (shell as unknown as { startDockBadge(this: unknown): () => void }).startDockBadge
  const publish = (shell as unknown as { publish(this: unknown): void }).publish

  it('follows what the windows publish', () => {
    const refresh = vi.fn()
    publish.call({ leader: { backgroundEvents: 0, dockBadge: { refresh } }, group: new Set() })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  // The system is played, so that every machine of the CI checks the three of them.
  const systemOf = (platform: 'darwin' | 'linux' | 'win32') => {
    Object.defineProperty(process, 'platform', { value: platform })
    vi.mocked(app.setBadgeCount).mockClear().mockReturnValue(true)
    const win = { isDestroyed: () => false, setOverlayIcon: vi.fn() }
    /** The mark in force: the number on macOS and Linux, whether the dot is there on Windows. */
    const expectMark = (unread: number): void => {
      if (platform !== 'win32') {
        expect(app.setBadgeCount).toHaveBeenLastCalledWith(unread)
        expect(win.setOverlayIcon).not.toHaveBeenCalled()
        return
      }
      expect(win.setOverlayIcon).toHaveBeenLastCalledWith(...(unread > 0 ? ['dot', expect.any(String)] : [null, '']))
      expect(app.setBadgeCount).not.toHaveBeenCalled()
    }
    return { win, expectMark }
  }

  it.each(['darwin', 'linux', 'win32'] as const)('counts every window of the group, marks the icon and clears it when switched off (%s)', (platform) => {
    const { win, expectMark } = systemOf(platform)
    const windowOf = (id: string) => ({
      store: { get: () => ({ tabs: [{ id, spaceId: 's' }] }) },
      runtime: { tabs: { [id]: { unread: 1 } } },
      isPrivate: () => false,
      isTabLocked: () => false
    })
    const self = { group: new Set([windowOf('a'), windowOf('b')]), dockBadge: null as unknown, win }
    const stop = start.call(self)
    expectMark(2)
    stop()
    expectMark(0)
    expect(self.dockBadge).toBeNull()
  })

  it.each(['darwin', 'linux', 'win32'] as const)('counts again once a window has closed: its unread page leaves the mark (%s)', (platform) => {
    const { win, expectMark } = systemOf(platform)
    const windowOf = (id: string, unread: number) => ({
      store: { get: () => ({ tabs: [{ id, spaceId: 's' }] }) },
      runtime: { tabs: { [id]: { unread } } },
      isPrivate: () => false,
      isTabLocked: () => false
    })
    const group = new Set<unknown>()
    const main = { ...windowOf('a', 0), group, dockBadge: null as unknown, win }
    const second = fakeBrowser({
      ...windowOf('b', 1),
      group,
      leader: main,
      // What `stop` walks through: a second window with nothing open.
      passwordView: null,
      splitDrag: null,
      peek: null,
      sidePanel: null,
      webPanel: null,
      scopeGuards: new Map(),
      pages: new Map(),
      permissionAnswers: new Map(),
      authAnswers: new Map(),
      certificateAnswers: new Map(),
      reviewAnswers: new Map(),
      dialogAnswers: new Map(),
      leaveAnswers: new Map(),
      passphraseAnswers: new Map(),
      dialogQueue: []
    }).self
    group.add(main).add(second)
    const stop = start.call(main)
    expectMark(1)
    methodsOf(Browser.prototype)['stop']!.call(second)
    expectMark(0)
    stop()
  })
})
