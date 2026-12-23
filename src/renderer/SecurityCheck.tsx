// Settings › Vie privée et sécurité › Vérification de sécurité: what protects the browsing, read again from the settings, the list of extensions and the
// answers to the sites (shared/security-check.ts). Read-only: no line has a switch, and none writes a setting; the line says where to set it.

import { useContext } from 'react'
import type { UiSnapshot } from '@shared/ipc'
import { CHECK_AREAS, checksToReview, securityCheck, securityCheckSummary, type CheckArea, type CheckStatus } from '@shared/security-check'
import { settingsPath } from '@shared/settings-path'
import { t, type MessageKey } from '@shared/i18n'
import { FoldPassContext, SubpageContext } from './settings-context'
import { Group, Row } from './settings-parts'
import { Icon } from './ui/Icon'
import './insight.css'

const AREA_TITLES: Record<CheckArea, MessageKey> = {
  extensions: 'security-check.area-extensions',
  permissions: 'security-check.area-permissions',
  protection: 'security-check.area-protection',
  updates: 'security-check.area-updates',
  vault: 'security-check.area-vault'
}

const STATUS_WORDS: Record<CheckStatus, MessageKey> = {
  good: 'security-check.status-good',
  check: 'security-check.status-check',
  info: 'security-check.status-info'
}

const STATUS_ICONS: Record<CheckStatus, string> = { good: 'check', check: 'warning', info: 'info' }

/** A state in a pill: a pictogram and a word, never the colour alone. */
function StatusPill({ status, children }: { status: CheckStatus; children: string }) {
  return (
    <span className={`check-status ${status}`}>
      <Icon name={STATUS_ICONS[status]} />
      {children}
    </span>
  )
}

const rowsOf = (snapshot: UiSnapshot) => securityCheck({ settings: snapshot.state.settings, sitePermissions: snapshot.state.sitePermissions, extensions: snapshot.extensions, engine: snapshot.engine, platform: snapshot.platform, updatesByStore: snapshot.updatesByStore })

/**
 * The card at the head of « Vie privée et sécurité »: how many points are to be read again, and « Relire », which opens the subpage. It is the entry of
 * that subpage (`data-subpage-entry`: the way back gives it the focus again). Drawn on the page only: a search shows the lines of the check themselves.
 */
export function SecurityCard({ snapshot }: { snapshot: UiSnapshot }) {
  const pass = useContext(FoldPassContext)
  const { open } = useContext(SubpageContext)
  if (pass !== 'page') return null
  const rows = rowsOf(snapshot)
  return (
    <div className="security-card" data-subpage-entry="securitycheck">
      <span className="security-card-glyph" aria-hidden="true">
        <Icon name="shield-check" />
      </span>
      <div className="security-card-text">
        <h3 className="security-card-title">{t('security-check.title')}</h3>
        <div className="security-card-hint">{t('security-check.card-hint')}</div>
      </div>
      <StatusPill status={checksToReview(rows) === 0 ? 'good' : 'check'}>{securityCheckSummary(rows)}</StatusPill>
      <button type="button" className="button" aria-label={t('security-check.card-open')} onClick={() => open('securitycheck')}>
        {t('security-check.card-button')}
      </button>
    </div>
  )
}

/** The lines of the check as the page draws them, area by area. */
export function SecurityCheck({ snapshot }: { snapshot: UiSnapshot }) {
  const rows = rowsOf(snapshot)
  return (
    <>
      {CHECK_AREAS.map((area) => {
        const lines = rows.filter((row) => row.area === area)
        return (
          <Group key={area} id={`securitycheck-${area}`} title={t(AREA_TITLES[area])}>
            {lines.map((line) => (
              <Row key={line.id} label={line.text} hint={line.where ? t('security-check.where', { path: settingsPath(line.where) }) : undefined}>
                <StatusPill status={line.status}>{t(STATUS_WORDS[line.status])}</StatusPill>
              </Row>
            ))}
          </Group>
        )
      })}
    </>
  )
}
