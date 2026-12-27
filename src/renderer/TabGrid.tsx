import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { t, tp } from '@shared/i18n'
import { isLeaveKey } from '@shared/panel-keys'
import { opensMenu } from '@shared/menu-key'
import { commandHeld } from '@shared/keybindings'
import { iconSource } from '@shared/site-icon'
import { hostOf } from '@shared/url'
import { formatAcceleratorFor, platformOf } from '@shared/platform'
import { NO_FILTERS, choiceActions, searchTabs, type TabSearchRow } from '@shared/tab-search'
import { isGridKey, moveGridSelection, selectionAfterClose } from '@shared/tab-grid'
import { api, useSnapshot } from './api'
import { SearchGlyph, activeSpaceHue, hueProps, useFocusScope } from './templates'
import './tab-grid.css'
import { Icon } from './ui/Icon'
import { SizedIcon } from './ui/SizedIcon'

/** How many cards sit on a row: the cards that share the top of the first one (the grid wraps by itself, the keys follow what is drawn). */
function columnsOf(list: HTMLElement | null): number {
  const cards = list ? Array.from(list.children).filter((el): el is HTMLElement => el instanceof HTMLElement) : []
  const first = cards[0]
  if (!first) return 1
  return Math.max(1, cards.filter((card) => card.offsetTop === first.offsetTop).length)
}

/**
 * The overview of the open tabs (setting `tabGrid`): a grid of cards, one per tab, with the picture of the page when the main process has one (it hands them over in
 * `pictures`: none for a private or a locked tab), its title and its site. A search narrows the cards, the chips choose the Space (the one on screen first, or all of them),
 * a card goes to its tab, its button (or ⌫) archives the tab (a pinned one is put to sleep) and the panel stays for the next one, and the menu of the tab (a right click, the menu key) moves it to another Space.
 * The side column is not touched. The keys are in `shared/tab-grid.ts`.
 */
