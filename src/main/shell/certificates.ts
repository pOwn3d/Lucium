// Client certificates (mutual TLS). Without a handler, Electron presents the first certificate of the system keychain to any server that
// asks for one, which tells a site (and a page that makes the request) who the user is, without a word from them. So Electron is always
// stopped, and a certificate is presented only when the user chose it: the page of a tab asks in a sheet that names the server. Anywhere
// else (a mini window, a web app, a preview, a request no page made) none is presented, and a notice says so where one can be shown.
//
// Electron emits the request only when the system has a certificate to offer, and names the server as "host:port".

import { certificateSiteOf, type CertificateVerdict, type OfferedCertificate } from '@shared/client-certificate'
import { t } from '@shared/i18n'

export interface CertificateDesk {
  /** Asks for the page of `contents`; null when that page has no window to put the sheet in. `withdrawn`: the question was answered elsewhere, its sheet goes. */
  ask(contents: unknown, site: string, certificates: OfferedCertificate[], withdrawn: AbortSignal): Promise<CertificateVerdict> | null
  /** Says in the window of the page that no certificate was presented; false when it could not. */
  tell(contents: unknown, site: string): boolean
}

type CertificateRequest = (event: { preventDefault(): void }, contents: unknown, server: string, certificates: OfferedCertificate[], callback: (certificate?: OfferedCertificate) => void) => void

/** How many servers are remembered as already said, in one run: past that, the journal alone says the refusal. */
export const CERTIFICATE_NOTICES_MAX = 50

/** How long the notice stays: it explains a page that failed, and has no button to bring it back. */
export const CERTIFICATE_NOTICE_MS = 10_000

/**
 * What the user reads when a server asked for a certificate where no sheet can be shown, with the host of that server. The notice is shown in
 * the window of the page and goes by itself: it is not a notice of the system, which would stay in the notification centre with the name of a
 * site of a private tab.
 */
export const clientCertificateNotice = (site: string): string => t('certificates.site-demande-un-certificat', { site })

const sessionOf = (contents: unknown): object | null => {
  const session = (contents as { session?: unknown } | null | undefined)?.session
  return typeof session === 'object' && session !== null ? session : null
}

/** The question asked for one page: the requests of that page that wait for it, and how to withdraw its sheet. */
interface Asker {
  waiting: ((decided: CertificateVerdict) => void)[]
  withdraw: AbortController
}

/**
 * The answer to every request for a client certificate. In one session of pages (a private one and a container have their own): a server
 * that was refused is not asked about again, and one answer serves every page that waits for that server. Each page is asked for itself, so
 * that the page on screen never waits for the sheet of a tab behind it, which is only shown when its tab is.
 */
export function handleClientCertificates(desk?: CertificateDesk): CertificateRequest {
  const told = new Set<string>()
  const refused = new WeakMap<object, Set<string>>()
  const open = new WeakMap<object, Map<string, Map<unknown, Asker>>>()

  const say = (contents: unknown, site: string): void => {
    if (!desk || told.has(site) || told.size >= CERTIFICATE_NOTICES_MAX) return
    told.add(site)
    let said = false
    try {
      said = desk.tell(contents, site)
    } catch (error) {
      console.error('[certificates] the notice of a refused client certificate failed:', error instanceof Error ? error.message : String(error))
    }
    // Not said: the server may be told about again, by the next page that asks.
    if (!said) {
      told.delete(site)
      console.error('[certificates] could not tell the user that no client certificate was presented: no window shows the page that asked')
    }
  }

  return (event, contents, server, certificates, callback) => {
    // Stops Electron from choosing for us.
    event.preventDefault()
    const site = certificateSiteOf(server)
    const session = sessionOf(contents)
    // The name of the server stays out of the journal: it may be the one of a private tab.
    console.info(`[certificates] a server asked for a client certificate (${certificates.length} offered by the system)`)
    if (!desk || !session || site === '') {
      callback()
      if (site !== '') say(contents, site)
      return
    }
    const refusals = refused.get(session) ?? new Set<string>()
    refused.set(session, refusals)
    if (refusals.has(site)) return callback()
    const sites = open.get(session) ?? new Map<string, Map<unknown, Asker>>()
    open.set(session, sites)
    const askers = sites.get(site) ?? new Map<unknown, Asker>()
    sites.set(site, askers)

    const present = (decided: CertificateVerdict): void => {
      if (decided === 'none' || decided === 'gone') return callback()
      callback(certificates.find((certificate) => certificate.fingerprint === decided.fingerprint))
    }
    const already = askers.get(contents)
    if (already) return void already.waiting.push(present)
    const asker: Asker = { waiting: [present], withdraw: new AbortController() }
    askers.set(contents, asker)

    /** Takes this page out of the question; false when another page's answer already served it. */
    const leave = (): boolean => {
      if (askers.get(contents) !== asker) return false
      askers.delete(contents)
      if (askers.size === 0 && sites.get(site) === askers) sites.delete(site)
      return true
    }

    void new Promise<CertificateVerdict | 'unaskable'>((resolve) => resolve(desk.ask(contents, site, certificates, asker.withdraw.signal) ?? 'unaskable'))
      .then((decided) => {
        if (askers.get(contents) !== asker) return
        // The page went: its request goes with it, and nothing is said to the server.
        if (decided === 'gone') return void leave()
        if (decided === 'unaskable') {
          leave()
          callback()
          return say(contents, site)
        }
        if (decided === 'none') refusals.add(site)
        const all = [...askers.values()]
        askers.clear()
        sites.delete(site)
        for (const each of all) {
          if (each !== asker) each.withdraw.abort()
          for (const answer of each.waiting) answer(decided)
        }
      })
      .catch((error: unknown) => {
        console.error('[certificates] the question of a client certificate failed, none is presented:', error instanceof Error ? error.message : String(error))
        if (leave()) for (const answer of asker.waiting) answer('none')
      })
  }
}

/** `app` (or any emitter of its events): from now on a client certificate is presented to a server only when the user chose it. */
export function watchClientCertificates(host: NodeJS.EventEmitter, desk?: CertificateDesk): void {
  host.on('select-client-certificate', handleClientCertificates(desk))
}
