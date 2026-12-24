// The minimum font size is a web preference fixed when a page is made: the engine must hand every page it creates the size the shell gave it.
// The real engine is constructed over a stand-in of Electron (engine-constructed.test-support.ts) and its pages are read from what Electron is told.
import { describe, expect, it, vi } from 'vitest'
import { engineForPages, madeViews } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined, handleCRXProtocol: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>
const pageEvents = () => ({ update: vi.fn(), focused: vi.fn(), domReady: vi.fn(), searchSelection: vi.fn(), found: vi.fn(), openWindow: vi.fn() })
const fontOfNewPage = (): unknown => (madeViews.at(-1)!.options.webPreferences as { minimumFontSize?: number }).minimumFontSize

describe('the minimum font size in the engine', () => {
  it('is given to the web preferences of every page the engine creates, as the setting keeps it', async () => {
    const { engine } = await engineForPages()
    const create = () => methods['createPage']!.call(engine, { id: 'tab', profileId: 'private' }, pageEvents())
    methods['setMinimumFontSize']!.call(engine, 18)
    create()
    expect(fontOfNewPage()).toBe(18)
    // A size the setting would refuse never reaches Chromium.
    methods['setMinimumFontSize']!.call(engine, -5)
    create()
    expect(fontOfNewPage()).toBe(0)
  })

  it('is read by the windows a page opens that become tabs, at the moment each is made', () => {
    type Fonts = { popups: { tabPreferences(): { minimumFontSize?: number } }; setMinimumFontSize(size: number): void }
    // The stand-in of Electron needs none of the arguments the type asks for.
    const engine = new (ElectronEngine as unknown as new () => Fonts)()
    engine.setMinimumFontSize(16)
    expect(engine.popups.tabPreferences().minimumFontSize).toBe(16)
  })
})
