// Settings › Vie privée et sécurité › Vérification de sécurité: what protects the browsing, read again from the settings, the list of extensions and the
// answers to the sites (shared/security-check.ts). Read-only: no line has a switch, and none writes a setting; the line says where to set it, and a line worth
// a look has « Régler… », which only opens that place.

import { useContext, useEffect, useState } from 'react'
import type { UiSnapshot } from '@shared/ipc'
import { CHECK_AREAS, checkTarget, checksToReview, securityCheck, securityCheckSummary, type CheckArea, type CheckRow, type CheckStatus } from '@shared/security-check'
import { settingsPath } from '@shared/settings-path'
import { getLanguage, t, tp, type MessageKey } from '@shared/i18n'
import { blockerIsOn } from '@shared/privacy-dashboard'
import { api } from './api'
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

const rowsOf = (snapshot: UiSnapshot) => securityCheck({ settings: snapshot.state.settings, sitePermissions: snapshot.state.sitePermissions, extensions: snapshot.extensions, engine: snapshot.engine, platform: snapshot.platform, updatesByStore: snapshot.updatesByStore })

/** How often the card reads the counters again while it is seen. */
const REFRESH_MS = 3000

/** What the blocker stopped since Lucium opened, kept in memory by the main process; null while it is off or not read yet. */
function useBlockedSinceLaunch(on: boolean): { ads: number; banners: number } | null {
  const [counts, setCounts] = useState<{ ads: number; banners: number } | null>(null)
  useEffect(() => {
    if (!on) return setCounts(null)
    let live = true
    const read = () => {
      if (document.hidden) return
      api()
        .sessionBlockedByKind()
        .then((kinds) => live && setCounts(kinds))
        // The window is closing or the application is locked: the card keeps what it said.
        .catch((error: unknown) => console.warn('[privacy] the counters since launch could not be read:', error))
    }
    read()
    const timer = setInterval(read, REFRESH_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [on])
  return counts
}

/**
 * The card at the head of « Vie privée et sécurité »: how many points are to be read again, and « Relire », which opens the subpage. It is the entry of
 * that subpage (`data-subpage-entry`: the way back gives it the focus again). Drawn on the page only: a search shows the lines of the check themselves.
 */
export function SecurityCard({ snapshot }: { snapshot: UiSnapshot }) {
  const pass = useContext(FoldPassContext)
  const { open } = useContext(SubpageContext)
  const counts = useBlockedSinceLaunch(pass === 'page' && blockerIsOn(snapshot.state.settings))
  if (pass !== 'page') return null
  const rows = rowsOf(snapshot)
  const count = checksToReview(rows)
  return (
    <div className="security-card" data-subpage-entry="securitycheck">
      <span className="security-card-glyph" aria-hidden="true">
        <Icon name="shield-check" />
      </span>
      <div className="security-card-text">
        <h3 className="security-card-title">{t(counts ? 'security-check.card-since-launch' : 'security-check.title')}</h3>
        <div className="security-card-hint">
          {counts ? t('security-check.card-blocked', { ads: counts.ads.toLocaleString(getLanguage()), banners: counts.banners.toLocaleString(getLanguage()) }) : t('security-check.card-hint')}
        </div>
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
              </Row>
            ))}
          </Group>
        )
      })}
    </>
  )
}
