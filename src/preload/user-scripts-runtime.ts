// `chrome.runtime` as a user script has it when its extension turned messaging on for its world (`userScripts.configureWorld`): `id`, `sendMessage`,
// `connect`, `onMessage` and `onConnect`, as Chromium lists them for that context (extensions/common/api/_api_features.json), and nothing else.
// Lucium delivers nothing to the two events (`tabs.sendMessage` and `tabs.connect` do not reach a user script): they are there so that a script which
// listens, as Tampermonkey's does before it runs anything, does not stop on them. Nothing of the page can call them.
// Self-contained on purpose: the preload serializes this function and runs it in the isolated world.

export function installUserScriptRuntime(init: { extensionId: string; bridgeKey: string }): void {
  const g = globalThis as unknown as Record<string, any>
  const bridge = g[init.bridgeKey]
  if (!bridge) return
  const chrome = (g.chrome = g.chrome || {})
  if (chrome.runtime && chrome.runtime.sendMessage) return
  const ports = new Map<number, { message: Set<(...args: unknown[]) => void>; gone: Set<(...args: unknown[]) => void>; port: unknown }>()
  let last = 0

  const call = async (op: string, data: unknown): Promise<unknown> => {
    const answer = JSON.parse(await bridge.call(op, JSON.stringify(data)))
    if (!answer.ok) throw new Error(answer.error)
    return answer.value
  }
  const event = (set: Set<(...args: unknown[]) => void>) => ({
    addListener: (fn: (...args: unknown[]) => void) => void set.add(fn),
    removeListener: (fn: (...args: unknown[]) => void) => void set.delete(fn),
    hasListener: (fn: (...args: unknown[]) => void) => set.has(fn)
  })
  const tell = (set: Set<(...args: unknown[]) => void>, ...args: unknown[]): void => {
    for (const fn of [...set]) {
      try {
        fn(...args)
      } catch (error) {
        console.error('Error in event handler:', error)
      }
    }
  }

  bridge.listen((id: number, kind: string, text: string) => {
    const held = ports.get(id)
    if (!held) return
    if (kind === 'message') return tell(held.message, JSON.parse(text).message, held.port)
    ports.delete(id)
    tell(held.gone, held.port)
  })

  chrome.runtime = {
    id: init.extensionId,
    onMessage: event(new Set()),
    onConnect: event(new Set()),
    sendMessage: (...args: unknown[]) => {
      const callback = typeof args[args.length - 1] === 'function' ? (args.pop() as (value?: unknown) => void) : undefined
      // `sendMessage(extensionId, message)`: the id of this extension in front of the message is not the message.
      if (args.length > 1 && args[0] === init.extensionId) args.shift()
      const sent = call('message', { message: args[0] })
      if (!callback) return sent
      sent.then(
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
    },
    connect: (...args: unknown[]) => {
      const options = args.find((arg) => typeof arg === 'object' && arg !== null) as { name?: unknown } | undefined
      const name = typeof options?.name === 'string' ? options.name : ''
      const id = ++last
      const held = { message: new Set<(...args: unknown[]) => void>(), gone: new Set<(...args: unknown[]) => void>(), port: null as unknown }
      const closed = (): void => {
        if (ports.delete(id)) tell(held.gone, held.port)
      }
      held.port = {
        name,
        onMessage: event(held.message),
        onDisconnect: event(held.gone),
        postMessage: (message: unknown) => {
          if (!ports.has(id)) throw new Error('Attempting to use a disconnected port object')
          call('post', { port: id, message }).catch(closed)
        },
        disconnect: () => {
          if (ports.delete(id)) call('disconnect', { port: id }).catch((error: Error) => console.warn('[lucium] the end of a port could not be told:', error.message))
        }
      }
      ports.set(id, held)
      // A refused connection closes the port after the caller has had the time to listen to it, as the platform does.
      call('connect', { port: id, name }).catch(closed)
      return held.port
    }
  }
}
