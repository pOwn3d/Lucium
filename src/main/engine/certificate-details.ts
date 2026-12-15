// The facts of a certificate (shared/certificate-info.ts), read from its bytes with Node's own X.509 reader: no dependency, no network, nothing written.
// Two sources feed it: the chain Chromium keeps for the page on screen (DER, as the DevTools protocol hands it) and the certificate Electron gives the
// `certificate-error` event (PEM, with its issuers). A certificate that cannot be read gives null, never a guess.

import { X509Certificate } from 'node:crypto'
import { CERTIFICATE_CHAIN_MAX, CERTIFICATE_NAMES_MAX, CERTIFICATE_TEXT_MAX, formatHex, type CertificateInfo, type CertificateLink } from '@shared/certificate-info'

/** What is read of Electron's `Certificate`: its PEM, and the certificate that issued it (absent for a self-signed one). */
export interface ElectronCertificate {
  data?: string
  issuerCert?: ElectronCertificate
}

/** The signature algorithms certificates carry, by OID; any other is shown as its dotted OID. */
const SIGNATURE_ALGORITHMS: Readonly<Record<string, string>> = {
  '1.2.840.113549.1.1.5': 'SHA-1 with RSA',
  '1.2.840.113549.1.1.11': 'SHA-256 with RSA',
  '1.2.840.113549.1.1.12': 'SHA-384 with RSA',
  '1.2.840.113549.1.1.13': 'SHA-512 with RSA',
  '1.2.840.113549.1.1.10': 'RSASSA-PSS',
  '1.2.840.10045.4.1': 'SHA-1 with ECDSA',
  '1.2.840.10045.4.3.2': 'SHA-256 with ECDSA',
  '1.2.840.10045.4.3.3': 'SHA-384 with ECDSA',
  '1.2.840.10045.4.3.4': 'SHA-512 with ECDSA',
  '1.3.101.112': 'Ed25519',
  '1.3.101.113': 'Ed448'
}

/** One DER element at `offset`: its tag, where its content starts and ends. Null when the bytes do not hold a well-formed element. */
function derElement(bytes: Uint8Array, offset: number): { tag: number; start: number; end: number } | null {
  const tag = bytes[offset]
  const first = bytes[offset + 1]
  if (tag === undefined || first === undefined) return null
  let length = first
  let start = offset + 2
  if (first & 0x80) {
    const count = first & 0x7f
    if (count < 1 || count > 4) return null
    length = 0
    for (let i = 0; i < count; i++) {
      const byte = bytes[start + i]
      if (byte === undefined) return null
      length = length * 256 + byte
    }
    start += count
  }
  const end = start + length
  return end <= bytes.length ? { tag, start, end } : null
}

/** The dotted form of an OBJECT IDENTIFIER's content. */
function oidOf(bytes: Uint8Array, start: number, end: number): string {
  const parts: number[] = []
  let value = 0
  for (let i = start; i < end; i++) {
    const byte = bytes[i]!
    value = value * 128 + (byte & 0x7f)
    if (!(byte & 0x80)) {
      if (parts.length === 0) parts.push(Math.min(Math.floor(value / 40), 2), value - 40 * Math.min(Math.floor(value / 40), 2))
      else parts.push(value)
      value = 0
    }
  }
  return parts.join('.')
}

/**
 * The signature algorithm of a certificate: Certificate ::= SEQUENCE { tbsCertificate, signatureAlgorithm, signatureValue }, and the algorithm is a
 * SEQUENCE that starts with its OID. '' when the bytes are not that shape.
 */
export function signatureAlgorithmOf(der: Uint8Array): string {
  const outer = derElement(der, 0)
  if (!outer || outer.tag !== 0x30) return ''
  const tbs = derElement(der, outer.start)
  if (!tbs) return ''
  const algorithm = derElement(der, tbs.end)
  if (!algorithm || algorithm.tag !== 0x30) return ''
  const oid = derElement(der, algorithm.start)
  if (!oid || oid.tag !== 0x06) return ''
  const dotted = oidOf(der, oid.start, oid.end)
  return SIGNATURE_ALGORITHMS[dotted] ?? dotted
}

/** The value of one attribute of a name as Node prints it (`CN=…`, one attribute a line). */
function attribute(name: string, key: string): string {
  for (const line of name.split('\n')) {
    const at = line.indexOf('=')
    if (at > 0 && line.slice(0, at) === key) return line.slice(at + 1).slice(0, CERTIFICATE_TEXT_MAX)
  }
  return ''
}

