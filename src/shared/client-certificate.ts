// Client certificates (mutual TLS): what the sheet « {site} demande un certificat » shows, what it may answer, and the choices kept
// « sans redemander ». Pure: Electron reports the certificates, the main process asks and answers (src/main/shell/certificates.ts).
//
// Electron does not say where a certificate is stored (keychain or smart card), so nothing here does either.

/** The fields of Electron's `Certificate` the browser reads. Dates are in seconds since 1970. The PEM data and the keys never leave the main process. */
export interface OfferedCertificate {
  fingerprint: string
  subjectName: string
  issuerName: string
  serialNumber: string
  validStart: number
  validExpiry: number
}

/** What the user decided. 'none': « Ne pas envoyer ». 'gone': the page went before an answer, nothing is said to the server. */
export type CertificateVerdict = { fingerprint: string } | 'none' | 'gone'

/** One line of the sheet. A certificate that is expired, or not valid yet, is shown and cannot be chosen. */
export interface CertificateChoice extends OfferedCertificate {
  state: 'valid' | 'expired' | 'early'
}

export interface ClientCertRequest {
  id: string
  /** "intranet.example", or "intranet.example:8443" when the port is not 443. */
  site: string
  choices: CertificateChoice[]
  /** False in a private tab and in a container: the box « sans redemander » is not offered, and nothing kept is used. */
  canRemember: boolean
}

/** A choice kept « sans redemander »: the server, the certificate, and its name for the list of the settings. */
export interface RememberedCertificate {
  site: string
  fingerprint: string
  name: string
}

export const REMEMBERED_CERTIFICATES_MAX = 100
const SITE_MAX = 260
const FINGERPRINT_MAX = 200
const TEXT_MAX = 200

/** Electron names the server as "host:port" (not as an address): the site of the sheet, without the port of https. '' for anything else. */
export function certificateSiteOf(hostAndPort: string): string {
  const match = /^(\[[0-9a-fA-F:.]+\]|[^\s/\\?#@:[\]]+):(\d{1,5})$/.exec(hostAndPort)
  if (!match) return ''
  const host = match[1]!.toLowerCase()
  const site = Number(match[2]) === 443 ? host : `${host}:${match[2]}`
  return site.length <= SITE_MAX ? site : ''
}

/** A field as the sheet may show it: empty when the system gave none (`String(undefined)` would be read as a name). */
const textOf = (field: unknown): string => (typeof field === 'string' ? field.trim().slice(0, TEXT_MAX) : '')

/** The lines of the sheet: the certificates that can be chosen first, then the others, each once. */
export function certificateChoicesOf(certificates: readonly OfferedCertificate[], now: number): CertificateChoice[] {
  const seen = new Set<string>()
  const choices: CertificateChoice[] = []
  for (const certificate of certificates) {
    const { fingerprint, subjectName, issuerName, serialNumber, validStart, validExpiry } = certificate
    if (typeof fingerprint !== 'string' || fingerprint === '' || fingerprint.length > FINGERPRINT_MAX || seen.has(fingerprint)) continue
    seen.add(fingerprint)
    const state = validExpiry * 1000 < now ? 'expired' : validStart * 1000 > now ? 'early' : 'valid'
    // Only these fields: what Electron gives besides (the PEM, the chain) has nothing to do in the interface.
    choices.push({ fingerprint, subjectName: textOf(subjectName), issuerName: textOf(issuerName), serialNumber: textOf(serialNumber), validStart, validExpiry, state })
  }
  return [...choices.filter((c) => c.state === 'valid'), ...choices.filter((c) => c.state !== 'valid')]
}

/** The box « sans redemander » starts ticked when there is only one certificate to choose, unticked when there are several. */
export const remembersByDefault = (choices: readonly CertificateChoice[]): boolean => choices.filter((c) => c.state === 'valid').length === 1

/** « Continuer » of the sheet, read again in the main process: a certificate that was offered and is valid, else null. */
export function certificatePickOf(request: ClientCertRequest, fingerprint: unknown, remember: unknown): { choice: CertificateChoice; remember: boolean } | null {
  const choice = request.choices.find((c) => c.fingerprint === fingerprint && c.state === 'valid')
  return choice ? { choice, remember: request.canRemember && remember === true } : null
}

const isEntry = (raw: unknown): raw is RememberedCertificate => {
  if (typeof raw !== 'object' || raw === null) return false
  const { site, fingerprint, name } = raw as Record<string, unknown>
  return (
    typeof site === 'string' && site !== '' && site.length <= SITE_MAX &&
    typeof fingerprint === 'string' && fingerprint !== '' && fingerprint.length <= FINGERPRINT_MAX &&
    typeof name === 'string' && name.length <= TEXT_MAX
  )
}

/** The kept choices of a state file: well formed, one for each site, the last of the file winning. */
export function cleanRememberedCertificates(raw: unknown): RememberedCertificate[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(isEntry).reduce<RememberedCertificate[]>((list, entry) => withRememberedCertificate(list, entry), [])
}

/** The list with this choice, in the place of the one its site had; the oldest goes past the limit. An ill-formed one changes nothing. */
export function withRememberedCertificate(list: RememberedCertificate[], entry: unknown): RememberedCertificate[] {
  if (!isEntry(entry)) return list
  const { site, fingerprint, name } = entry
  return [...list.filter((known) => known.site !== site), { site, fingerprint, name }].slice(-REMEMBERED_CERTIFICATES_MAX)
}

export function withoutRememberedCertificate(list: RememberedCertificate[], site: string): RememberedCertificate[] {
  const next = list.filter((known) => known.site !== site)
  return next.length === list.length ? list : next
}

/** The certificate kept for a site, when it is offered and still valid (a card that is out, or an expired one, asks again). */
export function rememberedChoiceOf(list: readonly RememberedCertificate[], site: string, choices: readonly CertificateChoice[]): CertificateChoice | undefined {
  const kept = list.find((known) => known.site === site)
  return kept && choices.find((c) => c.fingerprint === kept.fingerprint && c.state === 'valid')
}
