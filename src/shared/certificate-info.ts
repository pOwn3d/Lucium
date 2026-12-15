// What the certificate sheet shows (« Certificat » in the site panel): the facts of the certificate a page came over, read by the main process
// from the page on screen, never from an address the interface names. Pure: no Electron, no network. The reading lives in
// main/engine/certificate-details.ts; the words are in certificate-text.ts. No import here: the types cross the IPC contract (ipc-api.ts), which other
// projects of the repository compile without the loaders the error pages need.

/** One certificate of the chain: who it names, who issued it, its fingerprint. */
export interface CertificateLink {
  subject: string
  issuer: string
  /** SHA-256 of the certificate, as 32 pairs of hex digits separated by colons. */
  sha256: string
}

/** The facts of the certificate of the site (the first of the chain). Every text comes from the certificate: it is data, never markup. */
export interface CertificateInfo {
  /** The common name of the subject; may be empty (a certificate that names its site in the alternative names only). */
  commonName: string
  organization: string
  /** The alternative names (DNS names and addresses) the certificate is valid for. */
  names: string[]
  issuerName: string
  issuerOrganization: string
  /** Milliseconds since the epoch. */
  validFrom: number
  validUntil: number
  /** Hexadecimal, as 2-digit pairs separated by colons. */
  serialNumber: string
  signatureAlgorithm: string
  /** Kind and size of the public key (« RSA 2048 », « EC P-256 »). */
  publicKey: string
  sha256: string
  /** The chain from the certificate of the site to the root, when the page came with one: the site's own first. */
  chain: CertificateLink[]
}

/**
 * What the page on screen came over:
 * - `none`: no certificate to show. `http` (an address in http: the connection is not secure and there is none), `local` (a page of no server: a file, the
 *   blank page, a page of the application), `unavailable` (an https page whose certificate could not be read: a page that has not loaded yet, a page that is gone);
 * - `valid`: the certificate the page was accepted with;
 * - `invalid`: the certificate was not trusted (`error` is the name of Chromium's error): `info` is what was refused, null when it was not seen.
 */
export type CertificateReport =
  | { state: 'none'; reason: 'http' | 'local' | 'unavailable' }
  | { state: 'valid'; host: string; info: CertificateInfo }
  | { state: 'invalid'; host: string; error: string; info: CertificateInfo | null }

/** Longest text kept of a field a certificate wrote: a hostile certificate cannot fill the sheet. */
export const CERTIFICATE_TEXT_MAX = 300
/** Most alternative names and links of a chain that are kept (a certificate of a large service has a hundred names). */
export const CERTIFICATE_NAMES_MAX = 50
export const CERTIFICATE_CHAIN_MAX = 10

const clean = (value: unknown): string => (typeof value === 'string' ? value.replace(/\p{Cc}/gu, ' ').trim().slice(0, CERTIFICATE_TEXT_MAX) : '')
const HEX_PAIRS = /^[0-9A-F]{2}(?::[0-9A-F]{2})*$/

/** Hex digits, in any case and any separator, as upper-case pairs separated by colons; '' when it is not hexadecimal. */
export function formatHex(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const digits = raw.replace(/[\s:-]/g, '').toUpperCase()
  if (digits === '' || digits.length % 2 !== 0 || !/^[0-9A-F]+$/.test(digits)) return ''
  return digits.match(/../g)!.join(':')
}

/**
 * What the main process sends, read again before the sheet draws it: the sheet never takes a shape on trust (a certificate is written by the server).
 * Returns null for anything that is not a report; the texts are cut and stripped of control characters, the lists bounded.
 */
export function parseCertificateReport(value: unknown): CertificateReport | null {
  if (typeof value !== 'object' || value === null) return null
  const r = value as Record<string, unknown>
  if (r['state'] === 'none') return r['reason'] === 'http' || r['reason'] === 'local' || r['reason'] === 'unavailable' ? { state: 'none', reason: r['reason'] } : null
  if (r['state'] !== 'valid' && r['state'] !== 'invalid') return null
  const host = clean(r['host'])
  const info = r['info'] === null ? null : parseCertificateInfo(r['info'])
  if (r['state'] === 'valid') return info === null ? null : { state: 'valid', host, info }
  const error = typeof r['error'] === 'string' && /^ERR_[A-Z0-9_]{1,80}$/.test(r['error']) ? r['error'] : ''
  return error === '' ? null : { state: 'invalid', host, error, info }
}

function parseCertificateInfo(value: unknown): CertificateInfo | null {
  if (typeof value !== 'object' || value === null) return null
  const r = value as Record<string, unknown>
  const sha256 = formatHex(r['sha256'])
  const validFrom = r['validFrom']
  const validUntil = r['validUntil']
  if (!HEX_PAIRS.test(sha256) || typeof validFrom !== 'number' || typeof validUntil !== 'number' || !Number.isFinite(validFrom) || !Number.isFinite(validUntil)) return null
  const list = (entry: unknown, max: number): unknown[] => (Array.isArray(entry) ? entry.slice(0, max) : [])
  const chain: CertificateLink[] = []
  for (const link of list(r['chain'], CERTIFICATE_CHAIN_MAX)) {
    if (typeof link !== 'object' || link === null) continue
    const l = link as Record<string, unknown>
    const linkHash = formatHex(l['sha256'])
    if (linkHash !== '') chain.push({ subject: clean(l['subject']), issuer: clean(l['issuer']), sha256: linkHash })
  }
  return {
    commonName: clean(r['commonName']),
    organization: clean(r['organization']),
    names: list(r['names'], CERTIFICATE_NAMES_MAX).map(clean).filter((name) => name !== ''),
    issuerName: clean(r['issuerName']),
    issuerOrganization: clean(r['issuerOrganization']),
    validFrom,
    validUntil,
    serialNumber: formatHex(r['serialNumber']),
    signatureAlgorithm: clean(r['signatureAlgorithm']),
    publicKey: clean(r['publicKey']),
    sha256,
    chain
  }
}

/** Where `now` stands in the validity of the certificate. */
export function validityOf(info: Pick<CertificateInfo, 'validFrom' | 'validUntil'>, now: number): 'valid' | 'expired' | 'not-yet' {
  if (now < info.validFrom) return 'not-yet'
  return now > info.validUntil ? 'expired' : 'valid'
}

/** The names the certificate is valid for, the common name included when the alternative names leave it out. */
export function certificateNames(info: Pick<CertificateInfo, 'commonName' | 'names'>): string[] {
  return info.commonName !== '' && !info.names.includes(info.commonName) ? [info.commonName, ...info.names] : info.names
}
