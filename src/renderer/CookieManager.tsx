import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { fieldError } from './field-error'
import { activeProfileId, profileLabel } from '@shared/profiles'
import { describeCookieCount, describeCookieOutcome, describeCookieTotals, formatBytes, isSiteKept, keepHostOf, withKeptSite, type CookieName, type CookieSite } from '@shared/cookies'
import type { UiSnapshot } from '@shared/ipc'
import { api, useSnapshot } from './api'
import { Banner, EmptyState, ListRow, Sheet } from './ui/surfaces'
import { Button, Checkbox, IconButton, SearchField } from './ui/controls'
import './cookies.css'
import { t, tp } from '@shared/i18n'
import { ipcErrorText } from '@shared/ipc-error'

/** Sites drawn at once: a jar can hold thousands, and the filter is there to find one. */
const ROWS_SHOWN = 200

export function CookieManager() {
  const snapshot = useSnapshot()
  if (!snapshot) return null
  // The sheet lists the cookies of one profile and its buttons act on the profile of the space on screen: when that profile changes under the open
  // sheet, it is made again (the list read anew, a confirmation in progress dropped), so that what is removed is what is listed.
  return <CookieSheet key={activeProfileId(snapshot.state)} snapshot={snapshot} />
}

const errorText = ipcErrorText

/**
 * "Cookies par site": what the profile of the space on screen holds, by site, with the room it takes. A cookie's value is never shown here
 * or sent here: the names and sizes are all the main process gives. Each site can be removed or kept for good (the list "Garder toujours"),
 * and the clean-up removes every cookie but those of the kept sites. It is a sheet of the new interface (design handoff § 9): what the sheet shows
 * and does not show is written above the list, « Effacer les cookies… » is the red action of the foot, and the row that is chosen alone shows its actions.
 */
