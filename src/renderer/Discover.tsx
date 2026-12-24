import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  DISCOVER_BACK,
  DISCOVER_LEVELS,
  DISCOVER_TASKS,
  TASK_LABELS,
  demoOf,
  discoverKeys,
  discoverName,
  discoverOff,
  discoverSettingsRequest,
  discoverSummary,
  discoverWhere,
  discoverEntriesFor,
  filterDiscover,
  taskCounts,
  type DiscoverCall,
  type DiscoverEntry,
  type DiscoverFilter
} from '@shared/discover'
import { forgetMarksPatch, knownPatch, marksOf, triedPatch, type DiscoverMark } from '@shared/discover-marks'
import { t, tp } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { isLeaveKey } from '@shared/panel-keys'
import { platformOf } from '@shared/platform'
import { api, useSnapshot } from './api'
import { DiscoverPath } from './DiscoverPath'
import { DiscoverTip } from './DiscoverTip'
import { DiscoverDemo } from './DiscoverDemo'
import { ForgetMarks, KnownBox, MarkBadge, MarksSwitch } from './DiscoverMarks'
import { DiscoverNotebook } from './DiscoverNotebook'
import { SearchGlyph, activeSpaceHue, hueProps, useFocusScope } from './templates'
import { Button } from './ui/controls'
import { Icon as UiIcon } from './ui/Icon'
import './discover.css'

/** What each call a card may make does, through the API the interface already has (a missing one does not compile). The panel is closed first (`tryIt`): a tab, a save box or a capture opened behind a modal dialog would show nothing. */
const CALLS: Record<DiscoverCall, (act: ReturnType<typeof api>) => void> = {
  captureFullPage: (act) => act.captureFullPage(),
  saveMarkdown: (act) => act.markdownExport('save'),
  newPrivateTab: (act) => act.newPrivateTab()
}

const LEVEL_LABELS = { beginner: 'discover.niveau-debut', advanced: 'discover.niveau-avance' } as const

const SEEN_LABELS = { all: 'discover.filtre-toutes', unseen: 'discover.filtre-pas-vues', seen: 'discover.filtre-vues' } as const

/** The notebook cards discovered since they were last drawn, so that their stamp plays once when the panel comes back. In memory only. */
const freshCards = new Set<string>()

/**
 * « Découvrir Lucium »: what Lucium can do by what a person wants to do (shared/discover.ts holds the catalogue and the search). A search, chips for the
 * task and for the level, then one card for every function of Lucium: name, one line, where to find the function, its shortcut as it is set now, « Essayer »
 * (the real action) and « Régler » (the real setting). The count of the status is the count of the cards. Escape empties the search, then closes the panel.
 * Eight cards carry a small animated demo (DiscoverDemo.tsx): it moves only while on screen and not paused, and stays still, with its text, when less motion is asked for.
 * With the marks on (`discoverMarks`, off by default), a card says whether it was tried or is known, two more chips sort by that, and a second view holds
 * the notebook (DiscoverNotebook.tsx). Nothing is counted or sent.
 */
