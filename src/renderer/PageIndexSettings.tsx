// Settings › Vie privée › « Recherche dans les pages » (mockup Y05): the switch of the full-text index (off by default), the sites and the spaces left
// out, and what the index holds, with its erasure (asked again before, « Annuler » first). The index is on this computer only: page-index.ts.

import { useEffect, useState } from 'react'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { cleanSleepHosts } from '@shared/sleep'
import { t, tp } from '@shared/i18n'
import { api } from './api'
import { ConfirmActions } from './ConfirmActions'
import { FeatureSwitch } from './FeaturesSettings'
import { indexSummary } from './page-text-summary'
import { Group, Row } from './settings-parts'
import { Switch } from './ui/controls'

export function PageIndexSettings({ snapshot, update }: { snapshot: UiSnapshot; update: (patch: Partial<Settings>) => void }) {
  const { settings, spaces } = snapshot.state
  const [sites, setSites] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [draft, setDraft] = useState('')
  const hosts = settings.pageIndexExcludedHosts
  const off = settings.pageIndexOffSpaces
  const added = cleanSleepHosts([draft])[0]
  const add = () => {
    if (added === undefined) return
    update({ pageIndexExcludedHosts: cleanSleepHosts([...hosts, added]) })
    setDraft('')
  }
  return (
    <Group id="pageindex" title={t('page-text.recherche-dans-les-pages')} footnote={t('page-text.effacer-l-historique-efface-aussi')}>
      <FeatureSwitch id="page-content-index" snapshot={snapshot} update={update} />
      <Row settingKey="pageIndexExcludedHosts" label={t('page-text.ne-jamais-garder')} hint={t('page-text.ne-jamais-garder-aide')}>
        <button type="button" className="button" aria-expanded={sites} onClick={() => setSites(!sites)}>
          {t('page-text.sites-exclus')}
        </button>
      </Row>
      {sites && (
        <>
          {hosts.map((host) => (
            <Row key={host} label={<code>{host}</code>}>
              <button type="button" className="link-button" aria-label={t('settings.retirer-name', { name: host })} onClick={() => update({ pageIndexExcludedHosts: hosts.filter((one) => one !== host) })}>
                {t('settings.retirer')}
              </button>
            </Row>
          ))}
          <div className="pref-row pref-form">
            <input className="field" placeholder={t('settings.exemple-org')} aria-label={t('page-text.site-a-exclure')} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
            <button type="button" className="button" disabled={added === undefined} onClick={add}>
              {t('settings.ajouter')}
            </button>
          </div>
        </>
      )}
      <Row settingKey="pageIndexOffSpaces" label={t('page-text.espaces')} hint={t('page-text.espaces-aide')}>
        <button type="button" className="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
          {t('page-text.choisir')}
        </button>
      </Row>
      {choosing &&
        spaces.map((space) => (
          <Row key={space.id} label={space.name}>
            <Switch
              label={t('page-text.garder-pour-l-espace', { name: space.name })}
              checked={!off.includes(space.id)}
              onChange={(keep) => update({ pageIndexOffSpaces: keep ? off.filter((id) => id !== space.id) : [...off, space.id] })}
            />
          </Row>
        ))}
      <IndexRow enabled={settings.pageContentIndex} />
    </Group>
  )
}

/** « Index : 4 812 pages, 96 Mo » and « Effacer l’index… » (every index of every profile; the setting stays on, and it fills again as pages are read). */
function IndexRow({ enabled }: { enabled: boolean }) {
  const [stats, setStats] = useState<{ pages: number; bytes: number } | null>(null)
  const [asking, setAsking] = useState(false)
  const [outcome, setOutcome] = useState<'' | 'ok' | 'failed'>('')
  const read = () => api().pageIndexStats().then(setStats, (error: unknown) => console.warn('[page-index] the size of the index could not be read:', error))
  useEffect(() => void read(), [enabled])
  const clear = () => {
    setAsking(false)
    api()
      .clearPageIndex()
      .then(
        (erased) => {
          setOutcome(erased ? 'ok' : 'failed')
          return read()
        },
        (error: unknown) => {
          console.warn('[page-index] the index could not be erased:', error)
          setOutcome('failed')
        }
      )
  }
  const pages = stats?.pages ?? 0
  return (
    <>
      <Row label={t('page-text.index', { index: stats ? indexSummary(stats) : '' })} hint={t('page-text.index-aide')}>
        <button type="button" className="button" disabled={pages === 0} onClick={() => setAsking(true)}>
          {t('page-text.effacer-l-index')}
        </button>
        <span role="status" className="tk-status">{outcome === 'ok' ? t('privacy-extra-settings.index-efface') : outcome === 'failed' ? t('privacy-extra-settings.index-non-efface') : ''}</span>
      </Row>
      {asking && (
        // Asked again in the page: « Annuler » holds the focus, and Escape takes the question back without closing the window.
        <div
          className="pref-row pref-form"
          role="group"
          aria-label={t('page-text.effacer-l-index')}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            setAsking(false)
          }}
        >
          <span>{tp('page-text.confirmer-effacement', pages)}</span>
          <ConfirmActions cancelLabel={t('cmd.annuler')} confirmLabel={t('page-text.effacer')} confirmClass="page-index-erase" onCancel={() => setAsking(false)} onConfirm={clear} />
        </div>
      )}
    </>
  )
}
