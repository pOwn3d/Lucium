// « Réglages › Onglets et fenêtres › Fenêtre flottante » (boards L02 and L03): the sites whose tab goes to the floating window when it is left.
// A domain or a pasted address is added, reduced to its site; the refusal is said on sending and goes as soon as the field is corrected; a site
// taken out leaves « Annuler » in its place for five seconds.

import { useEffect, useState } from 'react'
import { checkFloatingSite, floatingSiteOf } from '@shared/call-window'
import { monogramFor, monogramGround } from '@shared/favicon'
import { t } from '@shared/i18n'
import { Icon } from './ui/Icon'
import { WithSite } from './WithSite'
import './floating-sites.css'

export const UNDO_MS = 5000

function SiteMark({ site }: { site: string }) {
  const mark = monogramFor(`https://${site}`)
  if (!mark) return null
  return (
    <span className="favicon monogram" aria-hidden="true" style={{ background: monogramGround(mark.hue) }}>
      {mark.letter}
    </span>
  )
}

export function FloatingSites({ sites, onChange }: { sites: readonly string[]; onChange: (sites: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [removed, setRemoved] = useState<{ site: string; index: number } | null>(null)

  useEffect(() => {
    if (!removed) return
    const timer = setTimeout(() => setRemoved(null), UNDO_MS)
    return () => clearTimeout(timer)
  }, [removed])

  const site = floatingSiteOf(draft)
  // A pasted address says what will be kept of it before it is added.
  const reduced = site !== null && draft.trim().toLowerCase() !== site && !sites.includes(site)
  const add = () => {
    if (draft.trim() === '') return
    const verdict = checkFloatingSite(draft, sites)
    if ('error' in verdict) return setError(verdict.error)
    onChange([...sites, verdict.site])
    setDraft('')
    setError(null)
  }
  const remove = (entry: string) => {
    setRemoved({ site: entry, index: sites.indexOf(entry) })
    onChange(sites.filter((other) => other !== entry))
  }
  const undo = () => {
    if (!removed) return
    if (!sites.includes(removed.site)) onChange([...sites.slice(0, removed.index), removed.site, ...sites.slice(removed.index)])
    setRemoved(null)
  }

  // The row of the site just taken out stays where it was.
  const rows: { site: string; gone: boolean }[] = sites.map((entry) => ({ site: entry, gone: false }))
  if (removed && !sites.includes(removed.site)) rows.splice(removed.index, 0, { site: removed.site, gone: true })

  return (
    <div className="floating-sites">
      <p className="floating-sites-text">{t('floating-site.aide')}</p>
      <p className="floating-sites-head">
        <b>{t('floating-site.sites')}</b>
      </p>
      {/* One card holds the list and the field that fills it. */}
      <div className="floating-sites-card">
        {rows.length === 0 ? (
          <p className="floating-sites-empty" role="status">
            {t('floating-site.vide')}
          </p>
        ) : (
          <ul className="floating-sites-list">
            {rows.map((row) =>
              row.gone ? (
                <li key={row.site} className="floating-sites-undo">
                  <span role="status">{t('floating-site.retire', { site: row.site })}</span>
                  <button type="button" className="link-button" autoFocus onClick={undo}>
                    {t('floating-site.annuler')}
                  </button>
                </li>
              ) : (
                <li key={row.site}>
                  <SiteMark site={row.site} />
                  <span className="floating-sites-name">{row.site}</span>
                  <button type="button" className="floating-sites-remove" aria-label={t('settings.retirer-name', { name: row.site })} title={t('settings.retirer-name', { name: row.site })} onClick={() => remove(row.site)}>
                    <Icon name="close" />
                  </button>
                </li>
              )
            )}
          </ul>
        )}
        <div className="floating-sites-form">
          <input
            className="field"
            type="text"
            spellCheck={false}
            placeholder={t('floating-site.exemple')}
            aria-label={t('floating-site.champ')}
            aria-invalid={error !== null}
            aria-describedby="floating-sites-message"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              setError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') add()
              // Escape empties the field first: the window closes on the next one.
              else if (e.key === 'Escape' && draft !== '') {
                e.preventDefault()
                e.stopPropagation()
                setDraft('')
                setError(null)
              }
            }}
          />
          <button type="button" className={reduced ? 'button primary' : 'button'} disabled={draft.trim() === ''} onClick={add}>
            {t('settings.ajouter')}
          </button>
        </div>
      </div>
      <p className="floating-sites-note">{t('floating-site.sites-aide')}</p>
      <p id="floating-sites-message" className={error ? 'floating-sites-message error' : 'floating-sites-message'} role="status">
        {error ? (
          <>
            <Icon name="warning" />
            <span>{error}</span>
          </>
        ) : reduced ? (
          <span>
            <WithSite id="floating-site.sera-ajoute" site={site} />
          </span>
        ) : null}
      </p>
    </div>
  )
}
