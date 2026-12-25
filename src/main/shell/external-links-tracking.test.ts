// A link another application sends (Mail, Messages…) loses its tracking parameters like any other address: main() is run end to end, the link comes in by
// the events of the application, and the request hook the engine put on the session of the page it opened in is asked about the very address it loads.
// What Electron does between the two (a `loadURL` reaching `webRequest.onBeforeRequest`) is checked by the engine run, which this suite does not start.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { runMain, type MainRun } from '../main-run.test-support'

type Listener = (details: Record<string, unknown>, callback: (answer: Record<string, unknown>) => void) => void

/** The one request hook the engine gives each session, by partition; and what holds `whenReady` back for the link that arrives first. */
const seen = vi.hoisted(() => ({ hooks: new Map<string, unknown>(), ready: Promise.resolve() as Promise<unknown>, sessions: new Map<string, object>() }))

// The stand-in of main(), with sessions that keep their request hook from the first moment of the run.
vi.mock('electron', async () => {
  const electron = (await (await import('../main-run.test-support')).mainElectron()) as { app: { whenReady: () => Promise<void> }; session: { fromPartition: (partition: string) => object } }
  const whenReady = electron.app.whenReady
  electron.app.whenReady = () => seen.ready.then(whenReady)
  const fromPartition = (partition: string): object => {
    let made = seen.sessions.get(partition)
    if (!made) {
      // Only the request hook is kept: the header hooks are registered and forgotten.
      const webRequest = new Proxy({}, { get: (_own, name) => (name === 'onBeforeRequest' ? (_filter: unknown, listener: unknown) => void seen.hooks.set(partition, listener) : () => undefined) })
      made = new Proxy(electron.session.fromPartition(partition), { get: (own, member) => (member === 'webRequest' ? webRequest : (Reflect.get(own, member) as unknown)) })
      seen.sessions.set(partition, made)
    }
    return made
  }
  const session = new Proxy(electron.session, { get: (own, member) => (member === 'fromPartition' ? fromPartition : (Reflect.get(own, member) as unknown)) })
  return new Proxy(electron, { get: (own, member) => (member === 'session' ? session : (Reflect.get(own, member) as unknown)) })
})
vi.mock('electron-chrome-extensions', async () => ({ ElectronChromeExtensions: (await import('../profile-made.test-support')).realLibrary() }))
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
vi.mock('electron-chrome-web-store', () => ({}))
vi.mock('../blocking', async () => {
  const { soft } = await import('../main-run.test-support')
  return { blockingService: () => soft }
})

const SENT = 'https://boutique.example/produit?id=7&utm_source=lettre&fbclid=abc'

let current: MainRun | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
  seen.hooks.clear()
  seen.sessions.clear()
  seen.ready = Promise.resolve()
})

async function start(options: Parameters<typeof runMain>[0] = {}) {
  current = await runMain(options)
  const { windowsWorld } = await import('./own-windows.test-support')
  const { world } = await import('../engine/engine-constructed.test-support')
  // The page of a mini window makes the session of its profile, where the store of extensions loads its library: not this stand-in's to run.
  const { WebStore } = await import('../engine/web-store')
  vi.spyOn(WebStore.prototype as unknown as { attach: (profileId: string) => void }, 'attach').mockImplementation(() => undefined)
  return { main: current, windows: windowsWorld, engine: world }
}

async function setSettings({ windows, engine }: Awaited<ReturnType<typeof start>>, patch: Record<string, unknown>): Promise<void> {
  const { Channel } = await import('@shared/ipc')
  const sender = { id: windows.made[0]!.webContents.id, mainFrame: {}, getURL: () => 'file:///app/index.html' }
  await engine.ipcHandle.get(Channel.dispatch)!({ sender, senderFrame: sender.mainFrame }, { type: 'settings/update', patch })
}

/** Where the page that loads the link ends up: the answer of the request hook of its own session to the address it was given. */
async function destination({ windows }: Awaited<ReturnType<typeof start>>): Promise<string> {
  const page = await vi.waitFor(() => {
    const found = windows.made.find((made) => made.webContents.loaded.some((load) => load.target.startsWith('https://boutique.example/')))
    expect(found).toBeDefined()
    return found!
  })
  const url = page.webContents.loaded.find((load) => load.target.startsWith('https://boutique.example/'))!.target
  const partition = (page.webContents.session as { partition: string }).partition
  const hook = seen.hooks.get(partition) as Listener | undefined
  expect(hook, `no request hook on the session ${partition}`).toBeDefined()
  const webContents = { id: page.webContents.id, getURL: () => '', isDestroyed: () => false }
  const answer = await new Promise<Record<string, unknown>>((resolve) => hook!({ id: 1, url, method: 'GET', resourceType: 'mainFrame', webContents }, resolve))
  return typeof answer['redirectURL'] === 'string' ? answer['redirectURL'] : url
}

const openUrl = (main: MainRun): void => void main.listeners('open-url')[0]!({ preventDefault: () => undefined }, SENT)
const secondLaunch = (main: MainRun): void => void main.listeners('second-instance')[0]!({}, ['lucium', SENT])

describe('a link from another application and the tracking parameters', { timeout: 30_000 }, () => {
  it.each([
    ['the event of macOS, in a mini window', openUrl, true],
    ['the event of macOS, in a tab', openUrl, false],
    ['a second launch, in a mini window', secondLaunch, true]
  ])('loses them and keeps the others: %s', async (_name, send, little) => {
    const run = await start()
    await setSettings(run, { externalLinksInLittleArc: little })
    send(run.main)
    expect(await destination(run)).toBe('https://boutique.example/produit?id=7')
  })

  it('loses them too when it arrived before the browser was ready', async () => {
    let ready = (): void => undefined
    seen.ready = new Promise<void>((resolve) => (ready = resolve))
    const run = await start({ waitForMain: false })
    // Still waiting: nothing but the queue of index.ts can take it.
    expect(run.main.listeners('second-instance')).toHaveLength(0)
    openUrl(run.main)
    ready()
    await vi.waitFor(() => expect(run.main.listeners('second-instance')).toHaveLength(1), { timeout: 5000 })
    expect(await destination(run)).toBe('https://boutique.example/produit?id=7')
  })

  it('is left as it was sent when the setting is off', async () => {
    const run = await start()
    await setSettings(run, { stripTrackingParams: false })
    openUrl(run.main)
    expect(await destination(run)).toBe(SENT)
  })
})
