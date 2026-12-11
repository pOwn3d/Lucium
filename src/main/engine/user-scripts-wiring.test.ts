// How the engine wires chrome.userScripts, on the real engine over a stand-in of Electron: the preload of the pages is only in the sessions of profiles where
// an extension is allowed, only a tab of a profile is answered (never a private window), a synchronous question gets its answer at the first assignment, as
// Electron sends it, and an extension whose switch changes is started again.

import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { ActiveTabGrants } from '@shared/extension-access'
import { USER_SCRIPTS_CHANNEL } from '@shared/user-scripts-wire'
import { FakeProfileSession } from '../profile-made.test-support'
import { constructEngine, world } from './engine-constructed.test-support'
import { ElectronUserScripts } from './user-scripts-electron'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined, handleCRXProtocol: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const EXT = 'a'.repeat(32)
const MANIFEST = { manifest_version: 3, permissions: ['userScripts'], host_permissions: ['<all_urls>'] }
const PAGE = 'https://example.com/'
const base = { webStoreInstall: false, webStoreUpdates: 'manual', disabled: {}, tabCapture: {}, tabCaptureOn: true }

async function engineWith() {
  const engine = (await constructEngine()) as unknown as Record<string, any>
  const ses = new FakeProfileSession('persist:profile-default')
  const privateSes = new FakeProfileSession('private')
  engine['profiles'].set('default', { session: ses, runtime: { active: true, activate: () => undefined } })
  engine['loaded'].set(`default:${EXT}`, { id: EXT, name: 'Monkey', version: '1' })
  engine['manifests'].set(`default:${EXT}`, MANIFEST)
  engine['known'].set(`default:${EXT}`, { info: { id: EXT, name: 'Monkey', profileId: 'default' }, path: '/x', manifest: MANIFEST })
  engine['pageByContents'].set(7, 'tab-7')
  const unload = vi.fn()
  const load = vi.fn(async () => ({}))
  engine['unloadExtension'] = unload
  engine['loadInto'] = load
  const allow = (on: boolean): void => engine['configureExtensions']({ ...base, userScripts: on ? { default: [EXT] } : {} })
  /** The replies of a synchronous message as Electron sends them: the first assignment of `returnValue` is the reply. */
  const ask = (channel: string, session: unknown, url: string, contentsId = 7): unknown => {
    const replies: unknown[] = []
    const frame = { url, parent: null }
    const event = { sender: { id: contentsId, session, mainFrame: frame }, senderFrame: frame, set returnValue(value: unknown) { replies.push(value) } }
    world.ipcOn.get(channel)!(event)
    return replies[0]
  }
  const scripts = (): unknown => ses.scripts.find((s) => s.id === 'lucium-user-scripts')
  const register = (): Promise<unknown> => engine['userScripts'].service.call('default', EXT, 'register', [[{ id: 's', matches: ['<all_urls>'], js: [{ code: '1' }] }]], 'worker:1')
  return { engine, ses, privateSes, unload, load, allow, ask, scripts, register }
}

describe('chrome.userScripts in the engine', () => {
  it('puts the preload of the pages in a profile only while an extension is allowed there', async () => {
    const e = await engineWith()
    e.allow(false)
    expect(e.scripts()).toBeUndefined()
    e.allow(true)
    expect(e.scripts()).toMatchObject({ type: 'frame', matches: ['http://*/*', 'https://*/*'] })
    e.allow(false)
    expect(e.scripts()).toBeUndefined()
  })

  it('answers a tab of the profile with its scripts, and nothing to a private window or to what is not a tab', async () => {
    const e = await engineWith()
    e.allow(true)
    await e.register()
    expect(e.ask(USER_SCRIPTS_CHANNEL.plan, e.ses, PAGE)).toMatchObject({ scripts: [{ id: 's' }] })
    expect(e.ask(USER_SCRIPTS_CHANNEL.plan, e.privateSes, PAGE)).toBeNull()
    expect(e.ask(USER_SCRIPTS_CHANNEL.plan, e.ses, PAGE, 8)).toBeNull()
  })

  it('tells a page of the extension it is allowed only when it is, in this profile', async () => {
    const e = await engineWith()
    const url = `chrome-extension://${EXT}/options.html`
    expect(e.ask(USER_SCRIPTS_CHANNEL.allowed, e.ses, url)).toBe(false)
    e.allow(true)
    expect(e.ask(USER_SCRIPTS_CHANNEL.allowed, e.ses, url)).toBe(true)
    expect(e.ask(USER_SCRIPTS_CHANNEL.allowed, e.privateSes, url)).toBe(false)
    expect(e.ask(USER_SCRIPTS_CHANNEL.allowed, e.ses, PAGE)).toBe(false)
  })

  it('starts the extension again when its switch changes, and only then', async () => {
    const e = await engineWith()
    e.allow(false)
    expect(e.unload).not.toHaveBeenCalled()
    e.allow(true)
    expect(e.unload).toHaveBeenCalledExactlyOnceWith('default', EXT)
    expect(e.load).toHaveBeenCalledOnce()
    e.allow(true)
    expect(e.load).toHaveBeenCalledOnce()
    e.allow(false)
    expect(e.load).toHaveBeenCalledTimes(2)
  })
})

describe('what goes wrong in the engine side of chrome.userScripts', () => {
  it('is said in the log: a file that cannot be written or read, and a list of scripts that fails (the page is still answered)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lucium-userscripts-test-'))
    // A folder where the file of the extension should be: it can be neither read nor replaced, on every system (a file standing where a folder should be
    // answers "not found" on Windows, which is not a failure to read).
    mkdirSync(join(dir, 'extension-user-scripts', `default.${EXT}.json`), { recursive: true })
    const listeners = new Map<string, (event: unknown) => void>()
    const scripts = new ElectronUserScripts({
      ipcMain: { on: (channel: string, listener: (event: unknown) => void) => void listeners.set(channel, listener), handle: () => undefined } as never,
      userData: () => dir,
      contents: () => undefined,
      profileOfSession: () => 'default',
      isTab: () => true,
      manifest: () => MANIFEST,
      version: () => '1',
      folder: () => undefined,
      tellWorker: async () => undefined,
      activeTabs: new ActiveTabGrants()
    })
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      scripts.service.configure({ default: [EXT] })
      await scripts.service.call('default', EXT, 'register', [[{ id: 's', matches: ['<all_urls>'], js: [{ code: '1' }] }]], 'worker:1')
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot be read'), expect.any(String))
      expect(error).toHaveBeenCalledWith(expect.stringContaining('could not be kept'), expect.any(String))

      scripts.sync({ registerPreloadScript: () => undefined } as never, 'default')
      vi.spyOn(scripts.service, 'plan').mockImplementation(() => {
        throw new Error('broken')
      })
      const replies: unknown[] = []
      const frame = { url: PAGE, parent: null }
      listeners.get(USER_SCRIPTS_CHANNEL.plan)!({ sender: { id: 7, session: {}, mainFrame: frame }, senderFrame: frame, set returnValue(value: unknown) { replies.push(value) } })
      expect(replies).toEqual([null])
      expect(error).toHaveBeenCalledWith(expect.stringContaining('could not be listed'), 'broken')
    } finally {
      vi.restoreAllMocks()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
