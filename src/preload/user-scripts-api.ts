// `chrome.userScripts`, `chrome.runtime.onUserScriptMessage` and `onUserScriptConnect` in the contexts of an extension the person allowed to run user
// scripts (the preload of the shims asks the main process first, and runs this only then: off, the extension has none of it, as on the extension platform).
// Runs in the main world, in the first pass of the shims, before the library freezes `chrome`. Self-contained on purpose: Electron serializes it.

export function installUserScriptsApi(): void {
  const g = globalThis as unknown as Record<string, any>
  const chrome = g.chrome
  const bridge = g.__luciumShim
  if (!chrome || !bridge || !chrome.runtime || Object.isFrozen(chrome) || chrome.userScripts) return
  const extensionId: string = chrome.runtime.id
  const invoke = (method: string, args: unknown[]): Promise<any> =>
    bridge.call(extensionId, 'userScripts', method, args).catch((error: any) => {
      throw new Error(String((error && error.message) || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
    })
  const method =
    (name: string) =>
    (...args: unknown[]) => {
      const callback = typeof args[args.length - 1] === 'function' ? (args.pop() as (value?: unknown) => void) : undefined
      const result = invoke(name, args)
      if (!callback) return result
      result.then(
        (value) => callback(value),
        (error: Error) => {
          chrome.runtime.lastError = { message: error.message }
          try {
            callback()
          } finally {
            delete chrome.runtime.lastError
          }
        }
      )
      return undefined
    }
  const api: Record<string, unknown> = { ExecutionWorld: { MAIN: 'MAIN', USER_SCRIPT: 'USER_SCRIPT' } }
  for (const name of ['register', 'update', 'unregister', 'getScripts', 'execute', 'configureWorld', 'getWorldConfigurations', 'resetWorldConfiguration']) api[name] = method(name)
  Object.defineProperty(chrome, 'userScripts', { value: api, configurable: true, enumerable: true, writable: true })

  const set = () => {
    const listeners = new Set<(...args: unknown[]) => unknown>()
    return {
      listeners,
      addListener: (fn: (...args: unknown[]) => unknown) => void listeners.add(fn),
      removeListener: (fn: (...args: unknown[]) => unknown) => void listeners.delete(fn),
      hasListener: (fn: (...args: unknown[]) => unknown) => listeners.has(fn)
    }
  }
  const onMessage = set()
  const onConnect = set()
  chrome.runtime.onUserScriptMessage = onMessage
  chrome.runtime.onUserScriptConnect = onConnect

  // Only the worker (or the background page) is asked and told: the other pages of the extension register what they like and hear nothing.
  const ports = new Map<string, { message: ReturnType<typeof set>; gone: ReturnType<typeof set>; port: unknown }>()
  const reasonOf = (error: any): string => String((error && error.message) || error)
  const report = (error: any): void => console.warn('[lucium] a message of a user script could not be handed on:', reasonOf(error))
  const tell = (listeners: Set<(...args: unknown[]) => unknown>, ...args: unknown[]): void => {
    for (const fn of [...listeners]) {
      try {
        fn(...args)
      } catch (error) {
        console.error('Error in event handler:', error)
      }
    }
  }
  // The listeners of the extension register while its script runs: a worker started for this event may not have run them yet.
  const ready = async (listeners: Set<unknown>): Promise<void> => {
    const deadline = Date.now() + 3000
    while (listeners.size === 0 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50))
  }
  const withTab = async (sender: Record<string, unknown>, tabId: unknown): Promise<Record<string, unknown>> => {
    try {
      return typeof tabId === 'number' && chrome.tabs ? { ...sender, tab: await chrome.tabs.get(tabId) } : sender
    } catch (error) {
      console.warn('[lucium] the tab of a user script could not be read:', reasonOf(error))
      return sender
    }
  }
  const answer = async (id: unknown, ask: any): Promise<void> => {
    await ready(onMessage.listeners)
    const sender = await withTab(ask.sender, ask.tabId)
    let over = false
    let open = false
    const finish = (value: unknown): void => {
      if (over) return
      over = true
      invoke('answer', [id, value]).catch(report)
    }
    const respond = (value?: unknown): void => finish(value === undefined ? { ok: true } : { ok: true, value })
    for (const listener of [...onMessage.listeners]) {
      try {
        const returned = listener(ask.message, sender, respond) as any
        if (returned === true) open = true
        else if (returned && typeof returned.then === 'function') {
          open = true
          returned.then(respond, (error: unknown) => finish({ ok: false, error: reasonOf(error) }))
        }
      } catch (error) {
        console.error('Error in event handler:', error)
      }
    }
    if (onMessage.listeners.size === 0) finish({ ok: false, error: 'Could not establish connection. Receiving end does not exist.' })
    else if (!open) finish({ ok: false, error: 'The message port closed before a response was received.' })
  }
  const connect = async (id: string, name: string, sender: Record<string, unknown>, tabId: unknown): Promise<void> => {
    const held = { message: set(), gone: set(), port: null as unknown }
    ports.set(id, held)
    await ready(onConnect.listeners)
    const told = await withTab(sender, tabId)
    held.port = {
      name,
      sender: told,
      onMessage: held.message,
      onDisconnect: held.gone,
      postMessage: (message: unknown) => {
        if (!ports.has(id)) throw new Error('Attempting to use a disconnected port object')
        invoke('portPost', [id, message]).catch(report)
      },
      disconnect: () => {
        if (ports.delete(id)) invoke('portDisconnect', [id]).catch(report)
      }
    }
    if (onConnect.listeners.size === 0) return (held.port as { disconnect: () => void }).disconnect()
    tell(onConnect.listeners, held.port)
  }
  // The events of one port are handled in turn: a message does not overtake the connection that opens its port.
  let turn: Promise<void> = Promise.resolve()
  bridge.onEvent((apiName: string, name: string, args: any[]) => {
    if (apiName !== 'userScripts' || typeof document !== 'undefined') return
    if (name === 'ask') return void answer(args[0], args[1]).catch(report)
    turn = turn
      .then(async () => {
        if (name === 'connect') return connect(args[0], args[1], args[2], args[3])
        const held = ports.get(args[0])
        if (!held) return
        if (name === 'post') return tell(held.message.listeners, args[1], held.port)
        ports.delete(args[0])
        tell(held.gone.listeners, held.port)
      })
      .catch(report)
  })
}