function CookieSheet({ snapshot }: { snapshot: UiSnapshot }) {
  const { state } = snapshot
  const act = api()
  const keep = state.settings.cookieKeepHosts
  const profile = profileLabel(state.settings, activeProfileId(state))
  const draftErrorId = useId()
  const [sites, setSites] = useState<CookieSite[] | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [names, setNames] = useState<CookieName[] | null>(null)
  const [draft, setDraft] = useState('')
  // The field that adds a kept site is shown on demand.
  const [adding, setAdding] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  // The row that shows its actions (§ 4.12): the one the pointer or the keyboard chose last.
  const [chosen, setChosen] = useState<string | null>(null)
  // The site whose « Supprimer » was clicked once: its cookies go at the second click only, as « Nettoyer » asks before it removes.
  const [asking, setAsking] = useState<string | null>(null)
  const latest = useRef(0)

  const load = () => {
    const ticket = ++latest.current
    act.cookieSites().then(
      (list) => {
        if (ticket !== latest.current) return
        setSites(list)
        setFailure(null)
      },
      (error: unknown) => {
        // The list is the whole point of the view: without it the reason is shown in its place.
        console.warn('[cookies] cannot list the cookies:', error)
        if (ticket === latest.current) setFailure(errorText(error))
      }
    )
  }
  useEffect(load, [act])

  useEffect(() => {
    if (open === null) return setNames(null)
    let live = true
    setNames(null)
    act.cookieNames(open).then(
      (list) => live && setNames(list),
      (error: unknown) => {
        console.warn('[cookies] cannot list the names of a site:', error)
        if (live) setNames([])
      }
    )
    return () => {
      live = false
    }
  }, [open, act])

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return (sites ?? []).filter((site) => q === '' || site.host.includes(q))
  }, [sites, filter])
  const total = (sites ?? []).reduce((sum, site) => sum + site.count, 0)

  const setKeep = (site: string, kept: boolean) => {
    setMessage(null)
    void act.dispatch({ type: 'settings/update', patch: { cookieKeepHosts: withKeptSite(keep, site, kept) } })
  }
  const addDraft = () => {
    const host = keepHostOf(draft)
    if (!host) return
    setKeep(host, true)
    setDraft('')
  }
  const draftInvalid = draft.trim() !== '' && keepHostOf(draft) === null
  const draftError = fieldError(draftErrorId, draftInvalid)

  const run = async (job: () => Promise<{ removed: number; failed: number }>, what: 'site' | 'clean') => {
    setBusy(true)
    setConfirming(false)
    setAsking(null)
    setMessage(null)
    try {
      const { removed, failed } = await job()
      setMessage(describeCookieOutcome(removed, failed, what))
      setOpen(null)
      load()
    } catch (error) {
      setMessage(t('cookie-manager.retrait-impossible-error', { error: errorText(error) }))
    } finally {
      setBusy(false)
    }
  }

  const rowActions = (site: CookieSite, kept: boolean) => (
    <span className="cookies-actions">
      <Button variant="text" dataAction="names" onClick={() => setOpen(open === site.host ? null : site.host)}>
        {t('cookie-manager.voir-les-noms-des-cookies')}
      </Button>
      <span title={t('cookie-manager.les-cookies-de-ce-site-et-de-ses-sous-domaines')}>
        <Checkbox label={t('cookie-manager.garder')} ariaLabel={t('cookie-manager.garder-toujours-host', { host: site.host })} checked={kept} disabled={busy || (kept && !keep.includes(keepHostOf(site.host) ?? ''))} onChange={(checked) => setKeep(site.host, checked)} />
      </span>
      {asking === site.host ? (
        <>
          <Button variant="danger" dataAction="remove-confirm" disabled={busy} ariaLabel={t('cookie-manager.confirmer-la-suppression-host', { host: site.host })} onClick={() => void run(() => act.removeCookieSite(site.host), 'site')}>
            {t('cookie-manager.confirmer-la-suppression')}
          </Button>
          {/* « Annuler » is last, where « Supprimer » was: the second click of a double click lands on it. */}
          <Button variant="text" dataAction="remove-cancel" onClick={() => setAsking(null)}>
            {t('confirm-box.annuler')}
          </Button>
        </>
      ) : (
        <Button variant="text-danger" dataAction="remove" disabled={busy} ariaLabel={t('cookie-manager.supprimer-les-cookies-de-host', { host: site.host })} onClick={() => setAsking(site.host)}>
          {t('site-panel.supprimer')}
        </Button>
      )}
    </span>
  )

  return (
    <Sheet
      width={640}
      name="cookies"
      icon="cookie"
      title={t('cookie-manager.titre')}
      count={sites === null ? undefined : tp('site-data.count-sites', sites.length)}
      tools={confirming || !sites?.length ? undefined : <SearchField label={t('cookie-manager.filtrer-les-sites')} value={filter} onChange={setFilter} autoFocus />}
      footStart={
        confirming ? undefined : (
          <Button variant="text-danger" disabled={busy || sites === null || sites.length === 0} onClick={() => setConfirming(true)}>
            {t('cookie-manager.nettoyer-2')}
          </Button>
        )
      }
      actions={
        confirming ? (
          <>
            <Button autoFocus onClick={() => setConfirming(false)}>
              {t('confirm-box.annuler')}
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void run(() => act.cleanCookies(), 'clean')}>
              {t('cookie-manager.nettoyer')}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={() => act.closeOverlay()}>
            {t('extpage.fermer')}
          </Button>
        )
      }
      onCancel={() => act.closeOverlay()}
    >
      <div className="cookies">
        {confirming ? (
          <div className="cookies-confirm" role="group" aria-label={t('cookie-manager.confirmer-le-nettoyage')}>
            <Banner gravity="danger">{keep.length === 0 ? t('cookie-manager.retirer-les-cookies-de-tous-les-sites-sauf-aucun') : tp('cookie-manager.retirer-les-cookies-de-tous-les-sites-sauf-gardes', keep.length)}</Banner>
            {keep.length > 0 && (
              <ul className="cookies-chips">
                {keep.map((host) => (
                  <li key={host} className="cookies-chip">
                    {host}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <>
            {failure !== null ? (
              <p className="cookies-note warning" role="alert">
                {t('cookie-manager.les-cookies-ne-peuvent-pas-etre-lus-error', { error: failure })}
              </p>
            ) : sites === null ? (
              <p className="cookies-note">{t('cookie-manager.lecture-des-cookies')}</p>
            ) : sites.length === 0 ? (
              <EmptyState icon="cookie" title={t('cookie-manager.aucun-cookie-dans-ce-profil')}>
                {t('cookie-manager.profil-profile-seuls-les-noms-et-la-taille', { profile })}
              </EmptyState>
            ) : shown.length === 0 ? (
              <p className="cookies-note">{t('cookie-manager.aucun-site-ne-correspond')}</p>
            ) : (
              <>
              <p className="cookies-note">
                {t('cookie-manager.profil-profile-seuls-les-noms-et-la-taille', { profile })}
                {describeCookieTotals(total, sites.length) !== '' && ` ${describeCookieTotals(total, sites.length)}`}
              </p>
              <ul className="cookies-sites" aria-label={t('cookie-manager.sites')}>
                {shown.slice(0, ROWS_SHOWN).map((site) => {
                  const kept = isSiteKept(site.host, keep)
                  return (
                    <li key={site.host} className={`cookies-site ${kept ? 'kept' : ''}`}>
                      <ListRow
                        title={site.host}
                        subtitle={`${describeCookieCount(site.count)} · ${formatBytes(site.bytes)}`}
                        meta={kept ? t('cookie-manager.garde') : undefined}
                        selected={chosen === site.host}
                        onSelect={() => setChosen(site.host)}
                        onOpen={() => setOpen(open === site.host ? null : site.host)}
                        action={rowActions(site, kept)}
                      />
                      {open === site.host && (
                        <ul className="cookies-names" aria-label={t('cookie-manager.cookies-de-host', { host: site.host })}>
                          {names === null && <li className="cookies-note">{t('cookie-manager.lecture')}</li>}
                          {names?.map((cookie) => (
                            <li key={`${cookie.name}|${cookie.path}`}>
                              <code>{cookie.name}</code>
                              <span className="cookies-note">
                                {cookie.path} · {formatBytes(cookie.size)}
                                {cookie.session ? ` · ${t('cookie-manager.de-session')}` : ''}
                                {cookie.secure ? ` · ${t('cookie-manager.securise')}` : ''}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
              </>
            )}
            {shown.length > ROWS_SHOWN && <p className="cookies-note">{t('cookie-manager.shown-sites-sur-total-filtrez', { shown: ROWS_SHOWN, total: shown.length })}</p>}

            {/* The kept sites stand below a rule, with or without a cookie: the list is set up before there is one. */}
            <h3 className="cookies-group">
              {t('cookie-manager.gardes-toujours')} <span className="lu-counter">{tp('site-data.count-sites', keep.length)}</span>
            </h3>
            {keep.length > 0 && (
              <ul className="cookies-chips cookies-kept">
                {keep.map((host) => (
                  <li key={host} className="cookies-chip">
                    <span>{host}</span>
                    <IconButton icon="close" label={t('cookie-manager.ne-plus-garder-host', { host })} onClick={() => setKeep(host, false)} />
                  </li>
                ))}
              </ul>
            )}
            {!adding && (
              <div className="cookies-add">
                <Button variant="text" icon="plus" dataAction="add-kept" expanded={false} onClick={() => setAdding(true)}>
                  {t('cookie-manager.ajouter-un-site')}
                </Button>
              </div>
            )}
            {adding && (
            <div className="cookies-add">
            <input
              className="cookies-draft"
              autoFocus
              spellCheck={false}
              aria-label={t('cookie-manager.ajouter-un-site-a-garder')}
              {...draftError.field}
              placeholder={t('cookie-manager.ajouter-un-site-a-garder-exemple-fr')}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addDraft()
                }
              }}
            />
            <Button dataAction="keep" disabled={keepHostOf(draft) === null} onClick={addDraft}>
              {t('cookie-manager.garder')}
            </Button>
            </div>
            )}
            {draftInvalid && (
              <p className="cookies-note warning" {...draftError.message}>
                {t('cookie-manager.adresse-non-valide-domaine-avec-ou-sans-https')}
              </p>
            )}
            <p className="cookies-note">{t('cookie-manager.un-site-garde-couvre-ses-sous-domaines')}</p>
          </>
        )}

        {message && (
          <p className="cookies-note" role="status">
            {message}
          </p>
        )}
      </div>
    </Sheet>
  )
}
