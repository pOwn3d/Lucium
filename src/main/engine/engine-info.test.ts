// What the real engine, over a stand-in of Electron, says of itself to the interface.

import { describe, expect, it, vi } from 'vitest'
import { constructEngine } from './engine-constructed.test-support'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined, handleCRXProtocol: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

describe('what the engine says of itself', () => {
  it('names the architecture it runs on: the row « Carte graphique » is hidden on Apple silicon from it alone', async () => {
    const engine = await constructEngine()
    const real = Object.getOwnPropertyDescriptor(process, 'arch')!
    try {
      // Two values, so that neither the one of this machine nor a constant passes.
      for (const arch of ['arm64', 'x64']) {
        Object.defineProperty(process, 'arch', { ...real, value: arch })
        expect(engine.info().arch).toBe(arch)
      }
    } finally {
      Object.defineProperty(process, 'arch', real)
    }
  })
})
