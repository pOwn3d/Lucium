// A screen is only ever given through the list of Lucium (display-grant.ts): a yes that does not reach it ends the frames of the site that asked.

import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))
vi.mock('./display-media', async (original) => ({ ...(await original<object>()), createDisplayMediaHandler: () => () => undefined }))

const { ElectronEnginePermissions } = await import('./electron-engine-permissions')
const { DisplayGrants, endFramesOf } = await import('./display-grant')

afterEach(() => vi.restoreAllMocks())

const SITE = 'https://call.test'
const frame = (origin: string, osProcessId: number) => ({ origin, osProcessId })
const contentsWith = (frames: Array<{ origin: string; osProcessId: number }>, destroyed = false) => ({ isDestroyed: () => destroyed, mainFrame: { framesInSubtree: frames } })

describe('a yes to see the screen', () => {
  it('says whether it reached the list while it was given', () => {
    const grants = new DisplayGrants()
    grants.reachedList()
    expect(grants.give(() => undefined)).toBe(false)
    expect(grants.give(() => grants.reachedList())).toBe(true)
  })
})

describe('ending the frames of a site', () => {
  it('ends each process of that origin once, and no other', () => {
    const kill = vi.fn()
    const contents = contentsWith([frame(SITE, 11), frame(SITE, 11), frame('https://other.test', 12), frame(SITE, 13)])
    expect(endFramesOf(contents, SITE, kill, 1)).toBe(2)
    expect(kill.mock.calls).toEqual([[11], [13]])
  })

  it('never ends the main process nor a group of processes', () => {
    const kill = vi.fn()
    expect(endFramesOf(contentsWith([frame(SITE, 1), frame(SITE, 0), frame(SITE, -1)]), SITE, kill, 1)).toBe(0)
    expect(kill).not.toHaveBeenCalled()
  })

  it('does nothing for a page that is gone', () => {
    const kill = vi.fn()
    expect(endFramesOf(contentsWith([frame(SITE, 11)], true), SITE, kill, 1)).toBe(0)
    expect(kill).not.toHaveBeenCalled()
  })
})

describe('the engine, when it grants the screen', () => {
  /** The two handlers of a session, on a stand-in of the engine, for a tab whose site was remembered as allowed. `listed`: the yes leads Electron to the display media handler. */
  function granted(options: { listed?: boolean; frames?: Array<{ origin: string; osProcessId: number }>; permission?: string; broken?: boolean; asking?: string; unkillable?: number }) {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const held: { request?: (...args: unknown[]) => void; display?: (...args: unknown[]) => void } = {}
    const ses = {
      setPermissionRequestHandler: (handler: never) => void (held.request = handler),
      setPermissionCheckHandler: () => undefined,
      setDisplayMediaRequestHandler: (handler: never) => void (held.display = handler),
      extensions: { getExtension: () => null }
    }
    const page = { noteCapture: vi.fn(), takeShareGesture: () => true, screenShareBlocked: vi.fn() }
    const wc = { id: 7, opener: null, forcefullyCrashRenderer: vi.fn(), ...contentsWith(options.frames ?? [frame(SITE, 4242)]) }
    if (options.broken) wc.isDestroyed = vi.fn(() => false).mockImplementationOnce(() => { throw new Error('disposed') })
    const policy = { screenShareAllowed: () => true, lookup: () => 'allow' }
    const engine = Object.assign(Object.create(ElectronEnginePermissions.prototype) as Record<string, (...args: unknown[]) => unknown>, {
      permissionSessions: new WeakMap(),
      tabCaptures: { mayShare: () => false, isHelper: () => false },
      profileOfSession: () => undefined,
      askerOfDisplayRequest: () => ({ kind: 'refused' }),
      pageOfContents: () => page
    })
    engine['installPermissions']!(ses, () => policy, 'main')
    engine['installDisplayMedia']!(ses)
    const kill = vi.spyOn(process, 'kill').mockImplementation((pid) => {
      if (pid === options.unkillable) throw new Error('not permitted')
      return true
    })
    const answer = vi.fn((yes: boolean) => {
      if (yes && options.listed) held.display!({ frame: null }, () => undefined)
    })
    held.request!(wc, options.permission ?? 'display-capture', answer, { requestingUrl: options.asking ?? `${SITE}/room`, securityOrigin: `${SITE}/` })
    return { answer, kill, page, wc }
  }

  it('leaves the page alone when the yes reaches the list', () => {
    const { answer, kill, page } = granted({ listed: true })
    expect(answer).toHaveBeenCalledWith(true)
    expect(kill).not.toHaveBeenCalled()
    expect(page.screenShareBlocked).not.toHaveBeenCalled()
  })

  it('ends the frames of the site at once when the yes reaches no list, and tells the user', () => {
    const { kill, page } = granted({ listed: false })
    expect(kill).toHaveBeenCalledWith(4242, 'SIGKILL')
    expect(page.screenShareBlocked).toHaveBeenCalledWith(expect.stringMatching(/Lucium/))
  })

  it('reads the site from the security origin: a frame with no address of its own is ended with the others', () => {
    const { kill, wc } = granted({ listed: false, asking: 'about:blank' })
    expect(kill).toHaveBeenCalledWith(4242, 'SIGKILL')
    expect(wc.forcefullyCrashRenderer).not.toHaveBeenCalled()
  })

  it('crashes the page when no process of the site is found: nothing was ended, so nothing is left to trust', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { kill, page, wc } = granted({ listed: false, frames: [frame('https://other.test', 12)] })
    expect(kill).not.toHaveBeenCalled()
    expect(wc.forcefullyCrashRenderer).toHaveBeenCalled()
    expect(page.screenShareBlocked).toHaveBeenCalled()
    expect(error).toHaveBeenCalled()
  })

  it('ends the other processes and crashes the page when one cannot be ended', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { kill, wc } = granted({ listed: false, frames: [frame(SITE, 11), frame(SITE, 13)], unkillable: 11 })
    expect(kill).toHaveBeenCalledWith(13, 'SIGKILL')
    expect(wc.forcefullyCrashRenderer).toHaveBeenCalled()
    expect(error).toHaveBeenCalled()
  })

  it('crashes the page when its frames cannot be read, and says why in the log', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { wc } = granted({ listed: false, broken: true })
    expect(wc.forcefullyCrashRenderer).toHaveBeenCalled()
    expect(error).toHaveBeenCalled()
  })

  it('is not concerned by the camera and the microphone', () => {
    const { answer, kill } = granted({ permission: 'media' })
    expect(answer).toHaveBeenCalledWith(true)
    expect(kill).not.toHaveBeenCalled()
  })
})
