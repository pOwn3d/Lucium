// The facts of a certificate (certificate-details.ts), read from real certificates: a leaf made by openssl (EC P-256, signed by an RSA root with sha256,
// names «exemple.test» and «www.exemple.test», the address 192.0.2.7 and an e-mail, valid 5 January 2026 to 5 January 2027 at 08:00 UTC) and its root.
// Both are public test certificates (no key is here). The expected values are written out by hand from `openssl x509`, never worked out by the reader.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { certificateFromDerChain, certificateFromElectron, signatureAlgorithmOf } from './certificate-details'

const LEAF = 'MIICXDCCAUSgAwIBAgICEAAwDQYJKoZIhvcNAQELBQAwMTEUMBIGA1UECgwLTHVjaXVtIFRlc3QxGTAXBgNVBAMMEEx1Y2l1bSBUZXN0IFJvb3QwHhcNMjYwMTA1MDgwMDAwWhcNMjcwMTA1MDgwMDAwWjAsMRUwEwYDVQQDDAxleGVtcGxlLnRlc3QxEzARBgNVBAoMCkV4ZW1wbGUgU0EwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNCAASVvlkcAz7gWwAnn9Z15Wbrhkgc/f0F2cUPqCFPpnUavymxI7bqbC0i8Fx4sZ/tQHnjvq0E5RhAeZzIUFNnFv6so04wTDA/BgNVHREEODA2ggxleGVtcGxlLnRlc3SCEHd3dy5leGVtcGxlLnRlc3SHBMAAAgeBDmFAZXhlbXBsZS50ZXN0MAkGA1UdEwQCMAAwDQYJKoZIhvcNAQELBQADggEBAABzOQDg7b3FWzEYd5MxHsxyoql6SEWmlUIwTzXF92Tt73pVuof1HRSblfCCFRxfUC+FYlLVnCSAlKc9S+Mpo13LGXuX22BcfWdJuPULwz636VGFbQjxM6m8pQ2+dpoi/BvhAjy5iWgVmGi/Z2+8w3Hl/kCQbjPUYoJN7+mnRls/lVwhWQSup/s4bZvqRQcgONmLfv6YyZ/jbGJ0A1aN+R9Nu6RBw+Hn5Z9BbZjaIE6CcCv2JtDoSO1JuCKKpUW1hDIWwTBTAuVNNM3MONY/vgSKwka8znBqGKw50FEilros+UZEADskGO953WdR8EHoBWyeU/Ts1NFAN+3n0nEBZMs='
const ROOT = 'MIIC9TCCAd2gAwIBAgIJAImNuKXVWIXLMA0GCSqGSIb3DQEBCwUAMDExFDASBgNVBAoMC0x1Y2l1bSBUZXN0MRkwFwYDVQQDDBBMdWNpdW0gVGVzdCBSb290MB4XDTI2MTIxNTE2NDY0NVoXDTM2MTIxMjE2NDY0NVowMTEUMBIGA1UECgwLTHVjaXVtIFRlc3QxGTAXBgNVBAMMEEx1Y2l1bSBUZXN0IFJvb3QwggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQCqgnuFshumohXnJLiWoljruTo3WLw7u01PkjUjrUqcBggVMsFojHrehU55B72NX8LFAmSifKgi52pJW0bmSIvX5uOfcnSWyAmu3hk6nK0KjzKUHLF+Vk1SUdOAOvKmTT94i9pzmWfh7OzaW0tBP8s5gr5m5D3ucC2qDwOGSLojE85eW7ZsIPlTg8yNV+rcxCUE0Vfek1KNb1kJqbxmsnIcQP8c+2VhZi/lmOu55kr42JgWPVD7OOMpuEQxuR6/zj+beiJCIzZVzG415qlAdDom+gpRAC+5C3zovbTASP1DMFEJ89pjfYFOgrH8SUSx4+uU+yAylfr85gDvhK4vKq5bAgMBAAGjEDAOMAwGA1UdEwQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBABvK+6sNLY4Tya5yP1QnA2IxRuL25su4k0RGwXqev7CmApaH2CR7dBHLgebXDRH50vU740iaGhCEixmKfLBdgau2EdcC/Msq8GU5jYCInqDZh2h5/BkyeiHBx8sZlR1QgWz7b6bLhngxB1rELdcYuQ1xb75jYUpYvW6plOHOfZZ5DUs0g+UWfI4ZXnU6txPZGpe8XB8M16xdf24k9V+gV/S+cBPEot7HM9cZ321+xZ1aWxPz2irh3Xfeqhtr1g6v7Zl/zbgM2+JLmDxvWYliyoi43RA7ikyY7BkFWPXava86rcCmMNl0HbRo8vxV/2JCZG3fPP8hxPgtU6O678g336A='
const pem = (der: string): string => `-----BEGIN CERTIFICATE-----\n${der.match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`

