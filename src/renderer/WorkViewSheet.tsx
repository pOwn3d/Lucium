// The sheet of a work view (shared/ipc.ts, panel `workview`). « Enregistrer comme vue de travail… » of a split view asks only for a name and an icon:
// the sites, their order, the layout and the proportions are the ones on screen, and « Plus de réglages… » opens the whole sheet. « Modifier… » of a tile
// and « Nouvelle vue de travail… » of the + open the whole sheet: the sites in the order of the panes, the layout, the proportions, where it opens.
// The whole sheet shows the three arrangements as cards, a preview whose separator is dragged (or moved with the arrows), the sites reordered by dragging
// (or ⌥↑ / ⌥↓) with the open tabs offered to add one, and « Où l'ouvrir » folded. Nothing is kept before « Enregistrer »: Escape and « Annuler » leave
// everything as it was. The state checks again what the sheet sends.

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { GridSpan, SidebarState, SplitArrangement, SplitGrid, SplitOrientation, WorkView, WorkViewTarget } from '@shared/model'
import type { PlusAnchor } from '@shared/plus-menu'
import type { WorkViewPatch } from '@shared/sidebar-actions'
import { SPLIT_MIN_RATIO } from '@shared/split'
import { arrangementChoices } from '@shared/split-grid'
import { addSite, clampShare, dragPercents, moveItem, wholePercents } from '@shared/work-view-edit'
import { WORK_VIEW_EMOJI, WORK_VIEW_NAME_MAX, WORK_VIEW_PANES_MAX, WORK_VIEW_PANES_MIN, gridShareOfPercent, sharesOfPercents, typedWorkViewUrl, workViewOfSplit, workViewSummary, workViewThumbnail } from '@shared/work-views'
import { t, tp } from '@shared/i18n'
import { api, useSnapshot } from './api'
import { radioGroupKeys } from './radio-keys'
import { Sheet, SheetField, useSpaceHue } from './templates'
import { Select } from './ui/Select'
import './work-views.css'
import { Icon } from './ui/Icon'
import { Favicon } from './SidebarRows'

/** The icons offered for a view: one line of a day's work each, eight to a row. */
export const WORK_VIEW_EMOJIS = ['💼', '☀️', '🌙', '📧', '📅', '💬', '📝', '📚', '🛠️', '🪚', '🎧', '🧪', '🎨', '🛒', '💰', '🚀']

/** Two panes side by side: the glyph of the sheet. */
function WorkViewGlyph() {
  return (
    <Icon name="work-view" size={20} />
  )
}

/** The icon of a view: one emoji of a short list, as a group of radios (the arrows move and choose). */
export function WorkViewIcon({ value, onChange }: { value: string; onChange: (emoji: string) => void }) {
  const choices = WORK_VIEW_EMOJIS.includes(value) ? WORK_VIEW_EMOJIS : [value, ...WORK_VIEW_EMOJIS.slice(0, -1)]
  return (
    <div className="sh-field" role="radiogroup" aria-label={t('work-view.icone')} onKeyDown={radioGroupKeys}>
      <span>{t('work-view.icone')}</span>
      <div className="emoji-grid">
        {choices.map((emoji) => (
          <button key={emoji} type="button" role="radio" aria-checked={emoji === value} tabIndex={emoji === value ? 0 : -1} className={`emoji ${emoji === value ? 'current' : ''}`} onClick={() => onChange(emoji)}>
            {emoji}
          </button>
        ))}
      </div>
    </div>
  )
}

type Place = 'shown' | 'space' | 'new-space' | 'window'

/** What the whole sheet holds while it is open: the sites as typed, the layout in percents, the place. */
interface Draft {
  sites: Array<{ text: string; title?: string; faviconUrl?: string; url?: string }>
  orientation: SplitOrientation
  /** One per site, for a row or a column. */
  percents: number[]
  /** Set in a grid: the left column and the top row, in percents. */
  grid: { column: number; row: number; span?: GridSpan } | null
  place: Place
  spaceId: string
}

const percentOf = (share: number): number => Math.round(share * 100)
const equalPercents = (count: number): number[] => Array.from({ length: count }, () => Math.round(100 / count))

