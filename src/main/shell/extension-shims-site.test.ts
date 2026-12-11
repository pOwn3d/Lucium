// What the box and the tab are when the two APIs run in the main process: the profile, a locked space, and which button allows.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const showMessageBox = vi.fn(async (..._args: unknown[]) => ({ response: 1 }))
vi.mock('electron', () => ({
  app: { getPath: () => '/nonexistent/lucium-test', once: () => {}, on: () => {} },
  BrowserWindow: { getFocusedWindow: () => null, fromId: (id: number) => (id === 3 ? {} : null) },
  dialog: { showMessageBox }
}))
const lock = vi.hoisted(() => ({ hidden: false }))
vi.mock('./lock-state', () => ({ shownState: (state: { tabs: unknown[] }) => (lock.hidden ? { ...state, tabs: [] } : state) }))

const { ExtensionShims } = await import('./extension-shims')

const EXT = 'abcdefghijklmnopabcdefghijklmnop'

function rig() {
  const state = { settings: { extensionDataApis: false, siteJavascriptOff: [] as string[] }, tabs: [{ id: 'p1' }] }
  const dispatch = vi.fn((action: { site: string }) => (state.settings.siteJavascriptOff = [action.site]))
  const savePage = vi.fn(async () => {
    throw new Error('saved')
  })
  const window = { ownsPage: () => true, pageFor: () => ({ savePage }) }
  const engine = {
    setTabFactsProvider: () => {},
    setActionDisabledProvider: () => {},
    refreshActions: () => {},
    tabOrderChanged: () => {},
    keptShowRules: () => undefined,
    keepShowRules: () => {},
    onTabClosed: () => {},
    onDownload: () => {},
    onContextGone: () => {},
    hadUserGesture: () => true,
    listAllExtensions: () => [{ id: EXT, profileId: 'default', name: 'Saver' }],
    profileOfTab: () => 'default',
    pageIdOfTabNumber: () => 'p1',
    tabUrl: () => 'https://bank.example/',
    windowOfTab: () => 3,
    mayActOnTab: () => true,
    mayCaptureTab: () => false
  }
  const browser = { dispatch, browserOfWindow: () => window, windows: () => [window], windowId: () => 3 }
  const shims = new ExtensionShims(browser as never, engine as never, { get: () => state, subscribe: () => () => {} } as never)
  const call = (api: string, method: string, args: unknown[], profileId = 'default') => shims.handle({ extensionId: EXT, profileId, context: 'worker:1', api, method, args })
  return { call, dispatch, savePage }
}

beforeEach(() => {
  lock.hidden = false
  showMessageBox.mockClear()
  showMessageBox.mockResolvedValue({ response: 1 })
})

describe('chrome.pageCapture and chrome.contentSettings in the main process', () => {
  it('has « Annuler » as the default and the way out, and only the other button allows', async () => {
    const r = rig()
    const set = () => r.call('contentSettings', 'javascript.set', [{ primaryPattern: 'https://news.example/*', setting: 'block' }])
    await expect(set()).rejects.toThrow('did not allow')
    expect(showMessageBox.mock.calls[0]![1]).toMatchObject({ defaultId: 1, cancelId: 1 })
    expect(r.dispatch).not.toHaveBeenCalled()
    showMessageBox.mockResolvedValue({ response: 0 })
    await set()
    expect(r.dispatch).toHaveBeenCalledWith({ type: 'javascript/site', site: 'news.example', off: true })
    await expect(r.call('contentSettings', 'javascript.get', [{ primaryUrl: 'https://news.example/' }])).resolves.toEqual({ setting: 'block' })
  })

  it('knows no tab of another profile, nor one of a locked space', async () => {
    showMessageBox.mockResolvedValue({ response: 0 })
    const r = rig()
    await expect(r.call('pageCapture', 'saveAsMHTML', [{ tabId: 7 }], 'work')).rejects.toThrow('No tab with id')
    lock.hidden = true
    await expect(r.call('pageCapture', 'saveAsMHTML', [{ tabId: 7 }])).rejects.toThrow('No tab with id')
    expect(showMessageBox).not.toHaveBeenCalled()
    expect(r.savePage).not.toHaveBeenCalled()
  })
})
