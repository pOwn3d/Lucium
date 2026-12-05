import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', async () => {
  const stub = (await import('./electron-page.test-support')).electronStub() as Record<string, unknown>
  return { ...stub, app: { ...(stub['app'] as object), setBadgeCount: vi.fn() } }
})
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
const { ElectronEnginePreloads } = await import('./electron-engine-preloads')
const { Browser } = await import('../shell/browser')
const { app } = await import('electron')
const { makePage } = await import('./electron-page.test-support')

type Method = (this: unknown, ...args: unknown[]) => void
const engine = ElectronEnginePreloads.prototype as unknown as { notificationClick: Method }
const shell = Browser.prototype as unknown as { showNotificationTab: Method }

afterEach(() => vi.restoreAllMocks())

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

  it('counts every window of the group, writes it on the Dock and clears it when switched off', () => {
    const windowOf = (id: string) => ({
      store: { get: () => ({ tabs: [{ id, spaceId: 's' }] }) },
      runtime: { tabs: { [id]: { unread: 1 } } },
      isPrivate: () => false,
      isTabLocked: () => false
    })
    const self = { group: new Set([windowOf('a'), windowOf('b')]), dockBadge: null as unknown }
    vi.mocked(app.setBadgeCount).mockReturnValue(true)
    const stop = start.call(self)
    expect(app.setBadgeCount).toHaveBeenLastCalledWith(2)
    stop()
    expect(app.setBadgeCount).toHaveBeenLastCalledWith(0)
    expect(self.dockBadge).toBeNull()
  })
})
