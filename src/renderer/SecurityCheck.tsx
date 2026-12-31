// Settings › Vie privée et sécurité › Vérification de sécurité: what protects the browsing, read again from the settings, the list of extensions and the
// answers to the sites (shared/security-check.ts). Read-only: no line has a switch, and none writes a setting; the line says where to set it, and a line worth
// a look has « Régler… », which only opens that place.

import { useContext, useState } from 'react'
import type { UiSnapshot } from '@shared/ipc'
import { CHECK_AREAS, checkTarget, checksToReview, securityCheck, securityCheckSummary, type CheckArea, type CheckRow, type CheckStatus } from '@shared/security-check'
import { settingsPath } from '@shared/settings-path'
import { t, tp, type MessageKey } from '@shared/i18n'
import { api } from './api'
import { activeProtectionsText } from '@shared/privacy-dashboard'
import { FoldPassContext, SearchingContext, SubpageContext } from './settings-context'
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

const rowsOf = (snapshot: UiSnapshot) => securityCheck({ settings: snapshot.state.settings, sitePermissions: snapshot.state.sitePermissions, extensions: snapshot.extensions, engine: snapshot.engine, platform: snapshot.platform, updatesByStore: snapshot.updatesByStore, updatesByHand: snapshot.updatesByHand, cookiesWithoutKeyring: snapshot.cookiesWithoutKeyring })

/**
 * The card at the head of « Vie privée et sécurité »: the protections that are on (no figure), how many points are to be read again, and « Relire », which opens the subpage. It is the entry of
 * that subpage (`data-subpage-entry`: the way back gives it the focus again). Drawn on the page only: a search shows the lines of the check themselves.
 */
export function SecurityCard({ snapshot }: { snapshot: UiSnapshot }) {
  const pass = useContext(FoldPassContext)
  const { open } = useContext(SubpageContext)
  if (pass !== 'page') return null
  const rows = rowsOf(snapshot)
  const count = checksToReview(rows)
  return (
    <div className="security-card" data-subpage-entry="securitycheck">
      <span className="security-card-glyph" aria-hidden="true">
        <Icon name="shield-check" />
      </span>
      <div className="security-card-text">
        <h3 className="security-card-title">{t('security-check.card-active')}</h3>
        <div className="security-card-hint">{activeProtectionsText(snapshot.state.settings)}</div>
      </div>
      {/* The button carries the number: the pill keeps the alert without saying it a second time. */}
      <StatusPill status={count === 0 ? 'good' : 'check'}>{count === 0 ? securityCheckSummary(rows) : t('security-check.status-check')}</StatusPill>
      <button type="button" className={count === 0 ? 'button' : 'button primary'} aria-label={count === 0 ? t('security-check.card-open') : undefined} onClick={() => open('securitycheck')}>
        {count === 0 ? t('security-check.card-button') : tp('security-check.card-review', count)}
      </button>
    </div>
  )
}

/** « Régler… » of a line worth a look: it opens the place of its setting, and writes nothing. */
export function FixButton({ line, jump }: { line: CheckRow; jump: (target: NonNullable<ReturnType<typeof checkTarget>>) => void }) {
  const target = line.status === 'check' ? checkTarget(line) : null
  if (!target) return null
  return (
    <button type="button" className="button" aria-label={t('security-check.fix-name', { line: line.text })} onClick={() => jump(target)}>
      {t('security-check.fix')}
    </button>
  )
}

/** « Rechercher les mises à jour » of the engine line: the same look as the About window, whose answer is a box of the system. */
export function CheckUpdatesButton() {
  const [checking, setChecking] = useState(false)
  const check = () => {
    setChecking(true)
    api()
      .aboutCheckUpdates()
      .catch((error: unknown) => console.warn('[about] the update check of the security check failed:', error))
      .finally(() => setChecking(false))
  }
  return (
    <button type="button" className="button" disabled={checking} onClick={check}>
      {checking ? t('about-window.recherche') : t('about-window.rechercher-les-mises-a-jour')}
    </button>
  )
}

/** The lines of the check as the page draws them, area by area. */
export function SecurityCheck({ snapshot }: { snapshot: UiSnapshot }) {
  const rows = rowsOf(snapshot)
  const { jump } = useContext(SearchingContext)
  return (
    <>
      {CHECK_AREAS.map((area) => {
        const lines = rows.filter((row) => row.area === area)
        return (
          <Group key={area} id={`securitycheck-${area}`} title={t(AREA_TITLES[area])}>
            {lines.map((line) => (
              <Row key={line.id} label={line.text} hint={line.where ? t('security-check.where', { path: settingsPath(line.where) }) : undefined}>
                <StatusPill status={line.status}>{t(STATUS_WORDS[line.status])}</StatusPill>
                <FixButton line={line} jump={jump} />
                {line.action === 'checkUpdates' && <CheckUpdatesButton />}
              </Row>
            ))}
          </Group>
        )
      })}
    </>
  )
}
