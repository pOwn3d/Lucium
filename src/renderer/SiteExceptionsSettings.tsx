// Settings › Vie privée et sécurité › Exceptions par site: one field adds a site, a menu says which protection is lifted there, and only the kinds
// that hold a site are listed, each with its note. The seven lists stay seven settings (shared/settings-subpages.ts): only their drawing is shared.

import { useContext, useId, useState } from 'react'
import { checkBlockException } from '@shared/blocker'
import { t, type MessageKey } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { fieldError } from './field-error'
import { SearchingContext } from './settings-context'
import { Group, Subpage } from './settings-parts'
import { Select } from './ui/Select'

interface ExceptionKind {
  key: 'blockExceptions' | 'popupExceptions' | 'fingerprintExceptions' | 'thirdPartyCookieExceptions' | 'unwrapExceptions' | 'safeBrowsingExceptions' | 'httpsOnlyExceptions'
  /** What the exception does, in the menu and in the name of « Retirer ». */
  name: MessageKey
  /** The title of its group. */
  title: MessageKey
  note: MessageKey
}

/** In the order of the menu; the first is the one the field starts with. */
export const EXCEPTION_KINDS: readonly ExceptionKind[] = [
  { key: 'blockExceptions', name: 'site-exceptions.blocage', title: 'blocking-settings.sites-sans-blocage', note: 'blocking-settings.sur-ces-sites-rien-n-est-bloque-ni-masque' },
  { key: 'popupExceptions', name: 'site-exceptions.fenetres', title: 'blocking-settings.fenetres-autorisees', note: 'blocking-settings.ces-sites-peuvent-ouvrir-une-fenetre' },
  { key: 'fingerprintExceptions', name: 'site-exceptions.empreinte', title: 'guard-settings.sites-sans-protection-contre-l-empreinte', note: 'guard-settings.un-site-de-la-liste-couvre-aussi-ses-sous-domaines' },
  { key: 'thirdPartyCookieExceptions', name: 'site-exceptions.cookies-tiers', title: 'privacy-settings.sites-ou-les-cookies-tiers-sont-acceptes', note: 'privacy-settings.un-site-de-la-liste-couvre-aussi-ses-sous' },
  { key: 'unwrapExceptions', name: 'site-exceptions.liens', title: 'privacy-settings.sites-dont-les-liens-restent-tels-quels', note: 'privacy-settings.un-site-de-la-liste-couvre-aussi-ses-sous' },
  { key: 'safeBrowsingExceptions', name: 'site-exceptions.navigation-sure', title: 'privacy-settings.sites-ou-la-navigation-sure-ne-previent-pas', note: 'privacy-settings.un-site-de-la-liste-couvre-aussi-ses-sous' },
  { key: 'httpsOnlyExceptions', name: 'site-exceptions.http', title: 'privacy-settings.sites-autorises-en-http', note: 'privacy-settings.https-seul-liste-note' }
]

export function SiteExceptionsSettings({ snapshot, update }: { snapshot: UiSnapshot; update: (patch: Partial<Settings>) => void }) {
  const { settings } = snapshot.state
  const { searching } = useContext(SearchingContext)
  const [draft, setDraft] = useState('')
  const [chosen, setChosen] = useState<ExceptionKind['key']>('blockExceptions')
  // The limit of 200 sites holds for each kind (`BLOCK_EXCEPTIONS_MAX`, the same number for the seven lists).
  const verdict = draft.trim() === '' ? null : checkBlockException(draft, settings[chosen])
  const error = fieldError(useId(), verdict !== null && 'error' in verdict)
  const add = (): void => {
    if (!verdict || !('host' in verdict)) return
    update({ [chosen]: [...settings[chosen], verdict.host] })
    setDraft('')
  }
  const empty = (
    <div className="pref-row pref-message" role="status">
      {t('settings.aucun-site')}
    </div>
  )
  const row = ({ key, name }: ExceptionKind, host: string) => (
    <div key={`${key} ${host}`} className="pref-row" data-setting={key}>
      <div className="pref-label">
        <code>{host}</code>
      </div>
      <div className="pref-control">
        <button className="link-button remove" onClick={() => update({ [key]: settings[key].filter((h) => h !== host) })} aria-label={t('site-exceptions.retirer', { site: host, exception: t(name) })}>
          {t('settings.retirer')}
        </button>
      </div>
    </div>
  )
  const group = (one: ExceptionKind) => (
    <Group key={one.key} title={t(one.title)} keys={[one.key]} footnote={t(one.note)}>
      {settings[one.key].length === 0 ? empty : settings[one.key].map((host) => row(one, host))}
    </Group>
  )
  // A search, and « Réglages modifiés », show each kind whether it holds a site or not. The field stays on the subpage: its menu names every kind, and
  // would answer to the words of all of them.
  if (searching) return <Subpage id="exceptions">{EXCEPTION_KINDS.map(group)}</Subpage>
  const held = EXCEPTION_KINDS.filter((one) => settings[one.key].length > 0)
  // A link to a kind that holds nothing leads to the field.
  const unheld = EXCEPTION_KINDS.filter((one) => settings[one.key].length === 0).map((one) => one.key)
  return (
    <Subpage id="exceptions">
      <Group title={t('site-exceptions.ajouter-une-exception')} keys={unheld}>
        <>
          <div className="pref-row pref-form">
            <input
              className="field"
              placeholder={t('site-exceptions.exemple')}
              aria-label={t('site-exceptions.ajouter-un-site')}
              {...error.field}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
            />
            <Select
              className="pop exception-kind"
              label={t('site-exceptions.exception')}
              value={chosen}
              options={EXCEPTION_KINDS.map((one) => ({ value: one.key, label: t(one.name) }))}
              onChange={setChosen}
            />
            <button className="button" disabled={!verdict || 'error' in verdict} onClick={add}>
              {t('settings.ajouter')}
            </button>
          </div>
          {verdict && 'error' in verdict && (
            <div className="pref-row pref-message pref-error" {...error.message}>
              {verdict.error}
            </div>
          )}
        </>
      </Group>
      {held.map(group)}
    </Subpage>
  )
}
