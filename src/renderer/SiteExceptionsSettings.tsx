// Settings › Vie privée et sécurité › Exceptions par site: one field adds a site, a menu says which protection is lifted there, and one list shows every
// exception. The seven lists stay seven settings (shared/settings-subpages.ts): only their drawing is shared.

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
  /** What the exception does, in the menu and under each site of the list. */
  name: MessageKey
  /** The list as a search names it. */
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
  const kind = EXCEPTION_KINDS.find((one) => one.key === chosen)!
  // The limit of 200 sites holds for each kind (`BLOCK_EXCEPTIONS_MAX`, the same number for the seven lists).
  const verdict = draft.trim() === '' ? null : checkBlockException(draft, settings[chosen])
  const error = fieldError(useId(), verdict !== null && 'error' in verdict)
  const noteId = useId()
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
        <div className="pref-hint">{t(name)}</div>
      </div>
      <div className="pref-control">
        <button className="link-button remove" onClick={() => update({ [key]: settings[key].filter((h) => h !== host) })} aria-label={t('site-exceptions.retirer', { site: host, exception: t(name) })}>
          {t('settings.retirer')}
        </button>
      </div>
    </div>
  )
  // A search, and « Réglages modifiés », show each kind under its own name, whether it holds a site or not. The field stays on the subpage: its menu
  // names every kind, and would answer to the words of all of them.
  if (searching)
    return (
      <Subpage id="exceptions">
        {EXCEPTION_KINDS.map((one) => (
          <Group key={one.key} title={t(one.title)} keys={[one.key]}>
            {settings[one.key].length === 0 ? empty : settings[one.key].map((host) => row(one, host))}
          </Group>
        ))}
      </Subpage>
    )
  // By site, so that the exceptions of one site stand together.
  const listed = EXCEPTION_KINDS.flatMap((one) => settings[one.key].map((host) => ({ one, host }))).sort((a, b) => a.host.localeCompare(b.host))
  return (
    <Subpage id="exceptions">
      <Group title={t('settings.sub-exceptions')} keys={EXCEPTION_KINDS.map((one) => one.key)}>
        <>
          <div className="pref-row pref-form">
            <input
              className="field"
              placeholder={t('settings.exemple-org')}
              aria-label={t('site-exceptions.ajouter-un-site')}
              {...error.field}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
            />
            <Select
              className="pop exception-kind"
              label={t('site-exceptions.exception')}
              describedBy={noteId}
              value={chosen}
              options={EXCEPTION_KINDS.map((one) => ({ value: one.key, label: t(one.name) }))}
              onChange={setChosen}
            />
            <button className="button" disabled={!verdict || 'error' in verdict} onClick={add}>
              {t('settings.ajouter')}
            </button>
            <div className="pref-hint exception-note" id={noteId}>
              {t(kind.note)}
            </div>
          </div>
          {verdict && 'error' in verdict && (
            <div className="pref-row pref-message pref-error" {...error.message}>
              {verdict.error}
            </div>
          )}
          {listed.length === 0 ? empty : listed.map(({ one, host }) => row(one, host))}
        </>
      </Group>
    </Subpage>
  )
}
