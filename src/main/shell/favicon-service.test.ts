import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'

// The lookup's own session, faked: what matters here is who may change how it checks certificates.
const setCertificateVerifyProc = vi.fn()
const netRequest = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ net: { request: netRequest }, session: { fromPartition: () => ({ setCertificateVerifyProc }) } }))

const { FaviconService, requestFetch } = await import('./favicon-service')

const service = () =>
  new FaviconService({
    store: { get: () => ({ settings: { resolveFavicons: true, profiles: {} } }) as never, subscribe: () => () => undefined },
    views: () => [],
    hasPage: () => false,
    dispatch: () => undefined,
    blocked: () => false
  })

describe('the lookup of icons while a VPN extension routes a profile', () => {
  const read = (profiles: Record<string, unknown>) => {
    const views = vi.fn(() => [])
    new FaviconService({ store: { get: () => ({ settings: { resolveFavicons: true, profiles } }) as never, subscribe: () => () => undefined }, views, hasPage: () => false, dispatch: () => undefined, blocked: () => false }).scan()
    return views
  }

  it('looks nothing up, and looks again without a route', () => {
    expect(read({ default: { proxyPilot: { id: 'a'.repeat(32), name: 'VPN', server: 'proxy.example:443', bypass: [] } } })).not.toHaveBeenCalled()
    expect(read({})).toHaveBeenCalled()
  })
})

describe('the hosts the engine test lets the lookup trust', () => {
  it('are refused outside an engine test run: the certificates of the session stay checked', () => {
    setCertificateVerifyProc.mockClear()
    expect(() => service().allowHostsForTest(['127.0.0.1:8443'], ['/Applications/Lucium.app/Contents/MacOS/Lucium'])).toThrow(/engine test only/)
    expect(setCertificateVerifyProc).not.toHaveBeenCalled()
  })

  it('are taken in an engine test run', () => {
    setCertificateVerifyProc.mockClear()
    service().allowHostsForTest(['127.0.0.1:8443'], ['electron', '.', '--smoke'])
    expect(setCertificateVerifyProc).toHaveBeenCalledTimes(1)
  })
})

describe('a lookup behind a proxy that asks for a password', () => {
  // The proxy refuses the https tunnel: an answer (407), then an error on that answer. Unheard, it would be an uncaught exception of the
  // main process, which Electron shows as a modal dialog that stops everything.
  it('hears the error of the answer, and gives it to whoever reads the body', async () => {
    const request = Object.assign(new EventEmitter(), { end: vi.fn(), abort: vi.fn() })
    netRequest.mockReturnValueOnce(request)
    const pending = requestFetch({} as never)('https://site.example/favicon.ico', { signal: new AbortController().signal, headers: {} })
    const res = Object.assign(new EventEmitter(), { statusCode: 407, headers: {} })
    request.emit('response', res)
    const response = await pending
    expect(response.status).toBe(407)
    expect(() => res.emit('error', new Error('net::ERR_TUNNEL_CONNECTION_FAILED'))).not.toThrow()
    await expect(response.text()).rejects.toThrow('net::ERR_TUNNEL_CONNECTION_FAILED')
  })
})
