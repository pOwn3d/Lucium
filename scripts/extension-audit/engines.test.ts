import { afterEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error -- a plain script of Node, without declarations
import * as script from './engines.mjs'

type Sent = { id: number; method: string; params: { functionDeclaration?: string; expression?: string; arguments?: { value: unknown }[] } }
type Target = { webSocketDebuggerUrl: string; url: string }
type Session = { call: (declaration: string, ...values: unknown[]) => Promise<unknown> }
const attach = script.attach as (target: Target) => Promise<Session>

const sent: Sent[] = []
/** The other side of the debugger socket: it answers every request. */
class Socket extends EventTarget {
  constructor() {
    super()
    queueMicrotask(() => this.dispatchEvent(new Event('open')))
  }
  send(text: string) {
    const request = JSON.parse(text) as Sent
    sent.push(request)
    const result = { result: { objectId: 'global', value: 'ok' } }
    queueMicrotask(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ id: request.id, result }) })))
  }
  close() {}
}

describe('attach', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('hands a value written by an extension as data, never as code', async () => {
    vi.stubGlobal('WebSocket', Socket)
    const hostile = 'chrome-extension://x/");chrome.management.uninstallSelf();("'
    const session = await attach({ webSocketDebuggerUrl: 'ws://127.0.0.1/x', url: 'x' })
    expect(await session.call('function (url) { return url }', hostile)).toEqual({ value: 'ok' })
    const run = sent.find((s) => s.method === 'Runtime.callFunctionOn')
    expect(run?.params.arguments).toEqual([{ value: hostile }])
    const code = sent.map((s) => `${s.params.functionDeclaration ?? ''}${s.params.expression ?? ''}`).join('')
    expect(code).not.toContain('uninstallSelf')
  })
})
