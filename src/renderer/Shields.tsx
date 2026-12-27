// The blocker's row in the settings of the site control center: its switch for the site on screen, what it has blocked on this
// tab, and the reload that makes a change reach the page. Kept out of Panels.tsx; the toolbar carries nothing of it.

import { useEffect, useState } from 'react'
import { NO_BLOCKED_REPORT, type BlockedHost, type BlockedReport } from '@shared/blocked-hosts'
import { blockerIsOn, isBlockingExempt, normalizeBlockHost, siteBlockModeOf } from '@shared/blocker'
import { blockedLabel } from '@shared/filter-lists'
import type { BlockMode } from '@shared/model'
import { bypassExceptionsWith, bypassRowOf } from '@shared/redirect-bypass'
import { api, useSnapshot } from './api'
import { Select } from './ui/Select'
import './shields.css'

const COUNT_REFRESH_MS = 1000

export function Shields({ url, tabId }: { url: string; tabId: string }) {
  const snapshot = useSnapshot()
  const [count, setCount] = useState(0)
  // Which hosts were blocked: the list is shown once asked for. It is read with the counter, as a page that blocked nothing may still have a report of its site.
  const [detailOpen, setDetailOpen] = useState(false)
  const [report, setReport] = useState<BlockedReport>(NO_BLOCKED_REPORT)
  // The page only follows after a reload: remember that the switch was used while this panel was open.
  const [changed, setChanged] = useState(false)
  const act = api()
  const settings = snapshot?.state.settings
  // The switch of the site also turns the fingerprint protection off for the site: it is there while one of the three protections is on.
  const blocking = settings ? blockerIsOn(settings) : false
  const on = blocking || (settings?.reduceFingerprint ?? false)

  useEffect(() => {
    if (!on) return
    let live = true
    const refresh = () => {
      void act.blockedCount(tabId).then((n) => live && setCount(n))
      void act.blockedHosts(tabId).then((next) => live && setReport((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next)))
    }
    refresh()
    const timer = setInterval(refresh, COUNT_REFRESH_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [on, tabId, act])

  const host = /^https?:/.test(url) ? normalizeBlockHost(url) : null
  if (!settings || !host) return null
  // The list of exceptions is kept on disk: a private tab has no switch for it.
  if (on && snapshot?.state.tabs.some((t) => t.id === tabId && t.private === true)) return null
  const active = !isBlockingExempt(url, settings.blockExceptions)

  const toggle = () => {
    void act.dispatch({ type: 'blocking/exempt-site', site: host, exempt: active, tabId })
    setChanged(true)
  }

  // The mode of the site: its own choice (or the one of a parent domain it follows), else the general mode. Changing it takes a reload too.
  const siteMode = siteBlockModeOf(settings.blockModeSites, url)
  const changeMode = (value: string) => {
    void act.dispatch({ type: 'blocking/site-mode', site: host, mode: value === 'general' ? null : (value as BlockMode), tabId })
    setChanged(true)
  }

  // The links of this site: unwrapped (tracking redirects, AMP), or left as they are. Shown only while the option is on.
  const bypass = bypassRowOf(url, settings)
  const toggleBypass = () => {
    if (!bypass) return
    void act.dispatch({ type: 'settings/update', patch: { unwrapExceptions: bypassExceptionsWith(settings.unwrapExceptions, bypass.host, bypass.active) } })
  }

  return (
    <>
      {bypass && (
        <button className="scc-setting shields-row" role="switch" aria-checked={bypass.active} onClick={toggleBypass}>
          <span className={`scc-badge ${bypass.active ? 'on' : ''}`}>
            <LinkIcon />
          </span>
          <span className="scc-setting-text">
            <strong>{t('shields.liens-de-suivi-et-amp')}</strong>
            <span>{bypass.active ? t('shields.adresses-finales-ouvertes-pour-ce-site') : t('shields.liens-laisses-tels-quels-pour-ce-site')}</span>
          </span>
          <span className={`shields-switch ${bypass.active ? 'on' : ''}`} aria-hidden="true" />
        </button>
      )}
      {on ? (
        <button className="scc-setting shields-row" role="switch" aria-checked={active} onClick={toggle}>
          <span className={`scc-badge ${active ? 'on' : ''}`}>
            <ShieldIcon />
          </span>
          <span className="scc-setting-text">
            <strong>{t('shields.blocage-pour-ce-site')}</strong>
            <span>{!active ? t('site-panel.desactive-pour-ce-site') : blocking ? blockedLabel(count) : t('shields.empreinte-numerique-reduite')}</span>
          </span>
          <span className={`shields-switch ${active ? 'on' : ''}`} aria-hidden="true" />
        </button>
      ) : (
        <button className="scc-setting shields-row" onClick={() => act.openOverlay({ panel: 'settings', pane: 'protection' })}>
          <span className="scc-badge">
            <ShieldIcon />
          </span>
          <span className="scc-setting-text">
            <strong>{t('shields.blocage-desactive')}</strong>
            <span>{t('shields.activer-dans-les-reglages')}</span>
          </span>
        </button>
      )}
      {/* Which hosts were blocked, on this page and on its site: in memory in the main process, never in a private tab. */}
      {blocking && active && (count > 0 || report.site.length > 0) && (
        <div className="shields-detail">
          <button type="button" className="shields-blocked" aria-expanded={detailOpen} onClick={() => setDetailOpen(!detailOpen)}>
            <span>{t('shields.sites-bloques')}</span>
            {/* The hosts of this page; a page that blocked nothing still opens the report of its site. */}
            <span className="shields-blocked-count">{report.page.length || report.site.length}</span>
            <SizedIcon name="chevron-right" size={12} />
          </button>
          {detailOpen && <BlockedHostsList hosts={report.page} />}
          {detailOpen && <SiteBlockedHosts hosts={report.site} />}
        </div>
      )}
      {/* The mode only judges the requests of a site that is blocked: it is offered only then. */}
      {blocking && active && (
        // A div, not a label: a click on a row of the list would bubble to a label and press the button again, which reopens the list.
        <div className="shields-mode">
          <span id="shields-mode-label">{t('shields.mode-pour-ce-site')}</span>
          <Select<string>
            labelledBy="shields-mode-label"
            value={siteMode ?? 'general'}
            onChange={changeMode}
            options={[
              { value: 'general', label: t('shields.mode-general') },
              { value: 'standard', label: t('blocking-settings.standard') },
              { value: 'strict', label: t('blocking-settings.strict') }
            ]}
          />
        </div>
      )}
      {changed && on && (
        <div className="shields-note" role="status">
          <span>{t('shields.rechargez-la-page-pour-appliquer-ce-changement')}</span>
          <button
            className="link-button"
            onClick={() => {
              act.nav('reload')
              act.closeOverlay()
            }}
          >
            {t('shields.recharger')}
          </button>
        </div>
      )}
    </>
  )
}

function LinkIcon() {
  return (
    <Icon name="link" />
  )
}

/** The hosts blocked on the page, one line each with the number of requests (the host as text: it is a page's own word, never markup). */
export function BlockedHostsList({ hosts }: { hosts: readonly BlockedHost[] }) {
  return (
    <ul>
      {hosts.length === 0 && <li className="muted">{t('shields.aucun-detail-pour-cette-page')}</li>}
      {hosts.map((entry) => (
        <li key={entry.host}>
          <span className="shields-host">{entry.host}</span>
          <span className="muted">{tp('shields.host-requetes', entry.count)}</span>
        </li>
      ))}
    </ul>
  )
}

/** The report of the site since Lucium started; nothing while it has none. */
export function SiteBlockedHosts({ hosts }: { hosts: readonly BlockedHost[] }) {
  if (hosts.length === 0) return null
  return (
    <>
      <p className="muted">{t('shields.depuis-l-ouverture-sur-ce-site')}</p>
      <BlockedHostsList hosts={hosts} />
    </>
  )
}

function ShieldIcon() {
  return (
    <Icon name="shield" />
  )
}

import { t, tp } from '@shared/i18n'
import { Icon } from './ui/Icon'
import { SizedIcon } from './ui/SizedIcon'