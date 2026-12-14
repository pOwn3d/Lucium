// « Ouvrir avec… » by system: offered on the three, with the application of that system only. A path of another system left in the state is not used.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
import type { PlatformId } from '@shared/platform'
import { createInitialState } from '@shared/sidebar'
import { played, resetPlayedPlatform } from '../platform/platform.test-support'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import type { Browser as BrowserType } from './browser'
import type { StateStore } from '../store'
import type { OpenWithOutcome } from './open-with'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))
vi.mock('node:fs', async (original) => ({ ...(await original<typeof import('node:fs')>()), existsSync: () => true }))
const ui = vi.hoisted(() => ({
  openWith: vi.fn(async (): Promise<OpenWithOutcome> => ({ ok: true })),
  openFile: vi.fn(async () => ''),
  chooseApplication: vi.fn(async (): Promise<string | null> => null),
  applicationRefusal: vi.fn((): string | null => null)
}))
vi.mock('./download-ui', () => ({ downloadUi: () => ui }))

const { Browser } = await import('./browser')
const { downloadMenuItems } = await import('./context-menu-download')
const shell = methodsOf(Browser.prototype)

afterEach(() => {
  resetPlayedPlatform()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

const APPS: Record<PlatformId, string> = { darwin: '/Applications/Preview.app', win32: 'C:\\Tools\\Reader.exe', linux: '/usr/share/applications/reader.desktop' }
const NAMES: Record<PlatformId, string> = { darwin: 'Preview', win32: 'Reader', linux: 'reader' }

function setup(platform: PlatformId, saved: string = APPS[platform], filename = 'a.pdf') {
  played.id = platform
  const download = { id: 'd', filename, path: `/tmp/${filename}`, url: `https://x.example/${filename}`, state: 'completed' }
  const state = { ...createInitialState({ now: 1, newId: () => 'x' }), settings: { ...defaultSettings(), openWithMemory: true, openWithApps: { pdf: saved } } }
  const store = { get: () => state }
  const { self } = fakeBrowser({ store, win: {}, leader: { downloads: [download] }, isPrivate: () => false })
  const toast = vi.fn()
  const dispatch = vi.fn()
  Object.assign(self as object, { showToast: toast, dispatch })
  const menu = () => downloadMenuItems({ kind: 'download', id: 'd' }, { snapshot: () => ({ downloads: [download] }), isPrivate: () => false } as unknown as BrowserType, store as unknown as StateStore)
  return { self, toast, dispatch, menu, download }
}

describe.each(['darwin', 'win32', 'linux'] as const)('« Ouvrir avec… » on %s', (platform) => {
  it('is in the menu of a download and uses the remembered application', async () => {
    const { self, menu, download } = setup(platform)
    expect(menu().find((item) => item.label === t('ctx.ouvrir-avec'))?.enabled).toBe(true)
    expect(menu().map((item) => item.label ?? '').join()).toContain(NAMES[platform])
    await shell['openDownload']!.call(self, 'd')
    await shell['openTemporary']!.call(self, download)
    expect(ui.openWith.mock.calls).toEqual([[APPS[platform], '/tmp/a.pdf', undefined], [APPS[platform], '/tmp/a.pdf', undefined]])
    expect(ui.openFile).not.toHaveBeenCalled()
  })

  it('does not use an application of another system: the system opens the file', async () => {
    const { self } = setup(platform, platform === 'darwin' ? APPS.win32 : APPS.darwin)
    await shell['openDownload']!.call(self, 'd')
    expect(ui.openWith).not.toHaveBeenCalled()
    expect(ui.openFile).toHaveBeenCalledTimes(1)
  })

  it('remembers the application chosen for the type', async () => {
    const { self, dispatch } = setup(platform)
    const next = APPS[platform].replace(/(\.\w+)$/, '2$1')
    ui.chooseApplication.mockResolvedValueOnce(next)
    await shell['openDownloadWith']!.call(self, 'd')
    expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { openWithApps: { pdf: next } } })
  })
})

describe.each(['win32', 'linux'] as const)('« Ouvrir avec… » off macOS (%s)', (platform) => {
  it('greys the entry and asks for no application for a file that installs or runs there', async () => {
    const { self, menu, toast } = setup(platform, APPS[platform], 'a.chm')
    expect(menu().find((item) => item.label === t('ctx.ouvrir-avec'))?.enabled).toBe(false)
    await shell['openDownloadWith']!.call(self, 'd')
    expect(ui.chooseApplication).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith(t('browser.ce-type-de-fichier-ne-s-ouvre-pas-avec-une'))
  })

  it('does not remember from the Settings an application that could not be started', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { self, dispatch, toast } = setup(platform)
    ui.chooseApplication.mockResolvedValueOnce(APPS[platform])
    ui.applicationRefusal.mockReturnValueOnce('refused')
    await shell['chooseOpenWithApplication']!.call(self, 'pdf')
    expect(dispatch).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith(t('browser.cette-application-ne-peut-pas-etre-memorisee'))
    expect(warn).toHaveBeenCalled()
  })
})

describe.each(['darwin', 'win32', 'linux'] as const)('the trash entry of a download on %s', (platform) => {
  // English: in French the two labels are the same words, so the wiring of the menu would not show.
  afterEach(() => setLanguage('fr'))

  it('is named after the system', () => {
    setLanguage('en')
    expect(setup(platform).menu().map((item) => item.label)).toContain(platform === 'win32' ? 'Move to Recycle Bin' : 'Move to Trash')
  })
})

describe('a missing gio', () => {
  it.each(['openDownload', 'openDownloadWith'])('is said by %s', async (method) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { self, toast, dispatch } = setup('linux')
    ui.openWith.mockResolvedValueOnce({ ok: false, reason: '/usr/bin/gio is missing', code: 'no-gio' })
    ui.chooseApplication.mockResolvedValueOnce(APPS.linux)
    await shell[method]!.call(self, 'd')
    expect(toast).toHaveBeenCalledWith(t('browser.gio-absent'))
    expect(dispatch).not.toHaveBeenCalled()
  })
})