/** The draft of a view (or of what a split view would become), opened from `shown`. */
function draftOf(kept: Pick<WorkView, 'panes' | 'orientation' | 'ratios' | 'grid'> & { target?: WorkViewTarget | undefined }, shown: string): Draft {
  const target = kept.target
  return {
    sites: kept.panes.map((pane) => ({ text: pane.url, url: pane.url, title: pane.title, ...(pane.faviconUrl ? { faviconUrl: pane.faviconUrl } : {}) })),
    orientation: kept.orientation,
    percents: kept.ratios.map(percentOf),
    grid: kept.grid ? { column: percentOf(kept.grid.column), row: percentOf(kept.grid.row), ...(kept.grid.span ? { span: kept.grid.span } : {}) } : null,
    place: target?.kind ?? 'shown',
    spaceId: target?.kind === 'space' ? target.spaceId : shown
  }
}

/** A draft with `sites` in place of its own: a change of their number shares the stage equally again, and a grid needs three or four. */
function withSites(draft: Draft, sites: Draft['sites']): Draft {
  if (sites.length === draft.sites.length) return { ...draft, sites }
  const span: GridSpan = draft.grid?.span ?? 'bottom'
  const grid: Draft['grid'] = draft.grid && (sites.length === 3 || sites.length === 4) ? { column: draft.grid.column, row: draft.grid.row, ...(sites.length === 3 ? { span } : {}) } : null
  return { ...draft, sites, percents: equalPercents(sites.length), grid }
}

/** What the draft makes, or the first thing that is wrong with it, in words. */
function readDraft(draft: Draft, state: SidebarState): { ok: true; patch: Required<Pick<WorkViewPatch, 'panes' | 'orientation' | 'ratios' | 'grid' | 'target'>> } | { ok: false; error: string } {
  const urls = draft.sites.map((site) => typedWorkViewUrl(site.text))
  const wrong = urls.findIndex((url) => url === null)
  if (wrong >= 0) return { ok: false, error: t('work-view.site-refuse', { n: wrong + 1 }) }
  const panes = draft.sites.map((site, at) => ({ url: urls[at]!, ...(site.url === urls[at] && site.title ? { title: site.title } : {}), ...(site.url === urls[at] && site.faviconUrl ? { faviconUrl: site.faviconUrl } : {}) }))
  const count = panes.length
  let ratios = sharesOfPercents(draft.grid ? equalPercents(count) : draft.percents)
  let grid: SplitGrid | null = null
  if (draft.grid) {
    const column = gridShareOfPercent(draft.grid.column)
    const row = gridShareOfPercent(draft.grid.row)
    if (column === null || row === null) return { ok: false, error: t('work-view.proportions-refusees', { min: percentOf(SPLIT_MIN_RATIO) }) }
    grid = { column, row, ...(draft.grid.span ? { span: draft.grid.span } : {}) }
  }
  if (!ratios) return { ok: false, error: t('work-view.proportions-refusees', { min: percentOf(SPLIT_MIN_RATIO) }) }
  const space = state.spaces.find((each) => each.id === draft.spaceId)
  const target: WorkViewTarget | null = draft.place === 'space' && space ? { kind: 'space', spaceId: space.id } : draft.place === 'new-space' ? { kind: 'new-space' } : draft.place === 'window' ? { kind: 'window' } : null
  ratios = ratios.length === count ? ratios : sharesOfPercents(equalPercents(count))!
  return { ok: true, patch: { panes, orientation: draft.orientation, ratios, grid, target } }
}

