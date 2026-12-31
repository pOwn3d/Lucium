import { useState } from 'react'
import { remembersByDefault, type CertificateChoice, type ClientCertRequest } from '@shared/client-certificate'
import { formatCertificateDate } from '@shared/certificate-text'
import { t } from '@shared/i18n'
import { api } from './api'
import { Sheet } from './ui/surfaces'
import { Button } from './ui/controls'
import './clientcert.css'

/** Electron gives the dates of a certificate in seconds, a date is written from milliseconds. */
const dateOf = (seconds: number): string => formatCertificateDate(seconds * 1000)

/** Who issued the certificate and until when it holds: what tells two certificates of the same name apart. */
function summaryOf(choice: CertificateChoice): string {
  // An issuer may carry no name at all: a sentence without it, never « émis par » followed by nothing.
  const issuer = choice.issuerName ? t('certificates.emis-par', { issuer: choice.issuerName }) : t('certificates.emetteur-inconnu')
  if (choice.state === 'early') return `${issuer} · ${t('certificates.valable-a-partir-du', { date: dateOf(choice.validStart) })}`
  const key = choice.state === 'expired' ? 'certificates.expire-le-passe' : 'certificates.expire-le'
  return `${issuer} · ${t(key, { date: dateOf(choice.validExpiry) })}`
}

/**
 * « {site} demande un certificat »: the certificates of the system that the server accepts, the box « sans redemander » (absent in a private tab and
 * a container), and the two answers. Escape is « Ne pas envoyer », and the sheet opens with the focus on that button: a Return or a space typed as
 * it appears sends nothing, presenting a certificate says who the user is.
 */
export function ClientCertificateSheet({ request }: { request: ClientCertRequest }) {
  const act = api()
  const usable = request.choices.filter((choice) => choice.state === 'valid')
  const [picked, setPicked] = useState(usable[0]?.fingerprint ?? '')
  const [remember, setRemember] = useState(remembersByDefault(request.choices))
  const [details, setDetails] = useState(false)
  const shown = request.choices.find((choice) => choice.fingerprint === picked)
  const refuse = () => act.answerClientCertificate(request.id, null, false)
  return (
    <Sheet
      width={460}
      name="clientcert"
      icon="key"
      title={t('certificates.titre-de-la-feuille', { site: request.site })}
      onCancel={refuse}
      footStart={shown && <Button expanded={details} onClick={() => setDetails(!details)}>{t('certificates.voir-le-certificat')}</Button>}
      actions={
        <>
          <Button autoFocus onClick={refuse}>
            {t('certificates.ne-pas-envoyer')}
          </Button>
          <Button variant="primary" disabled={!shown} onClick={() => shown && act.answerClientCertificate(request.id, shown.fingerprint, request.canRemember && remember)}>
            {t('certificates.continuer')}
          </Button>
        </>
      }
    >
      <div className="clientcert-body">
        <p className="clientcert-lead">{t('certificates.il-sert-a-vous-identifier')}</p>
        <ul className="clientcert-list" role="radiogroup" aria-label={t('certificates.certificats')}>
          {request.choices.map((choice) => (
            <li key={choice.fingerprint}>
              <label className={choice.state === 'valid' ? 'clientcert-choice' : 'clientcert-choice unusable'}>
                <input type="radio" name="clientcert" checked={choice.fingerprint === picked} disabled={choice.state !== 'valid'} onChange={() => setPicked(choice.fingerprint)} />
                <span>
                  {/* Written by the certificate: text, never markup. */}
                  <span className="clientcert-name">{choice.subjectName}</span>
                  <span className="clientcert-sub">{summaryOf(choice)}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        {details && shown && (
          <dl className="clientcert-facts">
            <dt>{t('certificates.numero-de-serie')}</dt>
            <dd>{shown.serialNumber}</dd>
            <dt>{t('certificates.empreinte')}</dt>
            <dd>{shown.fingerprint}</dd>
          </dl>
        )}
        {request.canRemember && (
          <>
            <label className="clientcert-remember">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              {t('certificates.utiliser-sans-redemander')}
            </label>
            <p className="clientcert-remember-note">{t('certificates.vaut-pour-tous-les-profils')}</p>
          </>
        )}
      </div>
    </Sheet>
  )
}
