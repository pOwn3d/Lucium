// @vitest-environment happy-dom
// The three scripts of chrome.userScripts that run outside the main process: the contexts of the extension have the API only when the person allowed it
// (extension-shims.ts), a web page runs its scripts at their moment (user-scripts.ts), and a user script talks with its worker (user-scripts-runtime.ts, user-scripts-api.ts).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { installUserScriptsApi } from './user-scripts-api'
import { installUserScriptRuntime } from './user-scripts-runtime'

const contextBridge = { exposeInMainWorld: vi.fn(), executeInMainWorld: vi.fn(), exposeInIsolatedWorld: vi.fn() }
const ipcRenderer = { invoke: vi.fn(), on: vi.fn(), send: vi.fn(), sendSync: vi.fn() }
const webFrame = { executeJavaScript: vi.fn(async () => undefined), executeJavaScriptInIsolatedWorld: vi.fn(async () => undefined), setIsolatedWorldInfo: vi.fn() }
vi.mock('electron', () => ({ contextBridge, ipcRenderer, webFrame }))

const g = globalThis as Record<string, any>
const proc = process as unknown as { type?: string; contextIsolated?: boolean }
const before = { type: proc.type, isolated: proc.contextIsolated }
const EXT = 'abcdefghijklmnopabcdefghijklmnop'

afterEach(() => {
  proc.type = before.type
  proc.contextIsolated = before.isolated
  delete g['chrome']
  delete g['__luciumShim']
  delete g['__luciumBridged']
  delete g['bridge']
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

/** Runs the preload of the shims in a worker of an extension with these permissions, and tells whether it put the API in the main world. */
async function shimmed(permissions: string[], allowed: boolean | Error): Promise<{ installed: boolean; asked: boolean; shims: boolean }> {
  vi.resetModules()
  proc.type = 'service-worker'
  proc.contextIsolated = true
  g['chrome'] = { runtime: { id: EXT, getManifest: () => ({ permissions }) } }
  const run: string[] = []
  contextBridge.executeInMainWorld.mockImplementation(({ func, args }: { func: (...a: unknown[]) => unknown; args?: unknown[] }) => {
    run.push(func.name)
    // The two questions the preload asks of the main world are run for real; the scripts it installs are only noted.
    return args === undefined && func.name !== 'installUserScriptsApi' ? func() : undefined
  })
  ipcRenderer.sendSync.mockImplementation(() => {
    if (allowed instanceof Error) throw allowed
    return allowed
  })
  await import('./extension-shims')
  return { installed: run.includes('installUserScriptsApi'), asked: ipcRenderer.sendSync.mock.calls.length > 0, shims: run.includes('mainWorldShims') }
}

describe('the API in the contexts of an extension', () => {
  it('is there only for an extension that declares the permission and that the person allowed', async () => {
    expect(await shimmed(['userScripts'], true)).toMatchObject({ installed: true, asked: true })
    expect(await shimmed(['userScripts'], false)).toMatchObject({ installed: false })
    vi.clearAllMocks()
    // Another extension does not even ask.
    expect(await shimmed(['tabs'], true)).toMatchObject({ installed: false, asked: false })
  })

  it('failing to ask leaves the other shims in place, and says so', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await shimmed(['userScripts'], new Error('no handler'))).toMatchObject({ installed: false, shims: true })
    expect(said).toHaveBeenCalledWith(expect.stringContaining('could not be set up'), expect.any(Error))
  })
})

describe('the preload of a web page', () => {
  const plan = {
    worlds: [{ world: 4_400_000, extensionId: EXT, csp: "script-src 'self'", messaging: true }],
    scripts: [
      { id: 'idle', world: 4_400_000, runAt: 'document_idle', sources: ['idle()'] },
      { id: 'start', world: 'MAIN', runAt: 'document_start', sources: ['one()', 'two()'] },
      { id: 'end', world: 4_400_000, runAt: 'document_end', sources: ['end()'] }
    ]
  }
  const ran = (): string[] => [...webFrame.executeJavaScript.mock.calls.map((c: unknown[]) => c[0] as string), ...webFrame.executeJavaScriptInIsolatedWorld.mock.calls.map((c: unknown[]) => (c[1] as Array<{ code: string }>)[0]!.code).filter((code) => !code.startsWith('(function'))]

  it('does nothing in a page with no script', async () => {
    vi.resetModules()
    ipcRenderer.sendSync.mockReturnValue(null)
    await import('./user-scripts')
    expect(ran()).toEqual([])
    expect(contextBridge.exposeInIsolatedWorld).not.toHaveBeenCalled()
  })

  it('gives the world its policy and its bridge, then runs each source at its moment', async () => {
    vi.resetModules()
    vi.useFakeTimers()
    ipcRenderer.sendSync.mockReturnValue(plan)
    Object.defineProperty(document, 'readyState', { configurable: true, get: () => 'loading' })
    await import('./user-scripts')
    expect(webFrame.setIsolatedWorldInfo).toHaveBeenCalledWith(4_400_000, expect.objectContaining({ csp: "script-src 'self'" }))
    expect(contextBridge.exposeInIsolatedWorld).toHaveBeenCalledWith(4_400_000, '__luciumUserScriptBridge', expect.anything())
    expect(ran()).toEqual(['one()', 'two()'])
    document.dispatchEvent(new Event('DOMContentLoaded'))
    expect(ran()).toEqual(['one()', 'two()', 'end()'])
    vi.runAllTimers()
    expect(ran()).toEqual(['one()', 'two()', 'end()', 'idle()'])
    // The bridge takes the four operations and no other, and a text only.
    const bridge = contextBridge.exposeInIsolatedWorld.mock.calls[0]![2] as { call: (op: unknown, text: unknown) => Promise<string> }
    await expect(bridge.call('eval', '{}')).rejects.toThrow('not offered')
    await expect(bridge.call('message', {})).rejects.toThrow('not offered')
    expect(ipcRenderer.invoke).not.toHaveBeenCalled()
    vi.useRealTimers()
    delete (document as unknown as Record<string, unknown>)['readyState']
  })
})