/** « DNS:a.test, IP Address:10.0.0.1 »: the DNS names and addresses; an e-mail or a URI is not a name of a site. */
function namesOf(alternative: string | undefined): string[] {
  if (!alternative) return []
  const names: string[] = []
  for (const part of alternative.split(', ')) {
    const dns = /^DNS:(.+)$/.exec(part)?.[1]
    const ip = /^IP Address:(.+)$/.exec(part)?.[1]
    const name = dns ?? ip
    if (name && names.length < CERTIFICATE_NAMES_MAX) names.push(name.slice(0, CERTIFICATE_TEXT_MAX))
  }
  return names
}

function keyOf(certificate: X509Certificate): string {
  try {
    const key = certificate.publicKey
    const details = key.asymmetricKeyDetails
    const type = key.asymmetricKeyType
    if (type === 'rsa' || type === 'rsa-pss') return details?.modulusLength ? `RSA ${details.modulusLength}` : 'RSA'
    if (type === 'ec') return details?.namedCurve ? `EC ${details.namedCurve}` : 'EC'
    return type ?? ''
  } catch (error) {
    console.warn('[certificate] the public key of a certificate could not be read:', error instanceof Error ? error.message : String(error))
    return ''
  }
}

const link = (certificate: X509Certificate): CertificateLink => ({
  subject: attribute(certificate.subject, 'CN') || attribute(certificate.subject, 'O'),
  issuer: attribute(certificate.issuer, 'CN') || attribute(certificate.issuer, 'O'),
  sha256: formatHex(certificate.fingerprint256)
})

/** The facts of the certificate of the site, and the rest of the chain after it (the callers bound the chain); null when the first one cannot be read. */
export function certificateInfoOf(chain: readonly X509Certificate[]): CertificateInfo | null {
  const leaf = chain[0]
  if (!leaf) return null
  const validFrom = Date.parse(leaf.validFrom)
  const validUntil = Date.parse(leaf.validTo)
  const sha256 = formatHex(leaf.fingerprint256)
  if (!Number.isFinite(validFrom) || !Number.isFinite(validUntil) || sha256 === '') return null
  return {
    commonName: attribute(leaf.subject, 'CN'),
    organization: attribute(leaf.subject, 'O'),
    names: namesOf(leaf.subjectAltName),
    issuerName: attribute(leaf.issuer, 'CN'),
    issuerOrganization: attribute(leaf.issuer, 'O'),
    validFrom,
    validUntil,
    serialNumber: formatHex(leaf.serialNumber),
    signatureAlgorithm: signatureAlgorithmOf(leaf.raw),
    publicKey: keyOf(leaf),
    sha256,
    chain: chain.map(link)
  }
}

/** Reads certificates one by one: one that cannot be read ends the chain there (what follows would not belong to it), and is said in the journal. */
function readAll(read: () => Iterable<() => X509Certificate>): X509Certificate[] {
  const chain: X509Certificate[] = []
  try {
    for (const make of read()) chain.push(make())
  } catch (error) {
    console.warn(`[certificate] a certificate of the chain could not be read (${chain.length} read before it):`, error instanceof Error ? error.message : String(error))
  }
  return chain
}

/** The chain the DevTools protocol hands over (`Network.getCertificate`): DER certificates in base64, the site's own first. */
export function certificateFromDerChain(derBase64: readonly unknown[]): CertificateInfo | null {
  const texts = derBase64.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0 && entry.length < 20_000).slice(0, CERTIFICATE_CHAIN_MAX)
  return certificateInfoOf(readAll(() => texts.map((text) => () => new X509Certificate(Buffer.from(text, 'base64')))))
}

/** The certificate Electron gives the `certificate-error` event, with the issuers it carries. */
export function certificateFromElectron(certificate: ElectronCertificate): CertificateInfo | null {
  const pems: string[] = []
  for (let each: ElectronCertificate | undefined = certificate; each && pems.length < CERTIFICATE_CHAIN_MAX; each = each.issuerCert) {
    if (typeof each.data !== 'string') break
    pems.push(each.data)
  }
  return certificateInfoOf(readAll(() => pems.map((pem) => () => new X509Certificate(pem))))
}
