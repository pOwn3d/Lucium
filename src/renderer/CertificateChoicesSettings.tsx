import type { UiSnapshot } from '@shared/ipc'
import { t } from '@shared/i18n'
import { api } from './api'
import { actionName } from './action-name'
import { Group, Row } from './settings-parts'

/** Réglages › Vie privée et sécurité › Certificats: the choices « sans redemander », by site, and the manager of the system. */
export function CertificateChoicesSettings({ snapshot }: { snapshot: UiSnapshot }) {
  const kept = snapshot.state.clientCertificates
  return (
    <Group id="certificates" title={t('certificates.certificats')} footnote={t('certificates.les-choix-sans-redemander')}>
      {kept.length === 0 && <Row label={<span className="muted">{t('certificates.aucun-choix')}</span>} />}
      {kept.map(({ site, name }) => (
        <Row key={site} label={site} hint={name}>
          <button className="link-button" aria-label={actionName(t('certificates.oublier'), site)} onClick={() => void api().dispatch({ type: 'client-certificate/forget', site })}>
            {t('certificates.oublier')}
          </button>
        </Row>
      ))}
      {/* Linux keeps its certificates in an NSS base that has no manager to open. */}
      {snapshot.platform !== 'linux' && (
        <Row label={t('certificates.gestionnaire-du-systeme')}>
          <button className="link-button" onClick={() => api().openCertificateManager()}>
            {t('certificates.ouvrir')}
          </button>
        </Row>
      )}
    </Group>
  )
}
