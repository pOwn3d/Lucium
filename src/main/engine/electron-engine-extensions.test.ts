// The folder of an extension loaded by hand, on the real engine over a stand-in of Electron: what the engine is handed and what is remembered of it.

import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { constructEngine } from './engine-constructed.test-support'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined, handleCRXProtocol: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

describe('a folder of an extension loaded by hand', () => {
  it('is written the way of the system before it is loaded and remembered: the library resolves the files of the extension against it', async () => {
    const engine = (await constructEngine()) as unknown as Record<string, any>
    const loaded: string[] = []
    engine['ensureProfile'] = () => ({ session: {} })
    engine['loadInto'] = async (_profileId: string, _session: unknown, path: string) => void loaded.push(path)
    // On Windows the bash of Git hands over `D:/…`; the same comparison of texts fails elsewhere on a doubled separator.
    await engine['loadExtension']('default', '/work//ext/')
    expect(loaded).toEqual([resolve('/work/ext')])
    expect([...engine['extensionPaths']]).toEqual([resolve('/work/ext')])
  })
})
