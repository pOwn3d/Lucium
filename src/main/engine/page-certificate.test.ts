// What the certificate sheet says for the page on screen (page-certificate.ts), with a stand-in for the page: an address in http has no certificate, a
// page of no server neither, an https page is read through the chain Chromium holds, a refused or let-through certificate gives its reason, and the chain
// is only ever asked for the origin of the page's own address.

import { describe, expect, it, vi } from 'vitest'
import type { LoadFailure } from '@shared/dead-tabs'
import { recordCertificates } from './certificate-recorder'
import { pageCertificate, type PageCertificateSource, type SeenCertificate } from './page-certificate'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())

const { ElectronPageNavigation } = await import('./electron-page-navigation')

const LEAF = 'MIICXDCCAUSgAwIBAgICEAAwDQYJKoZIhvcNAQELBQAwMTEUMBIGA1UECgwLTHVjaXVtIFRlc3QxGTAXBgNVBAMMEEx1Y2l1bSBUZXN0IFJvb3QwHhcNMjYwMTA1MDgwMDAwWhcNMjcwMTA1MDgwMDAwWjAsMRUwEwYDVQQDDAxleGVtcGxlLnRlc3QxEzARBgNVBAoMCkV4ZW1wbGUgU0EwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAASVvlkcAz7gWwAnn9Z15Wbrhkgc/f0F2cUPqCFPpnUavymxI7bqbC0i8Fx4sZ/tQHnjvq0E5RhAeZzIUFNnFv6so04wTDA/BgNVHREEODA2ggxleGVtcGxlLnRlc3SCEHd3dy5leGVtcGxlLnRlc3SHBMAAAgeBDmFAZXhlbXBsZS50ZXN0MAkGA1UdEwQCMAAwDQYJKoZIhvcNAQELBQADggEBAABzOQDg7b3FWzEYd5MxHsxyoql6SEWmlUIwTzXF92Tt73pVuof1HRSblfCCFRxfUC+FYlLVnCSAlKc9S+Mpo13LGXuX22BcfWdJuPULwz636VGFbQjxM6m8pQ2+dpoi/BvhAjy5iWgVmGi/Z2+8w3Hl/kCQbjPUYoJN7+mnRls/lVwhWQSup/s4bZvqRQcgONmLfv6YyZ/jbGJ0A1aN+R9Nu6RBw+Hn5Z9BbZjaIE6CcCv2JtDoSO1JuCKKpUW1hDIWwTBTAuVNNM3MONY/vgSKwka8znBqGKw50FEilros+UZEADskGO953WdR8EHoBWyeU/Ts1NFAN+3n0nEBZMs='
const pem = `-----BEGIN CERTIFICATE-----\n${LEAF.match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`
const SEEN: SeenCertificate = { error: 'ERR_CERT_AUTHORITY_INVALID', certificate: { data: pem } }

function source(url: string, over: Partial<PageCertificateSource> = {}): PageCertificateSource & { chain: ReturnType<typeof vi.fn> } {
  const chain = vi.fn(async () => [LEAF] as readonly unknown[] | null)
  return { url: () => url, failure: () => null, untrusted: () => false, seen: () => null, recorded: () => null, ...over, chain: (over.chain as typeof chain | undefined) ?? chain } as PageCertificateSource & { chain: ReturnType<typeof vi.fn> }
}

