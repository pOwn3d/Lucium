// The share sheet exists on macOS alone (`ShareMenu`, `role: 'shareMenu'`): elsewhere no code may build one.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { played, resetPlayedPlatform } from '../platform/platform.test-support'

const electron = vi.hoisted(() => {
  const popup = vi.fn()
  return {
    popup,
    build: vi.fn((_entries: unknown) => ({ popup })),
    ShareMenu: vi.fn(function ShareMenu() {
      return { popup }
    })
  }
})
vi.mock('electron', () => ({ Menu: { buildFromTemplate: electron.build }, screen: {}, ShareMenu: electron.ShareMenu, BrowserWindow: { fromWebContents: () => null }, app: {}, shell: {}, webContents: {}, clipboard: {}, dialog: {} }))
vi.mock('../platform', async (original) => (await import('../platform/platform.test-support')).playedPlatform(await original()))

import { shareApp, sharePage } from './page-commands'
import { popupShareMenu } from './share-menu'

const WIN = { getContentBounds: () => ({ width: 800 }) } as never
const STORE = { get: () => ({ activeSpaceId: 's', activeTabBySpace: { s: 'a' }, tabs: [{ id: 'a', spaceId: 's', title: 'Exemple', url: 'https://exemple.fr/' }], settings: { qrCode: false } }) } as never
const BROWSER = { copyUrl: async () => undefined, openOverlay: () => undefined }

afterEach(() => {
  resetPlayedPlatform()
  electron.ShareMenu.mockClear()
  electron.build.mockClear()
})

describe('the share menu of the system', () => {
  it('opens on macOS, for the page, for Lucium and for a file', () => {
    // The page: a menu of Lucium whose last entry is the share menu of the system.
    sharePage(BROWSER, STORE, WIN)
    expect(electron.build.mock.calls[0]![0]).toContainEqual(expect.objectContaining({ role: 'shareMenu', sharingItem: { urls: ['https://exemple.fr/'] } }))
    shareApp(WIN)
    popupShareMenu({ filePaths: ['/tmp/a.png'] }, { window: WIN })
    expect(electron.ShareMenu).toHaveBeenCalledTimes(2)
  })

  it.each(['win32', 'linux'] as const)('is never built on %s, and a caller that has something to say is told', (id) => {
    played.id = id
    sharePage(BROWSER, STORE, WIN)
    expect(electron.build).not.toHaveBeenCalled()
    shareApp(WIN)
    expect(() => popupShareMenu({ filePaths: ['/tmp/a.png'] }, { window: WIN })).toThrow(/partage/i)
    expect(electron.ShareMenu).not.toHaveBeenCalled()
  })
})