/** A worker with the API installed, and what it sent to the main process. */
function worker() {
  const calls: Array<[string, unknown[]]> = []
  let deliver: (api: string, name: string, args: unknown[]) => void = () => undefined
  const document = g['document']
  g['document'] = undefined
  g['chrome'] = { runtime: { id: EXT }, tabs: { get: async (id: number) => ({ id }) } }
  g['__luciumShim'] = {
    call: async (_id: string, _api: string, method: string, args: unknown[]) => void calls.push([method, args]),
    onEvent: (listener: typeof deliver) => void (deliver = listener)
  }
  installUserScriptsApi()
  return { calls, chrome: g['chrome'] as Record<string, any>, deliver: (name: string, ...args: unknown[]) => deliver('userScripts', name, args), restore: () => void (g['document'] = document) }
}

describe('the worker of the extension', () => {
  it('hears a message with its tab and answers it', async () => {
    const w = worker()
    const heard: unknown[] = []
    w.chrome['runtime'].onUserScriptMessage.addListener((message: unknown, sender: unknown, respond: (v: unknown) => void) => {
      heard.push(message, sender)
      respond('yes')
    })
    w.deliver('ask', 'q1', { message: 'hi', sender: { id: EXT }, tabId: 7 })
    await vi.waitFor(() => expect(w.calls).toEqual([['answer', ['q1', { ok: true, value: 'yes' }]]]))
    expect(heard).toEqual(['hi', { id: EXT, tab: { id: 7 } }])
    w.restore()
  })

  it('has its ports, whose messages follow the connection', async () => {
    const w = worker()
    const heard: unknown[] = []
    w.chrome['runtime'].onUserScriptConnect.addListener((port: any) => {
      port.onMessage.addListener((m: unknown) => port.postMessage(`echo:${m}`))
      port.onDisconnect.addListener(() => heard.push('gone'))
    })
    w.deliver('connect', 'p1', 'name', { id: EXT }, 7)
    w.deliver('post', 'p1', 'a')
    w.deliver('disconnect', 'p1')
    await vi.waitFor(() => expect(heard).toEqual(['gone']))
    expect(w.calls).toEqual([['portPost', ['p1', 'echo:a']]])
    w.restore()
  })
})

describe('the runtime of a user script', () => {
  function script() {
    const calls: Array<[string, unknown]> = []
    let push: (port: number, kind: string, text: string) => void = () => undefined
    let reply = JSON.stringify({ ok: true, value: 'pong' })
    g['bridge'] = { call: async (op: string, text: string) => (calls.push([op, JSON.parse(text)]), reply), listen: (fn: typeof push) => void (push = fn) }
    installUserScriptRuntime({ extensionId: EXT, bridgeKey: 'bridge' })
    return { calls, runtime: g['chrome'].runtime as Record<string, any>, push: (port: number, kind: string, text: string) => push(port, kind, text), refuse: () => void (reply = JSON.stringify({ ok: false, error: 'no receiver' })) }
  }

  it('sends a message, with or without its own id in front, and gets the answer or the refusal', async () => {
    const s = script()
    await expect(s.runtime['sendMessage']('hi')).resolves.toBe('pong')
    await s.runtime['sendMessage'](EXT, 'again')
    expect(s.calls).toEqual([['message', { message: 'hi' }], ['message', { message: 'again' }]])
    s.refuse()
    await expect(s.runtime['sendMessage']('x')).rejects.toThrow('no receiver')
  })

  it('has the two events Chromium gives a user script, which nothing of Lucium fires', () => {
    const s = script()
    const heard = vi.fn()
    for (const name of ['onMessage', 'onConnect']) {
      s.runtime[name].addListener(heard)
      expect(s.runtime[name].hasListener(heard), name).toBe(true)
    }
    s.runtime['connect']()
    s.push(1, 'message', JSON.stringify({ message: 'for the port' }))
    expect(heard).not.toHaveBeenCalled()
    s.runtime['onMessage'].removeListener(heard)
    expect(s.runtime['onMessage'].hasListener(heard)).toBe(false)
    expect(Object.keys(s.runtime).sort()).toEqual(['connect', 'id', 'onConnect', 'onMessage', 'sendMessage'])
  })

  it('hears its port until it is closed', () => {
    const s = script()
    const heard: unknown[] = []
    const port = s.runtime['connect']({ name: 'p' })
    port.onMessage.addListener((m: unknown) => heard.push(m))
    port.onDisconnect.addListener(() => heard.push('gone'))
    s.push(1, 'message', JSON.stringify({ message: 'a' }))
    s.push(1, 'disconnect', '')
    s.push(1, 'message', JSON.stringify({ message: 'b' }))
    expect(heard).toEqual(['a', 'gone'])
    expect(() => port.postMessage('c')).toThrow('disconnected')
  })
})