export function Discover() {
  const act = api()
  const snapshot = useSnapshot()
  const [filter, setFilter] = useState<DiscoverFilter>({ query: '', task: 'all', level: 'all' })
  // The marks as they were when the filter was chosen: a card ticked under « Pas encore vues » stays until the filter changes, and keeps the focus.
  const [bySeen, setBySeen] = useState<{ show: keyof typeof SEEN_LABELS; marks: ReadonlyMap<string, DiscoverMark> }>({ show: 'all', marks: new Map() })
  const [view, setView] = useState<'cards' | 'notebook'>('cards')
  const root = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  // A view starts at its top, not where the other one was left. Both can be the one that scrolls: the list, or the whole panel on a short window (discover.css).
  useLayoutEffect(() => {
    for (const scroller of [root.current, body.current]) if (scroller) scroller.scrollTop = 0
  }, [view])
  const titleId = useId()
  useFocusScope(root, { trap: true })
  const settings = snapshot?.state.settings
  const platform = platformOf(snapshot?.platform)

  const marksOn = settings?.discoverMarks === true
  const entries = useMemo(() => {
    const offered = discoverEntriesFor(platform)
    if (!marksOn || bySeen.show === 'all') return offered
    return offered.filter((entry) => bySeen.marks.has(entry.id) === (bySeen.show === 'seen'))
  }, [platform, marksOn, bySeen])
  const cards = useMemo(() => filterDiscover(filter, entries), [filter, entries])
  // The chips count what the words, the level and the marks would show, whatever task is chosen.
  const counts = useMemo(() => taskCounts(filterDiscover({ ...filter, task: 'all' }, entries)), [filter, entries])
  if (!snapshot || !settings) return null
  const { className: hueClass, style } = hueProps(activeSpaceHue(snapshot.state.spaces, snapshot.state.activeSpaceId))

  const shown = cards.length
  const marks = marksOf(settings)
  const notebook = marksOn && view === 'notebook'
  const save = (patch: Partial<Settings> | null): void => {
    if (patch) void act.dispatch({ type: 'settings/update', patch })
  }
  /** « Essayer » marks the card, before the panel is left. A button that only opens the Settings marks nothing. */
  const tried = (entry: DiscoverEntry): void => {
    if (discoverOff(entry, settings) || (entry.try.kind !== 'open' && entry.try.kind !== 'call')) return
    const patch = triedPatch(settings, entry.id)
    if (patch) freshCards.add(entry.id)
    save(patch)
  }
  const leave = (): void => act.closeOverlay()
  const onKeyDown = (e: KeyboardEvent): void => {
    if (!isLeaveKey(e.nativeEvent)) return
    e.stopPropagation()
    if (filter.query) setFilter({ ...filter, query: '' })
    else leave()
  }
  /** « Essayer » on a card that makes a call: leaves the panel, so that the effect (a new tab, a capture, a save box) is seen. */
  const tryCall = (call: DiscoverCall): void => {
    act.closeOverlay(DISCOVER_BACK)
    CALLS[call](act)
  }
  /** Leaves the panel for the place: a panel replaces it, the Settings window opens beside the window. `back`: « Essayer », which leaves a message that comes back here. */
  const go = (request: OverlayRequest, back = false): void => {
    if (back) act.closeOverlay(DISCOVER_BACK)
    else act.closeOverlay()
    act.openOverlay(request)
  }

  /** The « Essayer » of the tip and of the path: the same thing as the card's button (a setting leads to its page, as « Régler » does). */
  const runEntry = (entry: DiscoverEntry): void => {
    tried(entry)
    if (entry.try.kind === 'open') go(entry.try.request, true)
    else if (entry.try.kind === 'call') tryCall(entry.try.call)
    else go(discoverSettingsRequest(entry))
  }
  // The path and the tip are the front door: they give way to the cards as soon as the person searches or narrows the list.
  const front = filter.query === '' && filter.task === 'all' && filter.level === 'all' && (!marksOn || bySeen.show === 'all')

  const card = (entry: DiscoverEntry) => {
    const id = `${titleId}-${entry.id}`
    const name = discoverName(entry)
    const shortcut = discoverKeys(entry, settings.keyBindings, platform)
    const off = discoverOff(entry, settings)
    const kind = entry.try.kind
    const adjust = discoverSettingsRequest(entry)
    const demo = demoOf(entry)
    return (
      <li key={entry.id}>
        <article className="dv-card" aria-labelledby={id}>
          <div className="dv-badges">
            <span className="dv-badge level">{t(LEVEL_LABELS[entry.level])}</span>
            {entry.isNew && (
              <span className="dv-badge">
                <span aria-hidden="true">★ </span>
                {t('discover.nouveau')}
              </span>
            )}
            {off && <span className="dv-badge off">{t('discover.coupee')}</span>}
            <MarkBadge mark={marks.get(entry.id)} />
          </div>
          <h4 id={id}>{name}</h4>
          <p className="dv-summary">{discoverSummary(entry)}</p>
          {demo && <DiscoverDemo demo={demo} name={name} describedBy={id} />}
          <p className="dv-where">
            <b>{t('discover.ou-label')}</b> {discoverWhere(entry)}
          </p>
          {off && <p className="dv-note">{t('discover.coupee-aide')}</p>}
          {kind === 'hint' && !off && <p className="dv-note">{t('discover.consigne')}</p>}
          <div className="dv-foot">
            {shortcut ? (
              <span className="dv-keys" role="group" aria-label={t('discover.raccourci-label', { keys: shortcut.keys.join(' ') })}>
                {shortcut.keys.map((key, i) => (
                  <kbd key={`${key}${i}`} className="tk-kbd" aria-hidden="true">
                    {key}
                  </kbd>
                ))}
              </span>
            ) : (
              <span className="dv-nokey">{t('discover.sans-raccourci')}</span>
            )}
            <span className="dv-actions">
              {marksOn && <KnownBox name={name} mark={marks.get(entry.id)} onChange={(on) => save(knownPatch(settings, entry.id, on))} />}
              {!off && (kind === 'open' || kind === 'call') && (
                <button
                  type="button"
                  className="tk-btn primary"
                  aria-label={t('discover.essayer-nom', { name })}
                  aria-describedby={id}
                  onClick={() => runEntry(entry)}
                >
                  {t('discover.essayer')}
                </button>
              )}
              <button type="button" className={`tk-btn${kind === 'setting' || off ? ' primary' : ''}`} aria-label={t('discover.regler-nom', { name })} aria-describedby={id} onClick={() => go(adjust)}>
                {t('discover.regler')}
              </button>
            </span>
          </div>
        </article>
      </li>
    )
  }

  const chip = (pressed: boolean, label: string, onClick: () => void, count?: number) => (
    <button key={label} type="button" className="tk-chip" aria-pressed={pressed} onClick={onClick}>
      {label}
      {count !== undefined && <span className="dv-n" aria-hidden="true">{count}</span>}
    </button>
  )

  return (
    <div ref={root} className={`dv tk-panel ${hueClass}`.trim()} style={style} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}>
      <header className="dv-head">
        {/* « Fermer » in the header: the sheet is long and its foot is often out of sight. Never a « × » (design handoff § 4.6). */}
        <div className="dv-title">
          <h2 id={titleId}>
            <UiIcon name="sparkle" />
            {t('discover.titre')}
          </h2>
          <Button variant="secondary" onClick={leave}>
            {t('templates.fermer')}
          </Button>
        </div>
        <p className="dv-lead">{t('discover.intro')}</p>
        {marksOn && (
          <div className="dv-chips" role="group" aria-label={t('discover.vue-label')}>
            {chip(!notebook, t('discover.vue-cartes'), () => setView('cards'))}
            {chip(notebook, t('discover.vue-carnet'), () => setView('notebook'))}
          </div>
        )}
        {!notebook && (
          <>
          <div className="tk-search" role="search">
            <SearchGlyph />
            <input
              className="tk-field"
              type="search"
              data-autofocus
              value={filter.query}
              placeholder={t('discover.chercher-placeholder')}
              aria-label={t('discover.chercher-label')}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setFilter({ ...filter, query: e.target.value })}
            />
          </div>
          <div className="dv-filters">
            <div className="dv-chips" role="group" aria-label={t('discover.taches-label')}>
              {chip(filter.task === 'all', t('discover.tache-tout'), () => setFilter({ ...filter, task: 'all' }), counts.all)}
              {DISCOVER_TASKS.map((task) => chip(filter.task === task, t(TASK_LABELS[task]), () => setFilter({ ...filter, task }), counts[task]))}
            </div>
            <div className="dv-level">
              <span className="dv-label" aria-hidden="true">
                {t('discover.niveau-label')}
              </span>
              <div className="dv-seg" role="group" aria-label={t('discover.niveau-label')}>
                {(['all', ...DISCOVER_LEVELS] as const).map((level) => (
                  <button key={level} type="button" aria-pressed={filter.level === level} onClick={() => setFilter({ ...filter, level })}>
                    {t(level === 'all' ? 'discover.niveau-tous' : LEVEL_LABELS[level])}
                  </button>
                ))}
              </div>
              <p className="dv-status" role="status" aria-live="polite">
                {shown === 0 ? t('discover.statut-zero') : tp('discover.statut', shown)}
              </p>
            </div>
            {marksOn && (
              <div className="dv-chips" role="group" aria-label={t('discover.filtre-label')}>
                <span className="dv-label" aria-hidden="true">
                  {t('discover.filtre-label')}
                </span>
                {(['all', 'unseen', 'seen'] as const).map((show) => chip(bySeen.show === show, t(SEEN_LABELS[show]), () => setBySeen({ show, marks })))}
              </div>
            )}
          </div>
          </>
        )}
      </header>

      {/* One stop of Tab for the whole list, which the arrows then scroll; the cards and their buttons are stops of their own. */}
      <div ref={body} className="dv-body" tabIndex={0} role="region" aria-label={t('discover.liste-label')}>
        {notebook ? (
          <DiscoverNotebook settings={settings} platform={platform} fresh={freshCards} run={runEntry} go={go} />
        ) : (
          <>
          {front && (
            <div className="dv-guides">
              <DiscoverPath settings={settings} platform={platform} run={runEntry} />
              <div className="dv-side">
                <DiscoverTip settings={settings} platform={platform} run={runEntry} />
                <MarksSwitch on={marksOn} onChange={(on) => save({ discoverMarks: on })} />
              </div>
            </div>
          )}
          {DISCOVER_TASKS.map((task) => {
            const group = cards.filter((entry) => entry.task === task)
            if (group.length === 0) return null
            return (
              <section key={task} className="dv-group" aria-labelledby={`${titleId}-${task}`}>
                <h3 id={`${titleId}-${task}`}>{t(TASK_LABELS[task])}</h3>
                <ul className="dv-grid">{group.map(card)}</ul>
              </section>
            )
          })}
          {shown === 0 && (
            <div className="tk-empty dv-empty">
              <b>{t('discover.vide-titre')}</b>
              <p>{t('discover.vide-texte')}</p>
              <button type="button" className="tk-btn" onClick={() => setFilter({ query: '', task: 'all', level: 'all' })}>
                {t('discover.effacer')}
              </button>
            </div>
          )}
          {front && marksOn && (
            <ForgetMarks
              textKey="discover.oublier"
              onForget={() => {
                freshCards.clear()
                setBySeen({ show: 'all', marks: new Map() })
                save(forgetMarksPatch())
              }}
            />
          )}
          </>
        )}
      </div>
      {/* The foot of the sheet: the privacy note alone, « Fermer » is in the header. */}
      <footer className="dv-foot-note">
        <span className="dv-privacy">{t('discover.vie-privee')}</span>
      </footer>
    </div>
  )
}
