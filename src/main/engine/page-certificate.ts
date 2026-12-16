// « Certificat » of the site panel: what the page on screen came over, worked out from the page itself (its own address, its own load) and never from
// an address the interface names. Electron-free: the page hands in what it knows (page-certificate wiring in electron-page.ts), so the rules are tested
// with a stand-in. Nothing here reaches the network: the chain is the one Chromium already verified or holds for the page.

import type { CertificateReport } from '@shared/certificate-info'
import type { LoadFailure } from '@shared/dead-tabs'
import { exceptionHost } from '@shared/error-pages'
import { certificateFromDerChain, certificateFromElectron, type ElectronCertificate } from './certificate-details'

/** The last certificate the network stack refused (or that was let through) for a host, with the name of Chromium's error. */
export interface SeenCertificate {
  error: string
  certificate: ElectronCertificate
}

export interface PageCertificateSource {
  /** The address of the page on screen. */
  url(): string
  /** How the load of the page ended badly, if it did (an error page of ours is on screen for a refused certificate). */
  failure(): LoadFailure | null
  /** Whether an invalid certificate was let through for this page (« Non sécurisé »). */
  untrusted(): boolean
  /** What the `certificate-error` event last gave for this host. */
  seen(host: string): SeenCertificate | null
  /** The certificate Chromium accepted for this host, as it was verified (certificate-recorder.ts). */
  recorded(host: string): ElectronCertificate | null
  /** The certificates (DER, base64) Chromium holds for this origin, the site's own first; null when it holds none or cannot say. */
  chain(origin: string): Promise<readonly unknown[] | null>
}

export async function pageCertificate(source: PageCertificateSource): Promise<CertificateReport> {
  const url = source.url()
  if (!URL.canParse(url)) return { state: 'none', reason: 'local' }
  const parsed = new URL(url)
  if (parsed.protocol === 'http:') return { state: 'none', reason: 'http' }
  if (parsed.protocol !== 'https:' || parsed.hostname === '') return { state: 'none', reason: 'local' }
  const host = exceptionHost(url)
  const failure = source.failure()
  // A refused certificate: the error page is on screen, and the certificate is the one the event handed over (the protocol holds none for a failed load).
  if (failure?.kind === 'certificate') {
    const seen = source.seen(host)
    return { state: 'invalid', host, error: failure.name, info: seen ? certificateFromElectron(seen.certificate) : null }
  }
  // One let through (« Continuer quand même », Developer Mode): the page says « Non sécurisé », and the sheet says why.
  if (source.untrusted()) {
    const seen = source.seen(host)
    return seen ? { state: 'invalid', host, error: seen.error, info: certificateFromElectron(seen.certificate) } : { state: 'none', reason: 'unavailable' }
  }
  if (failure !== null) return { state: 'none', reason: 'unavailable' }
  // What was verified first; the protocol is only asked when nothing was kept (it answers for a page that had its `Network` domain on).
  const verified = source.recorded(host)
  const info = (verified ? certificateFromElectron(verified) : null) ?? certificateFromDerChain((await source.chain(parsed.origin)) ?? [])
  return info ? { state: 'valid', host, info } : { state: 'none', reason: 'unavailable' }
}
