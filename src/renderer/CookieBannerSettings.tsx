// « Bandeaux de cookies » in Vie privée et blocage: the three choices, the sites with a choice of their own, and how fresh the lists that hide
// the banners are.

import { useState } from 'react'
import { COOKIE_CHOICES, cookieChoicePatch, generalCookieChoice, type CookieChoice } from '@shared/cookie-choice'
import { FILTER_LISTS, type BlockingStatus } from '@shared/filter-lists'
import { formatLocale, t, tp } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { api } from './api'
import { Row } from './settings-parts'
import { Segmented } from './ui/controls'
import { Select } from './ui/Select'
import './cookie-banner.css'

export const cookieChoiceName = (choice: CookieChoice): string => (choice === 'refuse' ? t('cookie-banner.refuse') : choice === 'hide' ? t('cookie-banner.hide') : t('cookie-banner.leave'))

const choiceHint = (choice: CookieChoice): string => (choice === 'refuse' ? t('cookie-banner.refuse-hint') : choice === 'hide' ? t('cookie-banner.hide-hint') : t('cookie-banner.leave-hint'))

/** When the banner lists were last looked at, or that the built-in list stands in. */
function listsLine(status: BlockingStatus | undefined): string {
  const ids = new Set(FILTER_LISTS.filter((list) => list.category === 'cookies').map((list) => list.id))
  const checked = Math.max(0, ...(status?.lists ?? []).filter((list) => ids.has(list.id)).map((list) => list.updatedAt ?? 0))
  return checked === 0 ? t('cookie-banner.lists-built-in') : t('cookie-banner.lists-checked', { date: new Date(checked).toLocaleString(formatLocale('en-US'), { dateStyle: 'medium', timeStyle: 'short' }) })
}

export function CookieBannerSettings({ snapshot, update }: { snapshot: UiSnapshot; update: (patch: Partial<Settings>) => void }) {
  const { settings } = snapshot.state
  const choice = generalCookieChoice(settings)
  const sites = Object.entries(settings.cookieBannerSites).sort(([a], [b]) => a.localeCompare(b))
  const [editing, setEditing] = useState(false)
  return (
    <>
      <Row settingKey="blockCookieBanners" changeKeys={['blockCookieBanners', 'refuseCookieBanners']} label={t('cookie-banner.ask')} hint={choiceHint(choice)} more={[t('cookie-banner.ask-hint'), t('cookie-banner.more')]}>
        <Segmented<CookieChoice> label={t('cookie-banner.title')} value={choice} options={COOKIE_CHOICES.map((value) => ({ value, label: cookieChoiceName(value) }))} onChange={(value) => update(cookieChoicePatch(value))} />
      </Row>
      <Row label={t('cookie-banner.sites')} hint={sites.length === 0 ? t('cookie-banner.sites-none') : tp('cookie-banner.sites-count', sites.length)}>
        {sites.length > 0 && (
          <button type="button" className="link-button" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            {editing ? t('cookie-banner.done') : t('cookie-banner.edit')}
          </button>
        )}
      </Row>
      {editing &&
        sites.map(([site, own]) => (
          <div key={site} className="pref-row cookie-site">
            <div className="pref-label">{site}</div>
            <div className="pref-control">
              <Select<CookieChoice>
                className="pop"
                label={t('cookie-banner.choice-of', { site })}
                value={own}
                options={COOKIE_CHOICES.map((value) => ({ value, label: cookieChoiceName(value) }))}
                onChange={(next) => void api().dispatch({ type: 'cookies/site', site, choice: next })}
              />
              <button type="button" className="link-button" aria-label={t('cookie-banner.remove-site', { site })} onClick={() => void api().dispatch({ type: 'cookies/site', site, choice: null })}>
                {t('cookie-banner.remove')}
              </button>
            </div>
          </div>
        ))}
      <Row label={t('cookie-banner.lists')} hint={listsLine(snapshot.blocking)} />
    </>
  )
}
