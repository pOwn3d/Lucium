// The shell asks for a Space of its own from the setting and the system, at each page it makes (browser-pages.ts, run on the real methods).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { defaultSettings } from '@shared/model'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)
const real = process.platform
afterEach(() => void Object.defineProperty(process, 'platform', { value: real }))

const asked = (platform: NodeJS.Platform, fullscreenOwnSpace: boolean, isPrivate = false): unknown => {
  Object.defineProperty(process, 'platform', { value: platform })
  const fake = fakeBrowser({ isPrivate: () => isPrivate, store: { get: () => ({ settings: { ...defaultSettings(), fullscreenOwnSpace } }) } })
  return shell['preparesOwnSpace']!.call(fake.self)
}

describe('the Space of its own the shell asks for', () => {
  it('follows the setting, on macOS only, and never in a private window', () => {
    expect(asked('darwin', true)).toBe(true)
    expect(asked('darwin', false)).toBe(false)
    expect(asked('win32', true)).toBe(false)
    expect(asked('darwin', true, true)).toBe(false)
  })

  it('is handed to the engine with each page', () => {
    const createPage = vi.fn((..._args: unknown[]) => {
      // The page is not made: what was asked of the engine is all this test reads.
      throw new Error('asked')
    })
    const settings = defaultSettings()
    const state = { settings: { ...settings, siteAutoplay: {} }, spaces: [], tabs: [], containers: [] }
    const fake = fakeBrowser({ preparesOwnSpace: () => true, pages: new Map(), options: { windowId: 'main' }, store: { get: () => state }, engine: { createPage }, containerKeyOf: () => '', pageEvents: () => ({}), creating: new Set(), opening: null, isPrivate: () => false })
    expect(() => shell['ensurePage']!.call(fake.self, { id: 't', spaceId: 's', url: 'https://a.example/' })).toThrow('asked')
    expect(createPage.mock.calls[0]![0]).toMatchObject({ ownSpace: true })
  })
})
