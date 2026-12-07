import { useId, useState } from 'react'
import { ALL_DISCOVER_ENTRIES, TASK_LABELS, discoverEntriesFor, discoverName, discoverOff, discoverSettingsRequest, discoverWhere, type DiscoverEntry, type DiscoverTask } from '@shared/discover'
import { NOTEBOOK_FAMILIES, familyProgress, forgetMarksPatch, knownPatch, marksOf } from '@shared/discover-marks'
import { t } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'
import type { Settings } from '@shared/model'
import type { PlatformId } from '@shared/platform'
import { api } from './api'
import { ForgetMarks, KnownBox, MarkBadge } from './DiscoverMarks'
import './discover-notebook.css'

/** One drawing for each family, made for Lucium. */
const GLYPHS: Readonly<Record<DiscoverTask, string>> = {
  fast: 'M13 2 4 14h6l-1 8 9-12h-6z',
  organise: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z',
  read: 'M4 4h7a2 2 0 0 1 1 .3A2 2 0 0 1 13 4h7v14h-7a2 2 0 0 0-1 1.5A2 2 0 0 0 11 18H4z',
  keep: 'M5 3h14v18l-7-4-7 4z',
  focus: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  protect: 'M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5z'
}

const Glyph = ({ family }: { family: DiscoverTask }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={GLYPHS[family]} />
  </svg>
)

/** The gauge of a family: one piece per card. Decoration only, the sentence beside it says the same. */
const Gauge = ({ done, total }: { done: number; total: number }) => (
  <span className="dvn-gauge" aria-hidden="true">
    {Array.from({ length: total }, (_, i) => (
      <i key={i} className={i < done ? 'on' : undefined} />
    ))}
  </span>
)

/**
 * « Mon carnet »: some thirty cards chosen by hand in six families (shared/discover-marks.ts). A card not found yet is drawn as an outline, its name and
 * its path always readable; tried or known, it fills with a short stamp (cut when less motion is asked for). Each family has its own gauge in words and a
 * title once complete; there is no total over the families, no score, no date.
 * @param fresh the cards discovered since they were last drawn (« Essayer » leaves the panel, so the stamp plays when the person comes back).
 */
export function DiscoverNotebook({ settings, platform, fresh, run, go }: { settings: Settings; platform: PlatformId; fresh: Set<string>; run: (entry: DiscoverEntry) => void; go: (request: OverlayRequest) => void }) {
  const act = api()
  const titleId = useId()
  const [family, setFamily] = useState<DiscoverTask>('fast')
  const [note, setNote] = useState('')
  const marks = marksOf(settings)
  const offered = new Map(discoverEntriesFor(platform, ALL_DISCOVER_ENTRIES).map((entry) => [entry.id, entry]))
  const families = NOTEBOOK_FAMILIES.map((f) => ({ ...f, cards: f.cards.filter((id) => offered.has(id)) }))
  const current = families.find((f) => f.id === family)!
  const progress = familyProgress(current.cards, marks)
  const empty = families.every((f) => familyProgress(f.cards, marks).done === 0)
  const save = (patch: Partial<Settings> | null): void => {
    if (patch) void act.dispatch({ type: 'settings/update', patch })
  }

  const know = (entry: DiscoverEntry, on: boolean): void => {
    save(knownPatch(settings, entry.id, on))
    if (!on || marks.has(entry.id)) {
      setNote('')
      return
    }
    fresh.add(entry.id)
    const next = familyProgress(current.cards, new Map(marks).set(entry.id, 'known'))
    setNote(next.complete ? t('discover.carnet-annonce-titre', { title: t(current.title) }) : t('discover.carnet-annonce', { name: discoverName(entry), done: next.done, total: next.total }))
  }

  return (
    <div className="dvn">
      <ul className="dvn-families" aria-label={t('discover.carnet-familles')}>
        {families.map((f) => {
          const p = familyProgress(f.cards, marks)
          return (
            <li key={f.id}>
              <button
                type="button"
                className="dvn-family"
                aria-pressed={f.id === family}
                onClick={() => {
                  setFamily(f.id)
                  setNote('')
                }}
              >
                <b>{t(TASK_LABELS[f.id])}</b>
                <span>{p.complete ? `✓ ${t(f.title)}` : t('discover.carnet-compte', { done: p.done, total: p.total })}</span>
                <Gauge done={p.done} total={p.total} />
              </button>
            </li>
          )
        })}
      </ul>

      <section className="dvn-page" aria-labelledby={titleId}>
        <h3 id={titleId}>{t(TASK_LABELS[family])}</h3>
        <p>{t('discover.carnet-avancement', { done: progress.done, total: progress.total })}</p>
        <Gauge done={progress.done} total={progress.total} />
        <p className={`dvn-title${progress.complete ? ' won' : ''}${progress.complete && current.cards.some((id) => fresh.has(id)) ? ' pop' : ''}`}>
          <span>{t(progress.complete ? 'discover.carnet-titre-obtenu' : 'discover.carnet-titre-a-gagner')}</span> <b>{t(current.title)}</b>
        </p>
        {empty && (
          <div className="dvn-empty">
            <b>{t('discover.carnet-vide-titre')}</b>
            <p>{t('discover.carnet-vide-texte')}</p>
          </div>
        )}
        <ul className="dvn-grid">
          {current.cards.map((id, index) => {
            const entry = offered.get(id)!
            const name = discoverName(entry)
            const mark = marks.get(id)
            const off = discoverOff(entry, settings)
            const tries = !off && (entry.try.kind === 'open' || entry.try.kind === 'call')
            return (
              <li key={id} className={`dvn-card${mark ? '' : ' unfound'}${mark && fresh.has(id) ? ' pop' : ''}`} onAnimationEnd={() => fresh.delete(id)}>
                <span className="dvn-glyph">
                  <Glyph family={family} />
                </span>
                <div className="dvn-text">
                  <span className="dvn-number">{t('discover.carnet-fiche', { number: index + 1 })}</span>
                  <h4>{name}</h4>
                  {mark ? <MarkBadge mark={mark} /> : <span className="dvn-todo">{t('discover.carnet-a-decouvrir')}</span>}
                  <p>
                    <b>{t('discover.ou-label')}</b> {discoverWhere(entry)}
                  </p>
                  {off && <p>{t('discover.coupee-aide')}</p>}
                </div>
                <div className="dvn-actions">
                  <button type="button" className={`tk-btn${mark ? '' : ' primary'}`} aria-label={t(tries ? 'discover.essayer-nom' : 'discover.regler-nom', { name })} onClick={() => (tries ? run(entry) : go(discoverSettingsRequest(entry)))}>
                    {t(tries ? 'discover.essayer' : 'discover.regler')}
                  </button>
                  <KnownBox name={name} mark={mark} onChange={(on) => know(entry, on)} />
                </div>
              </li>
            )
          })}
        </ul>
        <p className="dvn-live" role="status" aria-live="polite">
          {note}
        </p>
        <ForgetMarks
          textKey="discover.carnet-vider"
          onForget={() => {
            fresh.clear()
            setNote('')
            save(forgetMarksPatch())
          }}
        />
      </section>
    </div>
  )
}