export function TabGrid({ pictures }: { pictures: Record<string, string> }) {
  const act = api()
  const snapshot = useSnapshot()
  const [query, setQuery] = useState('')
  // null: every Space; else one. The Space on screen at first.
  const [space, setSpace] = useState<string | null | undefined>(undefined)
  const [selected, setSelected] = useState(0)
  // Icons that could not be loaded: their cards show the letter of the site, never the browser's broken-image mark (as `Favicon` of the sidebar does).
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set())
  // The line read out after a tab is closed: the count is in the status already, this names what went.
  const [said, setSaid] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const input = useRef<HTMLInputElement>(null)
  // The index of the card that must take the focus after a render (a key moved the selection, or a tab was closed).
  const [focusCard, setFocusCard] = useState<number | null>(null)
  const titleId = useId()
  useFocusScope(root, { trap: true })

  const state = snapshot?.state
  const platform = platformOf(snapshot?.platform)
  const scope = space === undefined ? (state?.activeSpaceId ?? null) : space
  const result = useMemo(() => (snapshot ? searchTabs(snapshot.state, snapshot.runtime, query, { ...NO_FILTERS, space: scope }) : null), [snapshot, query, scope])
  // The archive is not an open tab: a text typed adds some of its lines to the search, the overview shows tabs only.
  const rows = useMemo(() => (result ? result.rows.filter((row): row is TabSearchRow => row.kind === 'tab') : []), [result])
  const current = Math.min(selected, Math.max(0, rows.length - 1))

  useEffect(() => {
    if (focusCard === null) return
    list.current?.querySelector<HTMLElement>(`[data-index="${focusCard}"] .tg-go`)?.focus()
    setFocusCard(null)
  }, [focusCard, rows.length])

  if (!snapshot || !state || !result) return null
  const { className: hueClass, style } = hueProps(activeSpaceHue(state.spaces, state.activeSpaceId))
  // The space on screen first, the others after it, « Tous » last.
  const spaces = [...state.spaces].sort((a, b) => Number(b.id === state.activeSpaceId) - Number(a.id === state.activeSpaceId))
  const chips = [...spaces.map((s) => ({ id: s.id as string | null, label: `${s.emoji} ${s.name}`.trim(), count: result.spaceCounts[s.id] ?? 0 })), { id: null as string | null, label: t('tabgrid.tous'), count: result.allSpacesCount }]
  const spaceOf = (id: string) => state.spaces.find((s) => s.id === id)

  const go = (row: TabSearchRow): void => {
    for (const action of choiceActions(state, row, 'go')) void act.dispatch(action)
    act.closeOverlay()
  }
  // As ⌘W does everywhere else: an open tab goes to the archive; a pinned one stays in the list, asleep.
  const pinned = (id: string): boolean => state.tabs.some((tab) => tab.id === id && tab.pinned)
  const closeLabel = (row: TabSearchRow): string => t(pinned(row.id) ? 'tabgrid.endormir-l-onglet' : 'tabgrid.archiver-l-onglet', { title: row.title })
  const close = (row: TabSearchRow, index: number): void => {
    const asleep = pinned(row.id)
    void act.dispatch({ type: asleep ? 'tab/close' : 'tab/archive', id: row.id })
    setSaid(t(asleep ? 'tabgrid.onglet-endormi' : 'tabgrid.onglet-archive', { title: row.title }))
    after(index)
  }
  const after = (index: number): void => {
    const next = selectionAfterClose(index, rows.length - 1)
    setSelected(next)
    setFocusCard(rows.length > 1 ? next : null)
    if (rows.length <= 1) input.current?.focus()
  }
  // « Fermer » drops the tab without keeping it in the archive; a pinned one is only put to sleep, as « Archiver » does.
  const discard = (row: TabSearchRow, index: number): void => {
    if (pinned(row.id)) return close(row, index)
    void act.dispatch({ type: 'tab/close', id: row.id })
    setSaid(t('tabgrid.onglet-ferme', { title: row.title }))
    after(index)
  }
  const move = (to: number): void => {
    setSelected(to)
    setFocusCard(to)
  }

  const onKeyDown = (e: KeyboardEvent): void => {
    if (isLeaveKey(e.nativeEvent)) {
      e.stopPropagation()
      if (query) {
        setQuery('')
        setSelected(0)
      } else act.closeOverlay()
    }
  }
  const onFieldKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'ArrowDown' && rows.length > 0) {
      e.preventDefault()
      move(current)
    } else if (e.key === 'Enter' && rows[0]) {
      e.preventDefault()
      go(rows[0])
    }
  }
  const onCardKeyDown = (e: KeyboardEvent, row: TabSearchRow, index: number): void => {
    if (isGridKey(e.key)) {
      e.preventDefault()
      move(moveGridSelection(index, rows.length, columnsOf(list.current), e.key))
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && e.target === e.currentTarget) {
      e.preventDefault()
      close(row, index)
    } else if (e.key.toLowerCase() === 'w' && commandHeld(e, platform) && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      e.stopPropagation()
      discard(row, index)
    } else if (opensMenu(e)) {
      // The menu of the card, as a right click on it (anchored on the card, whose sheets hang from it).
      e.preventDefault()
      const card = e.currentTarget.closest('li')
      if (card) showMenu(row, card)
    }
  }
  const showMenu = (row: TabSearchRow, element: Element): void => {
    const r = element.getBoundingClientRect()
    act.showMenu({ kind: 'tab', id: row.id, anchor: { x: r.left, y: r.top, width: r.width, height: r.height } })
  }

  return (
    <div ref={root} className={`tg tk-panel ${hueClass}`.trim()} style={style} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}>
      <header className="tg-head">
        <div className="tg-title">
          <h2 id={titleId}>{t('tabgrid.titre')}</h2>
          <span className="tg-count" role="status" aria-live="polite">
            {tp('tabgrid.compte', rows.length)}
            {said ? ` · ${said}` : ''}
          </span>
          <button type="button" className="tk-btn quiet icon" aria-label={t('tabgrid.fermer-echap')} title={t('tabgrid.fermer-echap')} onClick={() => act.closeOverlay()}>
            <Icon name="close" />
          </button>
        </div>
        <div className="tk-search" role="search">
          <SearchGlyph />
          <input
            ref={input}
            className="tk-field"
            type="search"
            data-autofocus
            value={query}
            placeholder={t('tabgrid.chercher-placeholder')}
            aria-label={t('tabgrid.chercher-label')}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelected(0)
              setSaid('')
            }}
            onKeyDown={onFieldKeyDown}
          />
        </div>
        {state.spaces.length > 1 && (
          <div className="tg-chips" role="group" aria-label={t('tabgrid.espace-label')}>
            {chips.map((chip) => (
              <button key={chip.id ?? 'all'} type="button" className="tk-chip" aria-pressed={scope === chip.id} onClick={() => { setSpace(chip.id); setSelected(0) }}>
                {chip.label}
                <span className="tg-n" aria-hidden="true">· {chip.count}</span>
              </button>
            ))}
          </div>
        )}
      </header>
      <div className="tg-body">
        {scope !== null && rows.length > 0 && spaceOf(scope) && (
          <p className="tg-section">
            <b>{spaceOf(scope)!.name}</b> · {t('tabgrid.aujourd-hui-et-epingles')}
          </p>
        )}
        {rows.length > 0 ? (
          <ul className="tg-grid" ref={list} aria-label={t('tabgrid.liste-label')}>
            {rows.map((row, i) => {
              const picture = pictures[row.id]
              const source = iconSource(row.faviconUrl)
              const iconUrl = source && !failed.has(source) ? source : undefined
              const onIconError = () => source && setFailed((known) => new Set(known).add(source))
              const site = hostOf(row.url) || row.url
              const owner = spaceOf(row.spaceId)
              // The letter of a site stands for its icon. An address that is a number has none: a lone « 1 » reads as a count.
              const letter = /^\p{L}/u.test(site) ? site[0]!.toUpperCase() : null
              return (
                <li key={row.id} data-index={i} className={`tg-card${row.current ? ' current' : ''}${row.asleep ? ' asleep' : ''}`} onContextMenu={(e) => { e.preventDefault(); showMenu(row, e.currentTarget) }}>
                  <button
                    type="button"
                    className="tg-go"
                    tabIndex={i === current ? 0 : -1}
                    aria-current={row.current ? 'true' : undefined}
                    aria-label={t('tabgrid.aller-a', { title: row.title })}
                    onClick={() => go(row)}
                    onFocus={() => setSelected(i)}
                    onKeyDown={(e) => onCardKeyDown(e, row, i)}
                  >
                    <span className="tg-pic" aria-hidden="true">
                      {picture ? <img src={picture} alt="" draggable={false} /> : iconUrl ? <img className="tg-icon" src={iconUrl} alt="" draggable={false} onError={onIconError} /> : <span className="tg-letter">{letter ?? <SizedIcon name="globe" size={30} />}</span>}
                    </span>
                    <span className="tg-line">
                      {iconUrl ? <img className="tg-fav" src={iconUrl} alt="" draggable={false} onError={onIconError} /> : <span className="tg-fav tg-fav-letter" aria-hidden="true">{letter ?? <SizedIcon name="globe" size={12} />}</span>}
                      <span className="tg-name">{row.title}</span>
                    </span>
                    <span className="tg-site">
                      {scope === null && state.spaces.length > 1 && owner ? `${site} · ${owner.name}` : site}
                      {row.asleep ? ` · ${t('tabsearch.en-veille')}` : ''}
                    </span>
                  </button>
                  <span className="tg-actions">
                    {!pinned(row.id) && (
                      <button type="button" className="tg-act" tabIndex={i === current ? 0 : -1} aria-label={closeLabel(row)} title={closeLabel(row)} onClick={() => close(row, i)}>
                        <Icon name="archive" />
                      </button>
                    )}
                    <button type="button" className="tg-act tg-close" tabIndex={i === current ? 0 : -1} aria-label={pinned(row.id) ? closeLabel(row) : t('tabgrid.fermer-l-onglet', { title: row.title })} title={pinned(row.id) ? closeLabel(row) : t('tabgrid.fermer-l-onglet', { title: row.title })} onClick={() => discard(row, i)}>
                      <SizedIcon name="close" size={10} />
                    </button>
                  </span>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="tk-empty tg-empty">
            <b>{query.trim() || scope === null ? t('tabgrid.vide-titre') : t('tabgrid.vide-espace')}</b>
            <p>{query.trim() ? t('tabgrid.vide-recherche', { query: query.trim() }) : t('tabgrid.vide-texte')}</p>
            {!query && scope !== null && (
              <button type="button" className="tk-btn" onClick={() => { setSpace(null); setSelected(0) }}>
                {t('tabgrid.tous-les-espaces')}
              </button>
            )}
            {query && (
              <button type="button" className="tk-btn" onClick={() => { setQuery(''); setSelected(0) }}>
                {t('tabgrid.effacer')}
              </button>
            )}
          </div>
        )}
      </div>
      <footer className="tg-foot">
        <span className="tg-keys">
          <kbd>{formatAcceleratorFor('Return', platform)}</kbd> {t('tabgrid.touche-ouvrir')}
          <kbd>{formatAcceleratorFor('Backspace', platform)}</kbd> {t('tabgrid.touche-archiver')}
          <kbd>{formatAcceleratorFor('CmdOrCtrl+W', platform)}</kbd> {t('tabgrid.touche-fermer')}
        </span>
        <span className="tg-privacy">
          <SizedIcon name="lock" size={12} />
          {t('tabgrid.pied-vie-privee')}
        </span>
      </footer>
    </div>
  )
}
