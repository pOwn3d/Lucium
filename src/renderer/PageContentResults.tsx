// The pages whose text holds the words searched (the full-text index, page-index.ts): the lines of « Texte des pages » in the history panel, with
// their snippet, the words found drawn in bold on a highlight, and the space and date of the visit. Nothing is asked while the setting is off or the
// search is empty; an answer that is no longer the last one is dropped.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { PageMatch, PageSearchFilters } from '@shared/page-index'
import type { Space } from '@shared/model'
import { visitLabel } from '@shared/history-days'
import { hostOf } from '@shared/url'
import { t, tp } from '@shared/i18n'
import { api } from './api'
import { ListGroup, ListRow } from './templates'
import './page-text.css'

const DELAY_MS = 200

/** A snippet with the words found in bold on a highlight (never the colour alone). `marks` are [start, end[ positions, in order. */
export function Marked({ text, marks }: { text: string; marks: ReadonlyArray<readonly [number, number]> }) {
  const parts: ReactNode[] = []
  let done = 0
  for (const [from, to] of marks) {
    parts.push(text.slice(done, from), <mark key={from} className="pt-mark">{text.slice(from, to)}</mark>)
    done = to
  }
  parts.push(text.slice(done))
  return <>{parts}</>
}

/** « ● Lecture · hier, 09:14 »: the space the page was read in (when it still exists), and when it was last visited. */
export function PageTextMeta({ match, spaces }: { match: Pick<PageMatch, 'spaceId' | 'at'>; spaces: readonly Space[] }) {
  const space = spaces.find((one) => one.id === match.spaceId)
  return (
    <span className="pt-meta">
      {space && <span className="pt-dot" style={{ background: space.theme.baseColors[0] }} aria-hidden="true" />}
      {space ? `${space.name} · ` : ''}
      {visitLabel(match.at)}
    </span>
  )
}

interface Props {
  enabled: boolean
  query: string
  profileId: string
  spaces: readonly Space[]
  filters: PageSearchFilters
  onOpen: (url: string, behind?: boolean) => void
}

export function PageContentResults({ enabled, query, profileId, spaces, filters, onOpen }: Props) {
  const [found, setFound] = useState<{ words: string; matches: PageMatch[] } | null>(null)
  const latest = useRef(0)
  const words = query.trim()
  const { spaceId, since } = filters

  useEffect(() => {
    const ticket = ++latest.current
    if (!enabled || words === '') {
      setFound(null)
      return
    }
    const timer = setTimeout(() => {
      api()
        .searchPageContent(words, profileId, { ...(spaceId === undefined ? {} : { spaceId }), ...(since === undefined ? {} : { since }) })
        .then(
          (matches) => { if (ticket === latest.current) setFound({ words, matches }) },
          (error: unknown) => console.warn('[page-index] the search in the content of the pages failed:', error)
        )
    }, DELAY_MS)
    return () => clearTimeout(timer)
  }, [enabled, words, profileId, spaceId, since])

  if (!enabled || words === '') return <p className="tk-status">{t('page-text.tapez-des-mots')}</p>
  if (found === null) return null
  return (
    <div className="hist-content">
      <p className="tk-status" role="status">{tp('page-text.count-pages', found.matches.length)}</p>
      {found.matches.length > 0 && (
        <ListGroup>
          {found.matches.map((match) => (
            <ListRow
              key={match.url}
              title={match.title || hostOf(match.url)}
              subtitle={
                <>
                  <span className="pt-snippet"><Marked text={match.snippet} marks={match.marks} /></span>
                  <PageTextMeta match={match} spaces={spaces} />
                </>
              }
              hint={match.url}
              onOpen={() => onOpen(match.url)}
            />
          ))}
        </ListGroup>
      )}
    </div>
  )
}
