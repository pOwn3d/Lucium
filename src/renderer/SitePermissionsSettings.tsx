// « Autorisations mémorisées » (Réglages › Vie privée et sécurité › Autorisations des sites): the answers kept for the sites, site by site. Each answer is
// a menu (Demander, Autoriser, Bloquer), a site is forgotten whole with one button that can be undone, and a long list has a field to look into it.

import { useContext, useState } from 'react'
import { foldText } from '@shared/settings-search'
import { t, tp } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { PermissionDecision } from '@shared/model'
import { decisionOfChoice, permissionName, sitesWithAnswers } from '@shared/permissions'
import { api } from './api'
import { actionName } from './action-name'
import { NoticeContext, SearchingContext } from './settings-context'
import { Group, Row } from './settings-parts'
import { Icon } from './ui/Icon'
import { Select } from './ui/Select'

/** From how many answers on the list has its search field. */
export const SEARCH_FROM = 10

export interface SiteAnswers {
  origin: string
  /** What is shown of the origin: the scheme is said only when it is not the ordinary one. */
  site: string
  answers: Array<[permission: string, decision: PermissionDecision]>
}

const siteOf = (origin: string): string => origin.replace(/^https:\/\//, '')
/** « www. » does not count in the order: www.exemple.fr stands with the sites in e. */
const sortName = (site: string): string => site.replace(/^http:\/\//, '').replace(/^www\./, '')

/** The sites that have answers of their own, by name, with those that match `query` (the name of the site: all its answers; the name of a permission: that one). */
export function siteAnswers(sitePermissions: UiSnapshot['state']['sitePermissions'], query = ''): SiteAnswers[] {
  const wanted = foldText(query).trim()
  return sitesWithAnswers(sitePermissions)
    .map(([origin, answers]): SiteAnswers => {
      const site = siteOf(origin)
      const all = Object.entries(answers)
      return { origin, site, answers: foldText(site).includes(wanted) ? all : all.filter(([permission]) => foldText(permissionName(permission)).includes(wanted)) }
    })
    .filter((one) => one.answers.length > 0)
    .sort((a, b) => sortName(a.site).localeCompare(sortName(b.site)))
}

/** The answers as the interface gives them back: one action each, the way each of them was made. */
const answerAll = (origin: string, answers: SiteAnswers['answers'], forget: boolean): void => {
  for (const [permission, decision] of answers) void api().dispatch({ type: 'permission/set', origin, permission, decision: forget ? null : decision })
}

export function SitePermissionsList({ snapshot }: { snapshot: UiSnapshot }) {
  const say = useContext(NoticeContext)
  const { searching } = useContext(SearchingContext)
  const [query, setQuery] = useState('')
  const all = siteAnswers(snapshot.state.sitePermissions)
  // The search of the window looks into the whole list itself: the field of the list is not drawn there, nor what was typed in it kept.
  const searchable = !searching && (query !== '' || all.reduce((count, site) => count + site.answers.length, 0) >= SEARCH_FROM)
  const shown = searchable ? siteAnswers(snapshot.state.sitePermissions, query) : all

  const forget = ({ origin, site }: SiteAnswers) => {
    // Every answer of the site, those a search hides too: the button says « Tout oublier ».
    const kept = all.find((one) => one.origin === origin)?.answers ?? []
    answerAll(origin, kept, true)
    say?.({
      text: t('settings.site-oublie', { site }),
      undo: () => {
        answerAll(origin, kept, false)
        say(null)
      }
    })
  }

  return (
    <Group id="permissions" title={t('settings.sub-permissions')} searchKey="sitePermissions">
      {searchable && (
        <div className="pref-row site-permissions-search">
          <input type="search" className="field wide" aria-label={t('settings.chercher-autorisation')} placeholder={t('settings.chercher-autorisation')} value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
      )}
      {shown.length === 0 && (
        <div className="pref-row pref-message" role="status">
          {query.trim() === '' ? t('settings.aucune') : t('settings.aucun-site-ne-correspond', { query: query.trim() })}
        </div>
      )}
      {shown.flatMap((one) => [
        <div className="pref-row site-permissions-head" key={one.origin}>
          <span className="pref-label">
            <Icon name="globe" />
            <span className="site-permissions-name">{one.site}</span>
            <span className="site-permissions-count">{tp('settings.autorisations-du-site', one.answers.length)}</span>
          </span>
          <button type="button" className="link-button" aria-label={actionName(t('settings.tout-oublier'), one.site)} onClick={() => forget(one)}>
            {t('settings.tout-oublier')}
          </button>
        </div>,
        ...one.answers.map(([permission, decision]) => (
          <Row
            key={`${one.origin}/${permission}`}
            className="site-permission"
            label={
              <>
                {/* The row alone, in the results of the search of the window, still says whose answer it is. */}
                <span className={searching ? undefined : 'sr-only'}>{`${one.site} · `}</span>
                {permissionName(permission)}
              </>
            }
          >
            <Select<'allow' | 'deny' | 'ask'>
              className="pop"
              label={t('site-panel.reponse-pour-ce-site-name', { name: `${one.site}, ${permissionName(permission)}` })}
              value={decision}
              options={[
                { value: 'ask', label: t('site-panel.demander') },
                { value: 'allow', label: t('site-panel.autoriser') },
                { value: 'deny', label: t('site-panel.bloquer') }
              ]}
              onChange={(choice) => void api().dispatch({ type: 'permission/set', origin: one.origin, permission, decision: decisionOfChoice(choice) })}
            />
          </Row>
        ))
      ])}
    </Group>
  )
}