describe('the certificate of the page on screen', () => {
  it('has none for an address in http: the connection is not secure, and nothing is asked of the protocol', async () => {
    const page = source('http://exemple.test/')
    expect(await pageCertificate(page)).toEqual({ state: 'none', reason: 'http' })
    expect(page.chain).not.toHaveBeenCalled()
  })

  it('has none for a page of no server (a file, the blank page, a page of the application, an address that is not one)', async () => {
    for (const url of ['file:///Users/moi/page.html', 'about:blank', 'lucium-ui://extensions/', 'pas une adresse', '']) {
      const page = source(url)
      expect(await pageCertificate(page), url).toEqual({ state: 'none', reason: 'local' })
      expect(page.chain).not.toHaveBeenCalled()
    }
  })

  it('reads the chain of the origin of an https page, and says it is valid', async () => {
    const page = source('https://exemple.test:8443/chemin?x=1#haut')
    const report = await pageCertificate(page)
    expect(page.chain).toHaveBeenCalledWith('https://exemple.test:8443')
    expect(report.state).toBe('valid')
    expect(report.state === 'valid' && report.host).toBe('exemple.test')
    expect(report.state === 'valid' && report.info.commonName).toBe('exemple.test')
  })

  it('reads the certificate the verifier gave for the host, without asking the protocol, which holds none for a page loaded with nothing switched on', async () => {
    const recorded = vi.fn((host: string) => (host === 'exemple.test' ? { data: pem } : null))
    const page = source('https://exemple.test:8443/', { recorded, chain: async () => [] })
    const asked = vi.spyOn(page, 'chain')
    expect(await pageCertificate(page)).toMatchObject({ state: 'valid', host: 'exemple.test', info: { commonName: 'exemple.test', sha256: expect.stringMatching(/^72:91:A1/) } })
    expect(recorded).toHaveBeenCalledWith('exemple.test')
    expect(asked).not.toHaveBeenCalled()
  })

  it('asks the protocol when what the verifier gave cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const page = source('https://exemple.test/', { recorded: () => ({ data: 'pas un certificat' }) })
    expect((await pageCertificate(page)).state).toBe('valid')
    expect(page.chain).toHaveBeenCalledWith('https://exemple.test')
  })

  it('says it could not be read when the protocol holds none, or fails', async () => {
    expect(await pageCertificate(source('https://exemple.test/', { chain: async () => null }))).toEqual({ state: 'none', reason: 'unavailable' })
    expect(await pageCertificate(source('https://exemple.test/', { chain: async () => ['bm90IGEgY2VydA=='] }))).toEqual({ state: 'none', reason: 'unavailable' })
  })

  it('gives the reason of a refused certificate, with the certificate the event handed over', async () => {
    const failure: LoadFailure = { kind: 'certificate', name: 'ERR_CERT_DATE_INVALID' }
    const page = source('https://exemple.test/', { failure: () => failure, seen: (host) => (host === 'exemple.test' ? SEEN : null) })
    const report = await pageCertificate(page)
    // The error that failed the load is the page's own; the protocol holds no certificate for a failed load, so it is not asked.
    expect(report).toMatchObject({ state: 'invalid', host: 'exemple.test', error: 'ERR_CERT_DATE_INVALID', info: { commonName: 'exemple.test' } })
    expect(page.chain).not.toHaveBeenCalled()
  })

  it('gives the reason even when the certificate was not seen', async () => {
    const report = await pageCertificate(source('https://exemple.test/', { failure: () => ({ kind: 'certificate', name: 'ERR_CERT_REVOKED' }) }))
    expect(report).toEqual({ state: 'invalid', host: 'exemple.test', error: 'ERR_CERT_REVOKED', info: null })
  })

  it('says why a certificate that was let through is not trusted', async () => {
    const page = source('https://exemple.test/', { untrusted: () => true, seen: () => SEEN })
    expect(await pageCertificate(page)).toMatchObject({ state: 'invalid', error: 'ERR_CERT_AUTHORITY_INVALID', info: { sha256: expect.stringMatching(/^72:91:A1/) } })
    expect(page.chain).not.toHaveBeenCalled()
    // Let through but never seen: nothing is guessed.
    expect(await pageCertificate(source('https://exemple.test/', { untrusted: () => true }))).toEqual({ state: 'none', reason: 'unavailable' })
  })

  it('does not show a certificate for a page whose load failed for another reason', async () => {
    const page = source('https://exemple.test/', { failure: () => ({ kind: 'network', name: 'ERR_CONNECTION_REFUSED' }) })
    expect(await pageCertificate(page)).toEqual({ state: 'none', reason: 'unavailable' })
    expect(page.chain).not.toHaveBeenCalled()
  })
})

describe('the certificate of a real page of the engine', () => {
  it('is the one its own session verified for the host, with no protocol session joined', async () => {
    let verify!: (request: unknown, callback: (result: number) => void) => void
    const session = { setCertificateVerifyProc: (proc: typeof verify) => void (verify = proc) }
    recordCertificates(session as never)
    verify({ hostname: 'exemple.test', errorCode: 0, validatedCertificate: { data: pem } }, () => undefined)
    const attach = vi.fn()
    const webContents = { session, getURL: () => 'https://exemple.test/', debugger: { isAttached: () => false, attach } }
    const page = Object.create(ElectronPageNavigation.prototype, {
      gone: { value: false },
      webContents: { value: webContents },
      errors: { value: { loadFailure: () => null, certificateUntrusted: () => false, seenCertificate: () => null } }
    }) as InstanceType<typeof ElectronPageNavigation>
    expect(await page.certificate()).toMatchObject({ state: 'valid', host: 'exemple.test', info: { commonName: 'exemple.test' } })
    expect(attach).not.toHaveBeenCalled()
  })
})
