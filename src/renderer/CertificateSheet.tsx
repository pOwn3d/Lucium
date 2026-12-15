import { useEffect, useState, type ReactNode } from 'react'
import { certificateNames, validityOf, type CertificateInfo, type CertificateReport } from '@shared/certificate-info'
import { certificateErrorReason, formatCertificateDate } from '@shared/certificate-text'
import { t } from '@shared/i18n'
import { api } from './api'
import { Banner, Sheet } from './ui/surfaces'
import { Button, IconButton, Tag } from './ui/controls'
import './certificate.css'

export type Reading = { state: 'reading' } | { state: 'failed' } | { state: 'read'; report: CertificateReport }

const NONE_TEXTS = {
  http: () => t('certificate-sheet.http'),
  local: () => t('certificate-sheet.local'),
  unavailable: () => t('certificate-sheet.indisponible')
} as const

/** One line of the certificate: a label, then its value as text (a certificate is written by the server: never markup). */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="cert-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/**
 * « Certificat » of the site panel: asks the main process for the certificate of the page on screen (`pageCertificate`: the interface names no address) and
 * hands it to the view. The fingerprint is copied by the main process (the clipboard of a window without the keyboard focus refuses a page).
 */
export function CertificateSheet() {
  const act = api()
  const [reading, setReading] = useState<Reading>({ state: 'reading' })
  const [said, setSaid] = useState<Said | null>(null)
  useEffect(() => {
    let current = true
    act.pageCertificate().then(
      (report) => current && setReading({ state: 'read', report }),
      (error: unknown) => {
        console.warn('[certificate] the certificate of the page could not be read:', error)
        if (current) setReading({ state: 'failed' })
      }
    )
    return () => {
      current = false
    }
  }, [act])
  const copy = (sha256: string) => {
    act.writeClipboardText(sha256).then(
      (ok) => setSaid(ok ? { text: t('certificate-sheet.empreinte-copiee'), failed: false } : { text: t('certificate-sheet.copie-impossible'), failed: true }),
      (error: unknown) => {
        console.warn('[certificate] the clipboard refused the fingerprint:', error)
        setSaid({ text: t('certificate-sheet.copie-impossible'), failed: true })
      }
    )
  }
  return <CertificateView reading={reading} said={said} now={Date.now()} onCopy={copy} onClose={() => act.closeOverlay()} />
}

export interface Said {
  text: string
  failed: boolean
}

/**
 * What the sheet says for a reading: who the certificate was issued to and by, from when to when, its serial number, algorithm and key, its SHA-256
 * fingerprint (copied with a button, and the one of each certificate of the chain), and, for a certificate that was refused or let through, the reason in
 * plain words. An address in http has none, and says so. Everything shown is text (a certificate is written by the server, never markup).
 */
export function CertificateView({ reading, said, now, onCopy, onClose }: { reading: Reading; said: Said | null; now: number; onCopy: (sha256: string) => void; onClose: () => void }) {
  const fingerprint = (sha256: string, name: string) => (
    <span className="cert-print">
      <code className="cert-hash">{sha256}</code>
      <IconButton icon="copy" label={t('certificate-sheet.copier-empreinte', { name })} onClick={() => onCopy(sha256)} />
    </span>
  )

  const close = onClose
  const report = reading.state === 'read' ? reading.report : null
  const invalid = report?.state === 'invalid'
  const info: CertificateInfo | null = report && report.state !== 'none' ? report.info : null
  const host = report && report.state !== 'none' ? report.host : ''
  const validity = info ? validityOf(info, now) : null

  return (
    <Sheet name="certificate" width={560} icon={invalid || (report?.state === 'none' && report.reason === 'http') ? 'warning' : 'lock'} gravity={invalid ? 'danger' : undefined} title={t('certificate-sheet.titre')} onCancel={close} actions={<Button variant="primary" autoFocus onClick={close}>{t('certificate-sheet.fermer')}</Button>}>
      <div className="cert-body">
        {reading.state === 'reading' && <p className="cert-note" role="status">{t('certificate-sheet.lecture')}</p>}
        {reading.state === 'failed' && <Banner gravity="danger">{t('certificate-sheet.echec-lecture')}</Banner>}
        {report?.state === 'none' && <Banner gravity={report.reason === 'http' ? 'attention' : 'info'}>{NONE_TEXTS[report.reason]()}</Banner>}
        {report?.state === 'valid' && <Banner gravity="succes">{t('certificate-sheet.valide', { site: host })}</Banner>}
        {report?.state === 'invalid' && (
          <Banner gravity="danger">
            <strong>{t('certificate-sheet.invalide', { site: host })}</strong>
            <span className="cert-reason">{certificateErrorReason(report.error)}</span>
          </Banner>
        )}
        {report?.state === 'invalid' && info === null && <p className="cert-note">{t('certificate-sheet.invalide-non-vu')}</p>}
        {info && (
          <dl className="cert-facts">
            <Fact label={t('certificate-sheet.emis-pour')}>
              <span className="cert-main">{info.commonName || certificateNames(info)[0] || '—'}</span>
              {info.organization !== '' && <span className="cert-sub">{info.organization}</span>}
            </Fact>
            {certificateNames(info).length > 0 && (
              <Fact label={t('certificate-sheet.noms')}>
                <ul className="cert-names">
                  {certificateNames(info).map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </Fact>
            )}
            <Fact label={t('certificate-sheet.emis-par')}>
              <span className="cert-main">{info.issuerName || info.issuerOrganization || '—'}</span>
              {info.issuerName !== '' && info.issuerOrganization !== '' && <span className="cert-sub">{info.issuerOrganization}</span>}
            </Fact>
            <Fact label={t('certificate-sheet.valide-du')}>{formatCertificateDate(info.validFrom)}{validity === 'not-yet' && <Tag tone="danger">{t('certificate-sheet.pas-encore-valide')}</Tag>}</Fact>
            <Fact label={t('certificate-sheet.valide-jusqu-au')}>{formatCertificateDate(info.validUntil)}{validity === 'expired' && <Tag tone="danger">{t('certificate-sheet.expire')}</Tag>}</Fact>
            {info.serialNumber !== '' && <Fact label={t('certificate-sheet.numero-de-serie')}><code className="cert-hash">{info.serialNumber}</code></Fact>}
            {info.signatureAlgorithm !== '' && <Fact label={t('certificate-sheet.algorithme')}>{info.signatureAlgorithm}</Fact>}
            {info.publicKey !== '' && <Fact label={t('certificate-sheet.cle-publique')}>{info.publicKey}</Fact>}
            <Fact label={t('certificate-sheet.empreinte')}>{fingerprint(info.sha256, info.commonName || host)}</Fact>
            {info.chain.length > 1 && (
              <Fact label={t('certificate-sheet.chaine')}>
                <ol className="cert-chain">
                  {info.chain.map((link, index) => (
                    <li key={link.sha256 + index}>
                      <span className="cert-main">{link.subject || link.issuer || '—'}</span>
                      {fingerprint(link.sha256, link.subject || link.issuer || String(index + 1))}
                    </li>
                  ))}
                </ol>
              </Fact>
            )}
          </dl>
        )}
        <p className={`cert-note${said?.failed ? ' failed' : ''}`} role="status" aria-live="polite">{said?.text ?? ''}</p>
      </div>
    </Sheet>
  )
}
