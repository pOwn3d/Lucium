// « Bandeau de cookies » in the site panel: what happened to the banner of the page, in words (the colour is never alone), the choice for this
// site, and the way to see the banner and answer it oneself.

import { normalizeBlockHost, isBlockingExempt } from '@shared/blocker'
import { COOKIE_CHOICES, cookieChoiceFor, siteCookieChoiceOf, type CookieChoice } from '@shared/cookie-choice'
import { formatLocale, t } from '@shared/i18n'
import { api, useSnapshot } from './api'
import { cookieChoiceName } from './CookieBannerSettings'
import { Segmented } from './ui/controls'
import './cookie-banner.css'

export function CookieBannerPanel({ url, tabId, privateTab }: { url: string; tabId: string; privateTab: boolean }) {
  const snapshot = useSnapshot()
  const host = /^https?:/.test(url) ? normalizeBlockHost(url) : null
  if (!snapshot || host === null) return null
  const { settings } = snapshot.state
  // Blocking switched off for the site: nothing is done with its banner, and the row of the blocker already says so.
  if (isBlockingExempt(url, settings.blockExceptions)) return null
  const choice = cookieChoiceFor(settings, url)
  const own = siteCookieChoiceOf(settings.cookieBannerSites, url)
  const banner = snapshot.runtime.tabs[tabId]?.cookieBanner
  const time = banner ? new Date(banner.at).toLocaleTimeString(formatLocale('en-US'), { hour: '2-digit', minute: '2-digit' }) : ''
  const [state, title, detail] =
    banner?.state === 'refused'
      ? ['refused', t('cookie-banner.state-refused'), t('cookie-banner.detail-refused', { time })]
      : banner?.state === 'hidden'
        ? ['hidden', t('cookie-banner.state-hidden'), choice === 'refuse' ? t('cookie-banner.detail-no-button') : t('cookie-banner.detail-hidden')]
        : banner?.state === 'answered'
          ? ['none', t('cookie-banner.state-answered'), t('cookie-banner.detail-answered')]
          : choice === 'leave'
            ? ['none', t('cookie-banner.state-left'), t('cookie-banner.detail-left')]
            : ['none', t('cookie-banner.state-none'), null]
  return (
    <section className="cookie-panel" aria-label={t('cookie-banner.panel-title')}>
      <div className="cookie-panel-head">
        <strong>{t('cookie-banner.panel-title')}</strong>
        <span className={`cookie-panel-state ${state}`}>{title}</span>
      </div>
      {detail !== null && <p>{detail}</p>}
      {!privateTab && (
        <div className="cookie-panel-site">
          <span>{t('cookie-banner.for-site')}</span>
          <Segmented<CookieChoice>
            label={t('cookie-banner.choice-of', { site: host })}
            value={own ?? choice}
            options={COOKIE_CHOICES.map((value) => ({ value, label: value === 'refuse' ? t('cookie-banner.refuse-short') : cookieChoiceName(value), name: cookieChoiceName(value) }))}
            onChange={(value) => void api().dispatch({ type: 'cookies/site', site: host, choice: value, tabId })}
          />
        </div>
      )}
      {banner && choice !== 'leave' && (
        <button type="button" className="link-button" title={t('cookie-banner.show-hint')} onClick={() => api().showCookieBanner(tabId)}>
          {t('cookie-banner.show')}
        </button>
      )}
    </section>
  )
}
