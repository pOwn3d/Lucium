// A copy of the Microsoft Store (card 2054) is updated by the Store alone: it reads no update address, installs nothing and offers no other copy.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aboutCheckNote, aboutEngine } from '@shared/about'
import { setLanguage } from '@shared/i18n'
import { defaultSettings, type Settings } from '@shared/model'
import { securityCheck } from '@shared/security-check'

const electron = vi.hoisted(() => ({ fetch: vi.fn(), showMessageBox: vi.fn(), openExternal: vi.fn() }))
vi.mock('electron', () => ({
  app: { getVersion: () => '1.1.26', getPath: () => '/nonexistent', isPackaged: true, on: vi.fn(), off: vi.fn() },
  net: { fetch: electron.fetch },
  dialog: { showMessageBox: electron.showMessageBox },
  shell: { openExternal: electron.openExternal },
  contentTracing: {},
  autoUpdater: {},
  BrowserWindow: { getFocusedWindow: () => null }
}))

const { checkForUpdates } = await import('./menu-actions')
const { updateSources, backgroundFeed, currentUpdateSources, testChannelAvailable, updatesByStoreOfSnapshot } = await import('./update-source')
const { createPlatform } = await import('../platform')

const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
const FEED = 'https://lucium.app/updates/win32-x64/feed.json'
const facts = { builtIn: FEED, builtInTest: FEED, channel: 'stable' as const, builtApp: true, platform: 'win32' as NodeJS.Platform, packaging: null, env: 'https://dev.example/feed.json', setting: 'https://set.example/feed.json' }
const settings: Settings = { ...defaultSettings(), windowsAutoUpdate: true, updateFeedUrl: 'https://set.example/feed.json' }
const store = (on: boolean): void => void Object.defineProperty(process, 'windowsStore', { value: on ? true : undefined, configurable: true })

beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'win32' })
  vi.stubEnv('MAIN_VITE_UPDATE_FEED', FEED)
  vi.stubEnv('MAIN_VITE_UPDATE_FEED_TEST', FEED)
  electron.fetch.mockReset().mockRejectedValue(new Error('no network in this test'))
  electron.showMessageBox.mockReset().mockResolvedValue({ response: 0 })
  electron.openExternal.mockReset()
  setLanguage('fr')
  store(true)
})

afterEach(() => {
  delete (process as { windowsStore?: boolean }).windowsStore
  Object.defineProperty(process, 'platform', realPlatform)
  vi.unstubAllEnvs()
})

describe('the updates of a copy of the Microsoft Store', () => {
  it('has no address to read or to install from, whatever the build, the environment and the profile name', () => {
    expect(updateSources({ ...facts, store: true })).toEqual({ check: '', install: null })
    expect(backgroundFeed({ ...facts, store: true, builtApp: false }, settings)).toBeNull()
    expect(currentUpdateSources(settings)).toEqual({ check: '', install: null })
    expect(testChannelAvailable()).toBe(false)
    expect(updatesByStoreOfSnapshot()).toEqual({ updatesByStore: true })
    store(false)
    expect(currentUpdateSources(settings).check).toBe(FEED)
    expect(testChannelAvailable()).toBe(true)
    expect(updatesByStoreOfSnapshot()).toEqual({})
  })

  it('answers the menu by naming the Store: nothing is asked of the network and no download page is offered', async () => {
    await checkForUpdates({ win: {}, browser: { showToast: vi.fn() } } as unknown as Parameters<typeof checkForUpdates>[0], settings)
    expect(electron.fetch).not.toHaveBeenCalled()
    expect(electron.showMessageBox).toHaveBeenCalledOnce()
    const box = electron.showMessageBox.mock.calls[0]![1] as { message: string; buttons?: string[] }
    expect(box.message).toBe('Les mises à jour viennent du Microsoft Store')
    expect(box.buttons).toBeUndefined()
    expect(electron.openExternal).not.toHaveBeenCalled()
  })

  it('says it in the About window and on the page of security, instead of naming a switch', () => {
    expect(aboutCheckNote(aboutEngine({}, 'win32', null, 'x64', true))).toContain('Microsoft Store')
    expect(aboutCheckNote(aboutEngine({}, 'win32', null, 'x64', false))).not.toContain('Microsoft Store')
    const row = securityCheck({ settings: { ...settings, windowsAutoUpdate: false }, sitePermissions: {}, extensions: [], platform: 'win32', updatesByStore: true }).find((line) => line.id === 'upd-auto')!
    expect(row.text).toContain('Microsoft Store')
    expect(row.status).toBe('good')
  })

  it('keeps the identity the package gives the windows', () => {
    const declare = vi.fn()
    expect(createPlatform('win32').declareAppUserModelId({ setAppUserModelId: declare })).toBe(false)
    expect(declare).not.toHaveBeenCalled()
    store(false)
    expect(createPlatform('win32').declareAppUserModelId({ setAppUserModelId: declare })).toBe(true)
  })
})

// The three places that hand the answer on: none can be played without a window, so their text is held.
describe('the windows are told that the copy is of the Store', () => {
  const read = (file: string): string => readFileSync(join(__dirname, '..', '..', file), 'utf8')
  it('in their snapshot, in the About window and on the page of security', () => {
    expect(read('main/shell/browser.ts')).toContain('...updatesByStoreOfSnapshot(),')
    expect(read('main/shell/about.ts')).toContain('process.arch, isStorePackage(), process.platform')
    expect(read('renderer/SecurityCheck.tsx')).toContain('updatesByStore: snapshot.updatesByStore')
  })
})
