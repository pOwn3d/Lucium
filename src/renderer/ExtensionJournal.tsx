// The journal of an extension on the Extensions page: its lines, the filters, and what can be done with an error (copy it, see what came
// before it, mark it as known noise). The rules are in shared/extension-journal.ts.

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { filterJournal, fromLucium, journalRuns, levelLabel, noiseKey, previousEvent, runKey, type JournalEntry, type JournalLevel } from '@shared/extension-journal'
import { getLanguage, t, tp } from '@shared/i18n'
import { followJournal, journalAtEnd } from './journal-scroll'
import { SizedIcon } from './ui/SizedIcon'

/** What the page offers on a line; null where there is no page (the lines are then only read). */
export const JournalActions = createContext<{ noise: ReadonlySet<string>; setNoise: (entryId: number, known: boolean) => void; copy: (entryId: number) => void } | null>(null)

const LEVELS: readonly JournalLevel[] = ['error', 'warning', 'info']
const time = (at: number): string => new Date(at).toLocaleTimeString(getLanguage())

interface LinesProps {
  entries: readonly JournalEntry[]
  names?: ReadonlyMap<string, string>
  /** The whole journal, where the event before an error is looked for (a filter must not change what came before). */
  context?: readonly JournalEntry[]
}

export function JournalLines({ entries, names, context = entries }: LinesProps) {
  const actions = useContext(JournalActions)
  // The errors whose previous event the person asked to see.
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())
  const list = useRef<HTMLUListElement>(null)
  // Whether the list showed its last line before the lines that come: known from the last scroll, since the new lines are already in it when the effect runs.
  const atEnd = useRef(true)
  useEffect(() => {
    if (list.current) followJournal(list.current, atEnd.current)
  }, [entries.length])
  return (
    <ul ref={list} className="xp-journal" aria-label={t('extpage.journal')} onScroll={(e) => void (atEnd.current = journalAtEnd(e.currentTarget))}>
      {journalRuns(entries).map(({ entry, count }) => {
        const before = entry.level === 'error' ? previousEvent(context, entry) : undefined
        const known = actions?.noise.has(noiseKey(entry)) ?? false
        const run = runKey(entry)
        return (
          <li key={run} className={`${entry.level} ${known ? 'known' : ''}`}>
            <div className="xp-entry-head">
              <span className="xp-dot" aria-hidden="true" />
              <span className="xp-level">{levelLabel(entry.level)}</span>
              {count > 1 ? <span className="times">{tp('extpage.repetee', count)}</span> : null}
              {fromLucium(entry) ? (
                <span className="xp-chip warn">
                  <SizedIcon name="info" size={12} />
                  {t('extpage.vient-de-lucium')}
                </span>
              ) : null}
              {entry.extensionId !== undefined && names?.get(entry.extensionId) ? <strong>{names.get(entry.extensionId)}</strong> : null}
              <span className="at">{time(entry.at)}</span>
              {entry.where ? <span className="where">{entry.where}</span> : null}
            </div>
            <div className="xp-message">{entry.message}</div>
            {before && opened.has(run) ? <div className="xp-before">{t('extpage.juste-avant-time-text', { time: time(before.at), text: before.message })}</div> : null}
            {actions ? (
              <div className="xp-entry-acts">
                <button className="xp-link" aria-description={time(entry.at)} onClick={() => actions.copy(entry.id)}>
                  {t('extpage.copier-les-details')}
                </button>
                {before ? (
                  <button className="xp-link" aria-description={time(entry.at)} aria-expanded={opened.has(run)} onClick={() => setOpened(new Set(opened.has(run) ? [...opened].filter((key) => key !== run) : [...opened, run]))}>
                    {t('extpage.voir-l-evenement-qui-a-precede')}
                  </button>
                ) : null}
                {entry.level === 'error' && entry.extensionId !== undefined && entry.profileId !== undefined ? (
                  <button className="xp-link" aria-description={time(entry.at)} onClick={() => actions.setNoise(entry.id, !known)}>
                    {known ? t('extpage.retirer-du-bruit-connu') : t('extpage.marquer-comme-bruit-connu')}
                  </button>
                ) : null}
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

/** The lines and their four filters, each with its count; the errors proven to be Lucium's are set apart. */
export function JournalPanel({ entries, names }: { entries: readonly JournalEntry[]; names?: ReadonlyMap<string, string> }) {
  const noise = useContext(JournalActions)?.noise ?? new Set<string>()
  const [levels, setLevels] = useState<ReadonlySet<JournalLevel>>(() => new Set(LEVELS))
  const [noisy, setNoisy] = useState(false)
  const runs = journalRuns(entries)
  const marked = runs.filter((r) => noise.has(noiseKey(r.entry))).length
  const countOf = (level: JournalLevel): number => runs.filter((r) => r.entry.level === level && !noise.has(noiseKey(r.entry))).length
  const shown = filterJournal(entries, { levels, noisy }, noise)
  const ours = shown.filter((e) => e.level === 'error' && fromLucium(e))
  const others = shown.filter((e) => !ours.includes(e))
  const labels: Record<JournalLevel, string> = { error: t('extpage.erreurs'), warning: t('extpage.avertissements'), info: t('extpage.informations') }
  const toggle = (level: JournalLevel) => setLevels(new Set(LEVELS.filter((l) => (l === level ? !levels.has(l) : levels.has(l)))))
  return (
    <>
      <div className="xp-filters" role="group" aria-label={t('extpage.filtrer-le-journal')}>
        {LEVELS.map((level) => (
          <button key={level} className="tk-btn quiet" aria-pressed={levels.has(level)} onClick={() => toggle(level)}>
            {labels[level]} <span className="xp-count">{countOf(level)}</span>
          </button>
        ))}
        <button className="tk-btn quiet" aria-pressed={noisy} onClick={() => setNoisy(!noisy)}>
          {t('extpage.bruit-connu')} <span className="xp-count">{marked}</span>
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="xp-note xp-no-line" role="status">
          {entries.length === 0 ? t('extpage.rien-a-signaler') : t('extpage.aucune-ligne-pour-ces-filtres')}
        </p>
      ) : null}
      {others.length > 0 ? <JournalLines entries={others} context={entries} {...(names ? { names } : {})} /> : null}
      {ours.length > 0 ? (
        <>
          <h3 className="xp-ours">
            <SizedIcon name="info" size={12} />
            {t('extpage.lucium-a-nous-signaler')}
          </h3>
          <JournalLines entries={ours} context={entries} {...(names ? { names } : {})} />
        </>
      ) : null}
    </>
  )
}
