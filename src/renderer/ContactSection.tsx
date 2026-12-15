// « Mots de passe… » › Coordonnées: the one record of contact details of the vault. The panel draws it only while the vault is open, so a lock
// unmounts it and what was typed or shown goes with it.

import { useCallback, useEffect, useId, useState } from 'react'
import { CONTACT_FIELDS, CONTACT_LIMITS, EMPTY_CONTACT, checkedContact, type ContactDetails } from '@shared/contact'
import { contactFieldLabel } from '@shared/contact-labels'
import type { PasswordReply, PasswordRequest, PasswordsView } from '@shared/passwords'
import { t } from '@shared/i18n'
import { settingsPath } from '@shared/settings-path'
import { fieldError } from './field-error'
import { enterRuns } from './enter-key'

interface Props {
  id: string
  contact: NonNullable<PasswordsView['contact']>
  busy: boolean
  ask: (request: PasswordRequest) => Promise<PasswordReply | null>
}

export function ContactSection({ id, contact, busy, ask }: Props) {
  // Null until the saved details were given: a form drawn empty over a saved record would write the empty fields over it.
  const [draft, setDraft] = useState<ContactDetails | null>(contact.saved ? null : { ...EMPTY_CONTACT })
  const [reading, setReading] = useState(contact.saved && contact.enabled)
  const [erasing, setErasing] = useState(false)
  const errorId = useId()

  const read = useCallback(async () => {
    setReading(true)
    const reply = await ask({ kind: 'contact-get' })
    if (reply?.details) setDraft(reply.details)
    setReading(false)
  }, [ask])
  // Once, when the section opens on a saved record (with « Touch ID à chaque remplissage », the fingerprint is asked here).
  useEffect(() => {
    if (contact.saved && contact.enabled) void read()
  }, []) // oxlint-disable-line react-hooks/exhaustive-deps -- the record is read at the opening only, never again over what is being typed

  const checked = draft ? checkedContact(draft) : null
  const problem = checked && !checked.ok && checked.problem !== 'empty' ? checked.problem : null
  const error = fieldError(errorId, problem !== null)

  const erase = async () => {
    const reply = await ask({ kind: 'contact-clear' })
    setErasing(false)
    if (reply?.ok) setDraft({ ...EMPTY_CONTACT })
  }

  const save = () => {
    if (checked?.ok) void ask({ kind: 'contact-set', details: checked.contact })
  }

  return (
    <div id={id} role="group" aria-label={t('contact.section')} className="passwords-form" onKeyDown={enterRuns(!busy && checked?.ok === true, save)}>
      <p className="muted">{contact.enabled ? t('contact.aide') : t('contact.reglage-eteint-ou', { settingsPath: settingsPath('passwords') })}</p>
      {contact.enabled && !contact.saved && <p className="muted">{t('contact.aucune')}</p>}
      {contact.enabled && draft === null && (reading ? <p className="muted">{t('contact.lecture')}</p> : (
        <div className="row">
          <button type="button" className="button" disabled={busy} onClick={() => void read()}>
            {t('contact.afficher')}
          </button>
        </div>
      ))}
      {contact.enabled && draft !== null && (
        <>
          <div className="passwords-contact">
            {CONTACT_FIELDS.map((field) => (
              <div key={field} className={`passwords-contact-field ${field === 'street' || field === 'email' ? 'wide' : ''}`}>
                <label className="field-label" htmlFor={`pw-contact-${field}`}>
                  {contactFieldLabel(field)}
                </label>
                <input id={`pw-contact-${field}`} className="field" autoComplete="off" spellCheck={false} maxLength={CONTACT_LIMITS[field]} value={draft[field]} onChange={(e) => setDraft({ ...draft, [field]: e.target.value })} {...(problem === field ? error.field : {})} />
              </div>
            ))}
          </div>
          {problem !== null && (
            <p className="muted warning" {...error.message}>
              {t('contact.champ-invalide', { field: contactFieldLabel(problem) })}
            </p>
          )}
        </>
      )}
      {/* Not `row end`: that one is stuck to the foot of the card, where the buttons of the panel are. */}
      <div className="row passwords-contact-actions">
        {contact.saved &&
          (erasing ? (
            <>
              <button type="button" className="link-button" disabled={busy} onClick={() => setErasing(false)}>
                {t('passwords-panel.annuler')}
              </button>
              <button type="button" className="link-button passwords-danger" disabled={busy} onClick={() => void erase()}>
                {t('contact.effacer-confirmer')}
              </button>
            </>
          ) : (
            <button type="button" className="link-button passwords-danger" disabled={busy} onClick={() => setErasing(true)}>
              {t('contact.effacer')}
            </button>
          ))}
        {contact.enabled && draft !== null && (
          <button className="button primary" type="button" disabled={busy || !checked?.ok} onClick={save}>
            {t('contact.enregistrer')}
          </button>
        )}
      </div>
    </div>
  )
}