const LEAF_SHA256 = '72:91:A1:E7:49:B9:DB:69:51:FE:C9:24:09:AD:FF:5D:11:A2:0E:3A:38:90:EA:8E:BA:0E:C3:65:33:53:DC:18'
const ROOT_SHA256 = '82:4C:FB:E1:E7:31:E2:18:DE:E7:ED:9F:36:64:62:BD:1C:CB:70:24:39:F2:BA:3B:8A:64:7F:95:F1:8E:E3:D9'

afterEach(() => vi.restoreAllMocks())

describe('the facts of a certificate', () => {
  it('reads the certificate Electron hands over, with its issuer: who it is for and from, its dates, serial, algorithm, key and fingerprint', () => {
    const info = certificateFromElectron({ data: pem(LEAF), issuerCert: { data: pem(ROOT) } })
    expect(info).toEqual({
      commonName: 'exemple.test',
      organization: 'Exemple SA',
      // The e-mail of the alternative names is not a name of a site.
      names: ['exemple.test', 'www.exemple.test', '192.0.2.7'],
      issuerName: 'Lucium Test Root',
      issuerOrganization: 'Lucium Test',
      validFrom: Date.UTC(2026, 0, 5, 8, 0, 0),
      validUntil: Date.UTC(2027, 0, 5, 8, 0, 0),
      serialNumber: '10:00',
      signatureAlgorithm: 'SHA-256 with RSA',
      publicKey: 'EC prime256v1',
      sha256: LEAF_SHA256,
      chain: [
        { subject: 'exemple.test', issuer: 'Lucium Test Root', sha256: LEAF_SHA256 },
        { subject: 'Lucium Test Root', issuer: 'Lucium Test Root', sha256: ROOT_SHA256 }
      ]
    })
  })

  it('reads the chain the protocol hands over (DER in base64), the site first', () => {
    const info = certificateFromDerChain([LEAF, ROOT])
    expect(info?.sha256).toBe(LEAF_SHA256)
    expect(info?.chain.map((link) => link.sha256)).toEqual([LEAF_SHA256, ROOT_SHA256])
    expect(info?.names).toEqual(['exemple.test', 'www.exemple.test', '192.0.2.7'])
  })

  it('reads the algorithm of a root signed by itself, and the key of an RSA certificate', () => {
    const info = certificateFromDerChain([ROOT])
    expect(info?.signatureAlgorithm).toBe('SHA-256 with RSA')
    expect(info?.publicKey).toBe('RSA 2048')
    expect(info?.chain).toHaveLength(1)
  })

  it('shows an algorithm it does not know as its OID, and nothing for bytes that are not a certificate', () => {
    const der = Buffer.from(LEAF, 'base64')
    expect(signatureAlgorithmOf(der)).toBe('SHA-256 with RSA')
    // Turns sha256WithRSAEncryption (…1.1.11) into an OID that is not in the table (…1.1.99): the first occurrence after the issuer is the signature algorithm's.
    const altered = Buffer.from(der)
    const oid = Buffer.from('2a864886f70d01010b', 'hex')
    const at = altered.indexOf(oid, altered.length - 300)
    expect(at).toBeGreaterThan(0)
    altered[at + oid.length - 1] = 0x63
    expect(signatureAlgorithmOf(altered)).toBe('1.2.840.113549.1.1.99')
    expect(signatureAlgorithmOf(der.subarray(0, 20))).toBe('')
    expect(signatureAlgorithmOf(Buffer.alloc(0))).toBe('')
  })

  it('answers null, and says so in the journal, for what is not a certificate; a chain that breaks ends there', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(certificateFromDerChain(['bm90IGEgY2VydGlmaWNhdGU='])).toBeNull()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be read'), expect.any(String))
    expect(certificateFromDerChain([LEAF, 'bm90IGEgY2VydGlmaWNhdGU=', ROOT])?.chain.map((link) => link.sha256)).toEqual([LEAF_SHA256])
    expect(certificateFromDerChain([])).toBeNull()
    expect(certificateFromDerChain([42, null, ''])).toBeNull()
    expect(certificateFromElectron({})).toBeNull()
  })

  it('refuses a certificate far larger than any real one, so that a hostile answer cannot make the reader work on a huge text', () => {
    expect(certificateFromDerChain([LEAF + 'A'.repeat(20_000)])).toBeNull()
    expect(certificateFromDerChain([LEAF])).not.toBeNull()
  })

  it('keeps no more than ten certificates of a chain', () => {
    const info = certificateFromDerChain(Array.from({ length: 14 }, () => ROOT))
    expect(info?.chain).toHaveLength(10)
  })
})
