// Keeps the certificate each host of a session showed when Chromium verified it, so that the certificate sheet (page-certificate.ts) can say what a page
// loaded without error came over: the protocol (`Network.getCertificate`) only answers for a page that had the `Network` domain on before it loaded, and
// Lucium switches nothing on. Memory only, one map a session, never written.
//
// THE VERDICT IS NOT OURS. `setCertificateVerifyProc` is the one place Electron hands a certificate over, and the answer is always -3: Chromium's own
// verdict, whatever it was. It is given inside the call, never later (an answer Electron has to wait for is what crashed 45.0.0, certificate-error.ts).
//
// LIMIT: the verifier knows a host name, not a port nor a page, and the network service caches its result, so it is not asked twice for the same
// certificate. A host that answered with two accepted certificates (two ports, two servers, or one renewed) is ambiguous: none is given for it, and the
// sheet asks the protocol, which knows the origin.

import { CERTIFICATE_CHAIN_MAX } from '@shared/certificate-info'
import type { ElectronCertificate } from './certificate-details'

/** The part of Electron's `Session` the recorder uses, and of what its verify proc is given. */
export interface VerifyingSession {
  setCertificateVerifyProc(proc: (request: { hostname: string; errorCode: number; validatedCertificate: ElectronCertificate }, callback: (verificationResult: number) => void) => void): void
}

/** Hosts kept by session, subresources included; the least recently seen or read goes first. */
export const RECORDED_HOSTS_MAX = 1000

/** The answer of the verify proc that leaves Chromium's own verdict in place. */
const CHROMIUM_VERDICT = -3

export interface RecordedVerification {
  /** Chromium's net error for this verification, 0 when the certificate was accepted. */
  errorCode: number
  certificate: ElectronCertificate
  /** Another accepted certificate was seen for this host: which one a page came over cannot be told. */
  ambiguous?: true
}

const recorded = new WeakMap<object, Map<string, RecordedVerification>>()

/** A host as both sides write it: the verifier gives an IPv6 address without the brackets an URL keeps. */
const hostKey = (host: string): string => host.toLowerCase().replace(/^\[|\]$/g, '')

/** Only what the sheet reads (the PEM of each link), so that nothing else of Electron's object is held. */
function chainOf(certificate: ElectronCertificate, depth = 1): ElectronCertificate {
  const issuer = certificate.issuerCert
  return { data: certificate.data, ...(issuer && depth < CERTIFICATE_CHAIN_MAX ? { issuerCert: chainOf(issuer, depth + 1) } : {}) }
}

function keep(hosts: Map<string, RecordedVerification>, host: string, verification: RecordedVerification): void {
  const before = hosts.get(host)
  hosts.delete(host)
  // A refusal does not take the place of a certificate Chromium accepted: the page that loaded came over that one.
  let kept = verification
  if (before?.errorCode === 0) {
    if (verification.errorCode !== 0) kept = before
    else if (before.ambiguous || before.certificate.data !== verification.certificate.data) kept = { ...verification, ambiguous: true }
  }
  hosts.set(host, kept)
  if (hosts.size > RECORDED_HOSTS_MAX) hosts.delete(hosts.keys().next().value!)
}

/** Listens to the certificate verifications of `session` (its pages and their requests) without changing any of them. */
export function recordCertificates(session: VerifyingSession): void {
  const hosts = recorded.get(session) ?? new Map<string, RecordedVerification>()
  recorded.set(session, hosts)
  session.setCertificateVerifyProc((request, callback) => {
    try {
      keep(hosts, hostKey(request.hostname), { errorCode: request.errorCode, certificate: chainOf(request.validatedCertificate) })
    } catch (error) {
      // The sheet will say it could not be read; the handshake must be answered all the same.
      console.warn('[certificate] a verified certificate could not be kept:', error instanceof Error ? error.message : String(error))
    }
    callback(CHROMIUM_VERDICT)
  })
}

/** What the last verification kept for `host` in this session said, or null. */
export function recordedVerification(session: object, host: string): RecordedVerification | null {
  const hosts = recorded.get(session)
  const key = hostKey(host)
  const verification = hosts?.get(key)
  if (!hosts || !verification) return null
  // Read again, so kept longer: the verifier is not asked twice, and a page on screen must not lose its certificate to the hosts seen since.
  hosts.delete(key)
  hosts.set(key, verification)
  return verification
}

/** The certificate Chromium accepted for `host` in this session, or null: none was, or several were and which one is unknown. */
export function recordedCertificate(session: object, host: string): ElectronCertificate | null {
  const verification = recordedVerification(session, host)
  return verification?.errorCode === 0 && !verification.ambiguous ? verification.certificate : null
}
