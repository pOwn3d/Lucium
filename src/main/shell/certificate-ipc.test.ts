// The channel of the certificate sheet (certificate-ipc.ts): no argument is read (the interface names no address), the window must be one we trust, and what
// the engine answers is read again before it leaves.

import { describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import type { CertificateReport } from '@shared/certificate-info'
import type { ScopedIpc } from './ipc-scope'
import { registerCertificateIpc } from './certificate-ipc'

type Handler = (event: { sender: object }, ...args: unknown[]) => unknown

const SHA = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':')
const VALID: CertificateReport = { state: 'valid', host: 'exemple.test', info: { commonName: 'exemple.test', organization: '', names: [], issuerName: 'CA', issuerOrganization: '', validFrom: 1, validUntil: 2, serialNumber: '10:00', signatureAlgorithm: 'SHA-256 with RSA', publicKey: 'RSA 2048', sha256: SHA, chain: [] } }

function setup(options: { trusted?: boolean; answer?: unknown } = {}) {
  const handlers = new Map<string, Handler>()
  const ipc: ScopedIpc = { on: () => undefined, handle: (channel, listener) => void handlers.set(channel, listener as Handler) }
  const activeCertificate = vi.fn(async () => options.answer ?? VALID)
  const guard = vi.fn(() => options.trusted !== false)
  registerCertificateIpc(ipc, guard, { activeCertificate } as never)
  const call = (...args: unknown[]) => Promise.resolve(handlers.get(Channel.pageCertificate)!({ sender: {} }, ...args))
  return { call, activeCertificate, guard }
}

describe('the certificate channel', () => {
  it('answers with the certificate of the page on screen', async () => {
    const { call, guard } = setup()
    expect(await call()).toEqual(VALID)
    expect(guard).toHaveBeenCalledWith(expect.anything(), Channel.pageCertificate)
  })

  it('reads nothing the interface sends: an address, a tab or an object in the message changes nothing', async () => {
    const { call, activeCertificate } = setup()
    await call('https://autre.test/', { tabId: 'x', url: 'https://autre.test/' })
    expect(activeCertificate).toHaveBeenCalledTimes(1)
    expect(activeCertificate).toHaveBeenCalledWith()
  })

  it('refuses a sender the window does not trust, and asks the engine nothing', async () => {
    const { call, activeCertificate } = setup({ trusted: false })
    await expect(call()).rejects.toThrow()
    expect(activeCertificate).not.toHaveBeenCalled()
  })

  it('reads what the engine answers again: a damaged report is shown as unavailable, texts are cut, lists bounded', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await setup({ answer: { state: 'valid', host: 'x', info: { sha256: 'pas un hash' } } }).call()).toEqual({ state: 'none', reason: 'unavailable' })
    expect(await setup({ answer: 'n’importe quoi' }).call()).toEqual({ state: 'none', reason: 'unavailable' })
    expect(warn).toHaveBeenCalled()
    const long = { ...VALID, host: 'h'.repeat(5000), info: { ...VALID.info, names: Array.from({ length: 500 }, (_, i) => `n${i}.test`) } }
    const answered = (await setup({ answer: long }).call()) as Extract<CertificateReport, { state: 'valid' }>
    expect(answered.host).toHaveLength(300)
    expect(answered.info.names).toHaveLength(50)
    warn.mockRestore()
  })
})
