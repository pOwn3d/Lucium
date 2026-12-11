// The page is told it shares a screen only once the user picked something (electron-engine-permissions.ts, `installDisplayMedia`): what the call
// mini window warns from.

import { afterEach, describe, expect, it, vi } from 'vitest'

const held = vi.hoisted(() => ({ choose: null as null | ((request: unknown, choices: unknown[], ask: unknown) => Promise<unknown>) }))

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
vi.mock('./display-media', async (original) => ({ ...(await original<object>()), createDisplayMediaHandler: (deps: { choose: never }) => ((held.choose = deps.choose), () => undefined) }))

const { ElectronEnginePermissions } = await import('./electron-engine-permissions')

afterEach(() => vi.restoreAllMocks())

describe('picking what to share', () => {
  async function picked(answer: string | null) {
    vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const page = { window: { isDestroyed: () => true }, hasSharePicker: false, noteScreenShare: vi.fn(), ownWindowShared: vi.fn() }
    const engine = { pageOfFrame: () => page, chooseShare: async () => answer }
    const install = (ElectronEnginePermissions.prototype as unknown as { installDisplayMedia(this: unknown, ses: unknown): void }).installDisplayMedia
    install.call(engine, { setDisplayMediaRequestHandler: () => undefined })
    await held.choose!({ frame: null, audioRequested: false }, [], {})
    return page.noteScreenShare
  }

  it('tells the page', async () => {
    expect(await picked('screen:1:0')).toHaveBeenCalled()
  })

  it('tells nothing when the user gave up', async () => {
    expect(await picked(null)).not.toHaveBeenCalled()
  })
})