/** The arrangement of the draft drawn as its split view will be, with a separator to drag (or to move with the arrows). */
function WorkViewPreview({ draft, onChange }: { draft: Draft; onChange: (next: Draft) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const count = draft.sites.length
  const percents = wholePercents(draft.percents.every((p) => p > 0) ? draft.percents : equalPercents(count))
  const column = draft.grid?.column ?? 50
  const row = draft.grid?.row ?? 50
  const rects = workViewThumbnail({
    orientation: draft.orientation,
    ratios: percents.map((p) => p / 100),
    ...(draft.grid ? { grid: { column: column / 100, row: row / 100, ...(draft.grid.span ? { span: draft.grid.span } : {}) } } : {})
  }, 2)

  /** One separator: where it sits, in percent of the preview, and what moving it to `at` percent does. */
  interface Separator {
    key: string
    /** The separator itself is a vertical bar: it moves left and right. */
    vertical: boolean
    value: number
    left: number
    top: number
    label: string
    move: (at: number) => Draft
  }
  const separators: Separator[] = []
  if (draft.grid) {
    const grid = draft.grid
    const span = count === 3 ? grid.span : undefined
    separators.push({ key: 'column', vertical: true, value: column, left: column, top: span === 'bottom' ? row / 2 : span === 'top' ? row + (100 - row) / 2 : 50, label: t('work-view.separateur-des-colonnes'), move: (at) => ({ ...draft, grid: { ...grid, column: clampShare(at) } }) })
    separators.push({ key: 'row', vertical: false, value: row, left: span === 'right' ? column / 2 : span === 'left' ? column + (100 - column) / 2 : 50, top: row, label: t('work-view.separateur-des-rangees'), move: (at) => ({ ...draft, grid: { ...grid, row: clampShare(at) } }) })
  } else {
    const vertical = draft.orientation === 'horizontal'
    let edge = 0
    for (let at = 0; at < count - 1; at += 1) {
      edge += percents[at]!
      separators.push({ key: String(at), vertical, value: percents[at]!, left: vertical ? edge : 50, top: vertical ? 50 : edge, label: t('work-view.separateur-apres-le-site', { n: at + 1 }), move: (to) => ({ ...draft, percents: dragPercents(percents, at, to) }) })
    }
  }
  const drag = (separator: Separator) => (event: PointerEvent<HTMLDivElement>) => {
    const rect = box.current?.getBoundingClientRect()
    if (!rect || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    onChange(separator.move(separator.vertical ? ((event.clientX - rect.left) / rect.width) * 100 : ((event.clientY - rect.top) / rect.height) * 100))
  }
  const keys = (separator: Separator, at: number) => (event: KeyboardEvent<HTMLDivElement>) => {
    const way = separator.vertical ? { ArrowLeft: -1, ArrowRight: 1 }[event.key] : { ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (way === undefined) return
    event.preventDefault()
    // For a row or a column, the position of the separator counts the panes before it.
    const before = draft.grid ? 0 : percents.slice(0, at).reduce((sum, p) => sum + p, 0)
    onChange(separator.move(before + separator.value + way * (event.shiftKey ? 10 : 1)))
  }
  return (
    <div className="wv-preview" ref={box}>
      {draft.sites.map((site, at) => {
        const rect = rects[at]
        if (!rect) return null
        const url = typedWorkViewUrl(site.text)
        const name = (url !== null && url === site.url && site.title) || siteName(url, at)
        return (
          <div key={at} className="wv-pane" style={{ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.width}%`, height: `${rect.height}%` }}>
            {url && <Favicon tab={{ faviconUrl: url === site.url ? site.faviconUrl : undefined, url, title: name }} />}
            <span className="wv-pane-name">
              {draft.grid ? name : t('work-view.volet-part', { name, percent: percents[at]! })}
            </span>
          </div>
        )
      })}
      {separators.map((separator, at) => (
        <div
          key={separator.key}
          className={separator.vertical ? 'wv-separator vertical' : 'wv-separator horizontal'}
          role="separator"
          tabIndex={0}
          aria-label={separator.label}
          aria-orientation={separator.vertical ? 'vertical' : 'horizontal'}
          aria-valuemin={12}
          aria-valuemax={88}
          aria-valuenow={separator.value}
          style={{ left: `${separator.left}%`, top: `${separator.top}%` }}
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={drag(separator)}
          onKeyDown={keys(separator, at)}
        />
      ))}
    </div>
  )
}

/** The name of a site in the preview while it has no title: its host, or its number. */
function siteName(url: string | null, at: number): string {
  const host = url ? new URL(url).hostname.replace(/^www\./, '') : ''
  return host || t('work-view.site-n', { n: at + 1 })
}

const ARRANGEMENT_ICONS: Record<SplitArrangement, string> = { horizontal: 'split', vertical: 'split-vertical', grid: 'grid' }

export function WorkViewSheet({ splitId, viewId, full, anchor }: { splitId?: string; viewId?: string; full?: true; anchor?: PlusAnchor }) {
  const snapshot = useSnapshot()
  const hue = useSpaceHue()
  const act = api()
  const state = snapshot?.state
  const view = viewId !== undefined ? state?.workViews.find((each) => each.id === viewId) : undefined
  const split = splitId !== undefined ? state?.splits.find((each) => each.id === splitId) : undefined
  // What the view will keep of the split view on screen (its sites and layout), or what the view keeps already; nothing for a view made from nothing.
  const kept = state && split ? workViewOfSplit(state, split) : view
  const creating = viewId === undefined && splitId === undefined
  const [name, setName] = useState<string | null>(null)
  const [emoji, setEmoji] = useState<string | null>(null)
  const [whole, setWhole] = useState(full === true || creating)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const sitesList = useRef<HTMLOListElement>(null)
  // The site moved with the keyboard keeps the focus, at its new place.
  const [focusSite, setFocusSite] = useState<number | null>(null)
  useEffect(() => {
    if (focusSite === null) return
    sitesList.current?.querySelectorAll('input')[focusSite]?.focus()
    setFocusSite(null)
  }, [focusSite])
  const dragged = useRef<number | null>(null)
  if (!state || (!kept && !creating)) return null

  const shown = state.activeSpaceId
  const profileId = view?.profileId ?? state.spaces.find((space) => space.id === (split?.spaceId ?? shown))?.profileId ?? 'default'
  const current: Draft = draft ?? (kept ? draftOf(kept, shown) : { sites: [{ text: '' }, { text: '' }], orientation: 'horizontal', percents: [50, 50], grid: null, place: 'shown', spaceId: shown })
  const change = (next: Draft) => {
    setError('')
    setDraft(next)
  }
  const shownEmoji = emoji ?? view?.emoji ?? WORK_VIEW_EMOJI

  const save = () => {
    const named = { ...(name !== null ? { name } : {}), emoji: shownEmoji }
    if (!whole) {
      if (split) void act.dispatch({ type: 'view/save', splitId: split.id, name: name ?? '', emoji: shownEmoji })
      // A blank name is the state's to refuse: the tile keeps the name it has.
      else if (view) void act.dispatch({ type: 'view/edit', id: view.id, patch: named })
      return act.closeOverlay()
    }
    const read = readDraft(current, state)
    if (!read.ok) return setError(read.error)
    if (split) void act.dispatch({ type: 'view/save', splitId: split.id, name: name ?? '', emoji: shownEmoji, patch: read.patch })
    else if (view) void act.dispatch({ type: 'view/edit', id: view.id, patch: { ...named, ...read.patch } })
    else void act.dispatch({ type: 'view/create', spaceId: shown, view: { name: name ?? '', emoji: shownEmoji, ...read.patch, grid: read.patch.grid ?? undefined, target: read.patch.target ?? undefined } })
    act.closeOverlay()
  }

  const count = current.sites.length
  const arrangement: SplitArrangement = current.grid && (count === 3 || count === 4) ? 'grid' : current.orientation
  const choices = arrangementChoices({ tabIds: current.sites.map((_, at) => String(at)), orientation: current.orientation, ...(current.grid ? { grid: { column: 0.5, row: 0.5 } } : {}) })
  const arrange = (to: SplitArrangement) =>
    change(
      to === 'grid'
        ? { ...current, grid: { column: 50, row: 50, ...(count === 3 ? { span: current.orientation === 'vertical' ? 'left' : 'bottom' } : {}) } }
        : { ...current, orientation: to, grid: null }
    )
  const move = (from: number, to: number) => {
    if (to < 0 || to >= count) return
    change({ ...current, sites: moveItem(current.sites, from, to), percents: moveItem(current.percents, from, to) })
    setFocusSite(to)
  }
  const spacesOfProfile = state.spaces.filter((space) => space.profileId === profileId)
  // The open tabs of the view's profile that a view can keep, and that are not among the sites yet.
  const taken = new Set(current.sites.map((site) => typedWorkViewUrl(site.text)))
  const openTabs = state.tabs.filter((tab) => {
    if (!spacesOfProfile.some((space) => space.id === tab.spaceId) || taken.has(tab.url) || typedWorkViewUrl(tab.url) === null) return false
    taken.add(tab.url)
    return true
  })
  const full4 = count >= WORK_VIEW_PANES_MAX && current.sites.every((site) => site.text.trim() !== '')
  const add = (choice: string) => {
    const tab = openTabs.find((each) => each.id === choice)
    const site = tab ? { text: tab.url, url: tab.url, title: tab.title, ...(tab.faviconUrl ? { faviconUrl: tab.faviconUrl } : {}) } : { text: '' }
    // A typed address wants a field of its own; a tab fills the field left empty before adding one.
    change(withSites(current, tab ? addSite(current.sites, site) : [...current.sites, site]))
  }

  return (
    <Sheet
      className="work-view-sheet"
      title={view ? t('work-view.modifier-la-vue-de-travail') : t('work-view.nouvelle-vue-de-travail')}
      context={view?.name}
      glyph={<WorkViewGlyph />}
      hue={hue}
      anchor={whole ? undefined : anchor}
      side="right"
      onCancel={() => act.closeOverlay()}
      primary={{ label: t('templates.enregistrer') }}
      onSubmit={save}
      footStart={
        whole && view ? (
          <button
            type="button"
            className="tk-btn quiet danger"
            onClick={() => {
              // The notice that follows offers « Annuler ».
              void act.dispatch({ type: 'view/remove', id: view.id })
              act.closeOverlay()
            }}
          >
            {t('work-view.retirer-la-vue-de-travail')}
          </button>
        ) : !whole ? (
          <button type="button" className="tk-btn quiet" onClick={() => setWhole(true)}>
            {t('work-view.plus-de-reglages')}
          </button>
        ) : undefined
      }
    >
      <SheetField label={t('templates.nom')} help={view || whole ? undefined : t('work-view.aide-nom')}>
        {(field) => <input className="tk-field" {...field} value={name ?? view?.name ?? ''} placeholder={t('work-view.vue-de-travail')} maxLength={WORK_VIEW_NAME_MAX} data-autofocus onChange={(e) => setName(e.target.value)} />}
      </SheetField>
      <WorkViewIcon value={shownEmoji} onChange={setEmoji} />
      {!whole && kept && (
        <>
          <p className="wv-summary">{workViewSummary(kept)}</p>
          <p className="wv-note">{t('work-view.ce-qu-elle-garde')}</p>
          <p className="wv-note">{t('work-view.sites-repris', { sites: kept.panes.map((pane) => pane.title).join(', ') })}</p>
        </>
      )}
      {whole && (
        <>
          <div className="sh-field" role="radiogroup" aria-label={t('ctx.disposition')}>
            <span>{t('ctx.disposition')}</span>
            <div className="wv-row">
              {choices.map((choice) => (
                <label key={choice.arrangement} className="wv-card" data-arrangement={choice.arrangement}>
                  <input type="radio" name="wv-arrangement" checked={arrangement === choice.arrangement} disabled={!choice.enabled} onChange={() => arrange(choice.arrangement)} />
                  <Icon name={ARRANGEMENT_ICONS[choice.arrangement]} size={20} />
                  {choice.label}
                  {choice.arrangement === 'grid' && count < 3 && <small>{t('work-view.trois-sites-ou-plus')}</small>}
                </label>
              ))}
            </div>
          </div>
          <div className="sh-field" role="group" aria-label={t('work-view.proportions')}>
            <div className="wv-preview-head">
              <span>{t('work-view.apercu')}</span>
              <button type="button" className="tk-btn quiet" data-action="equal" onClick={() => change(current.grid ? { ...current, grid: { ...current.grid, column: 50, row: 50 } } : { ...current, percents: equalPercents(count) })}>
                {t('work-view.parts-egales')}
              </button>
            </div>
            <WorkViewPreview draft={current} onChange={change} />
          </div>
          <div className="sh-field" role="group" aria-label={tp('work-view.sites-dans-l-ordre', count, { max: WORK_VIEW_PANES_MAX })}>
            <span>{tp('work-view.sites-dans-l-ordre', count, { max: WORK_VIEW_PANES_MAX })}</span>
            <ol className="wv-sites" ref={sitesList}>
              {current.sites.map((site, at) => {
                const url = typedWorkViewUrl(site.text)
                return (
                  <li
                    key={at}
                    className="wv-site"
                    onDragOver={(e) => dragged.current !== null && e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault()
                      if (dragged.current !== null) move(dragged.current, at)
                      dragged.current = null
                    }}
                    onKeyDown={(e) => {
                      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
                      e.preventDefault()
                      move(at, at + (e.key === 'ArrowUp' ? -1 : 1))
                    }}
                  >
                    <span className="wv-grip" draggable title={t('work-view.reordonner')} aria-hidden="true" onDragStart={() => (dragged.current = at)} onDragEnd={() => (dragged.current = null)}>
                      <Icon name="grip" />
                    </span>
                    <span className="wv-site-mark" aria-hidden="true">
                      {url ? <Favicon tab={{ faviconUrl: url === site.url ? site.faviconUrl : undefined, url, title: site.title ?? siteName(url, at) }} /> : <Icon name="globe" />}
                    </span>
                    <input
                      className="tk-field"
                      type="text"
                      spellCheck={false}
                      aria-label={t('work-view.site-n', { n: at + 1 })}
                      aria-description={t('work-view.reordonner')}
                      aria-invalid={error !== '' && url === null ? true : undefined}
                      value={site.text}
                      onChange={(e) => change(withSites(current, current.sites.map((each, i) => (i === at ? { ...each, text: e.target.value } : each))))}
                    />
                    <button type="button" className="tk-btn quiet" aria-label={t('work-view.retirer-le-site', { n: at + 1 })} title={t('work-view.retirer-le-site', { n: at + 1 })} disabled={count <= WORK_VIEW_PANES_MIN} onClick={() => change(withSites(current, current.sites.filter((_, i) => i !== at)))}>
                      ✕
                    </button>
                  </li>
                )
              })}
            </ol>
            <Select
              className="wv-add"
              icon="plus"
              dataField="wv-add"
              label={t('work-view.ajouter-onglet-ou-adresse')}
              value=""
              disabled={full4}
              onChange={add}
              options={[
                { value: '', label: t('work-view.ajouter-onglet-ou-adresse'), disabled: true },
                { value: 'address', label: t('work-view.saisir-une-adresse'), disabled: count >= WORK_VIEW_PANES_MAX },
                ...openTabs.map((tab) => ({ value: tab.id, label: tab.title || tab.url }))
              ]}
            />
            <p className="wv-note">{t('work-view.aide-sites')}</p>
          </div>
          <details className="wv-where">
            <summary>
              <Icon name="chevron-right" />
              <b>{t('work-view.ou-l-ouvrir')}</b>
              <span className="wv-where-now">· {t(PLACE_LABELS[current.place])}</span>
            </summary>
          <div className="sh-field" role="radiogroup" aria-label={t('work-view.ou-l-ouvrir')}>
            <span>{t('work-view.ou-l-ouvrir')}</span>
            {(['shown', 'space', 'new-space', 'window'] as const).map((place) => (
              // The drop-down sits beside its label, not in it: a click on a row of the list would bubble to the label and reach the radio.
              <div key={place} className="wv-choice">
                <label className="wv-choice-pick">
                  <input type="radio" name="wv-place" checked={current.place === place} disabled={place === 'space' && spacesOfProfile.length === 0} onChange={() => change({ ...current, place })} />
                  {t(PLACE_LABELS[place])}
                </label>
                {place === 'space' && (
                  <Select
                    label={t('work-view.toujours-dans-l-espace')}
                    value={current.spaceId}
                    disabled={current.place !== 'space'}
                    onChange={(spaceId) => change({ ...current, spaceId })}
                    options={spacesOfProfile.map((space) => ({ value: space.id, label: `${space.emoji} ${space.name}` }))}
                  />
                )}
              </div>
            ))}
            <p className="wv-note">{t('work-view.aide-ou-l-ouvrir')}</p>
          </div>
          </details>
        </>
      )}
      {error && (
        <p className="sh-error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  )
}

const PLACE_LABELS = {
  shown: 'work-view.dans-l-espace-affiche',
  space: 'work-view.toujours-dans-l-espace',
  'new-space': 'work-view.dans-un-nouvel-espace',
  window: 'work-view.dans-une-nouvelle-fenetre'
} as const satisfies Record<Place, string>
