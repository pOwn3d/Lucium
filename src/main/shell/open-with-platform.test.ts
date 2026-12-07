// « Ouvrir avec… » off macOS: not in the menu of a download, and no application of the state (a restored backup of a Mac) is used or chosen.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { played, resetPlayedPlatform } from '../platform/platform.test-support'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import type { Browser as BrowserType } from './browser'
import type { StateStore } from '../store'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))
vi.mock('node:fs', async (original) => ({ ...(await original<typeof import('node:fs')>()), existsSync: () => true }))
const ui = vi.hoisted(() => ({ openWith: vi.fn(async () => ({ ok: true })), openFile: vi.fn(async () => ''), chooseApplication: vi.fn(async () => null) }))
vi.mock('./download-ui', () => ({ downloadUi: () => ui }))

const { Browser } = await import('./browser')
const { downloadMenuItems } = await import('./context-menu-download')
const shell = methodsOf(Browser.prototype)

afterEach(() => {
  resetPlayedPlatform()
  vi.clearAllMocks()
})

const download = { id: 'd', filename: 'a.pdf', path: '/tmp/a.pdf', url: 'https://x.example/a.pdf', state: 'completed', mimeType: 'application/pdf' }
const state = { ...createInitialState({ now: 1, newId: () => 'x' }), settings: { ...defaultSettings(), openWithMemory: true, openWithApps: { pdf: '/Applications/Preview.app' } } }
const store = { get: () => state }
const host = () => fakeBrowser({ store, win: {}, leader: { downloads: [download] }, isPrivate: () => false }).self

const labels = (): string[] =>
  downloadMenuItems({ kind: 'download', id: 'd' }, { snapshot: () => ({ downloads: [download] }), isPrivate: () => false } as unknown as BrowserType, store as unknown as StateStore).map((item) => item.label ?? '')

describe('« Ouvrir avec… » by system', () => {
  it('is offered and used on macOS', async () => {
    expect(labels()).toContain(t('ctx.ouvrir-avec'))
    await shell['openDownload']!.call(host(), 'd')
    await shell['openTemporary']!.call(host(), download)
    expect(ui.openWith).toHaveBeenCalledTimes(2)
    await shell['openDownloadWith']!.call(host(), 'd')
    await shell['chooseOpenWithApplication']!.call(host(), 'pdf')
    expect(ui.chooseApplication).toHaveBeenCalledTimes(2)
  })

  it.each(['win32', 'linux'] as const)('is neither offered nor used on %s: the system opens the file', async (platform) => {
    played.id = platform
    expect(labels()).not.toContain(t('ctx.ouvrir-avec'))
    expect(labels().join()).not.toContain('Preview')
    await shell['openDownload']!.call(host(), 'd')
    await shell['openTemporary']!.call(host(), download)
    await shell['openDownloadWith']!.call(host(), 'd')
    await shell['chooseOpenWithApplication']!.call(host(), 'pdf')
    expect(ui.openWith).not.toHaveBeenCalled()
    expect(ui.chooseApplication).not.toHaveBeenCalled()
    expect(ui.openFile).toHaveBeenCalledTimes(2)
  })
})
