// « Partager avec … »: what a page may share when it calls getDisplayMedia (a video call), as a sheet of Lucium: the displays and the windows with a picture of
// each, a search, the keyboard, the box for the sound of the computer where the system gives it. The list shows at once; the pictures come after (the main
// process draws them on request) and a window with none says so. The answer goes to the main process, which checks it again: a source that was not offered
// is not taken. Closing the sheet (Escape, a click outside) refuses the share. Nothing is stored here: the last choice of the session is kept by the engine.

import { useEffect, useMemo, useRef, useState } from 'react'
import { initialChoice, searchChoices, thumbnailIds, type ShareChoice, type SharePickerRequest } from '@shared/display-media'
import { commandHeld } from '@shared/keybindings'
import { t } from '@shared/i18n'
import { api } from './api'
import { usePlatform } from './use-platform'
import './share-picker.css'

/** How many cards sit on one row of the grid, read from the layout: the arrows up and down move by that many. */
function columnsOf(list: HTMLElement | null): number {
  const cards = list?.querySelectorAll<HTMLElement>('[role="option"]')
  if (!cards || cards.length === 0) return 1
  const top = cards[0]!.offsetTop
  let count = 0
  for (const card of cards) {
    if (card.offsetTop !== top) break
    count++
  }
  return Math.max(1, count)
}

function ShareCard({ choice, selected, picture, last, loaded, onSelect, onShare }: { choice: ShareChoice; selected: boolean; picture: string | undefined; last: boolean; loaded: boolean; onSelect: () => void; onShare: () => void }) {
  return (
    <li role="presentation">
      <button type="button" role="option" className="sp-item" aria-selected={selected} tabIndex={selected ? 0 : -1} data-share-id={choice.id} onClick={onSelect} onDoubleClick={onShare}>
        {picture ? (
          <img className="sp-thumb" src={picture} alt="" draggable={false} />
        ) : loaded ? (
          <div className="sp-thumb sp-none">{t('share-picker.pas-d-apercu')}</div>
        ) : (
          <div className="sp-thumb sp-load" aria-hidden="true" />
        )}
        <div className="sp-meta">
          {choice.kind === 'window' && (
            <span className="sp-ico" aria-hidden="true">
              {Array.from(choice.label)[0]?.toLocaleUpperCase() ?? '▣'}
            </span>
          )}
          <span className="sp-name" title={choice.label}>
            {choice.label}
            {choice.detail && <span className="sp-sub">{choice.detail}</span>}
          </span>
          {choice.own === true && <span className="sp-badge sp-here">{t('share-picker.reunion-en-cours')}</span>}
          {last && <span className="sp-badge sp-last">{t('share-picker.dernier-choix')}</span>}
        </div>
      </button>
    </li>
  )
}

export function SharePicker({ request }: { request: SharePickerRequest }) {
  const act = api()
  const platform = usePlatform()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(request.initialId)
  const [pictures, setPictures] = useState<Record<string, string> | null>(null)
  const [audio, setAudio] = useState(true)
  const root = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)

  // The pictures, once, after the list is on screen. A failure leaves every card without a picture, and says so in the log.
  useEffect(() => {
    let alive = true
    act
      .shareThumbnails(request.id, thumbnailIds(request.choices))
      .then((got) => alive && setPictures(got))
      .catch((error: unknown) => {
        console.warn('[share-picker] the previews could not be loaded:', error instanceof Error ? error.message : String(error))
        if (alive) setPictures({})
      })
    return () => {
      alive = false
    }
  }, [act, request])

  const shown = useMemo(() => searchChoices(request.choices, query), [request.choices, query])
  const screens = shown.filter((c) => c.kind === 'screen')
  const windows = shown.filter((c) => c.kind === 'window' && c.own !== true)
  const own = shown.filter((c) => c.own === true)
  const order = useMemo(() => [...screens, ...windows, ...own], [screens, windows, own])
  // A search that hides the selected card leaves the first one selected: Enter always shares what is lit.
  const selected = order.find((c) => c.id === selectedId) ?? order[0] ?? null
  const audioBox = request.audioOffered && selected?.kind === 'screen'

  const share = (choice: ShareChoice | null = selected) => {
    if (choice) act.answerShare(request.id, choice.id, audioBox && choice.kind === 'screen' && audio)
  }
  const move = (to: ShareChoice | undefined) => {
    if (!to) return
    setSelectedId(to.id)
    root.current?.querySelector<HTMLElement>(`[data-share-id="${CSS.escape(to.id)}"]`)?.focus()
  }

  // The focus starts on the card that is lit (the last choice, else the first display).
  useEffect(() => {
    const id = initialChoice(request.choices, request.lastId)
    if (id) root.current?.querySelector<HTMLElement>(`[data-share-id="${CSS.escape(id)}"]`)?.focus()
    else search.current?.focus()
  }, [request])

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement
    const inSearch = target === search.current
    if (e.key === 'Tab') {
      // The focus stays in the sheet.
      const stops = [...(root.current?.querySelectorAll<HTMLElement>('input, button:not([disabled])') ?? [])].filter((el) => el.getAttribute('role') !== 'option' || el.tabIndex === 0)
      if (stops.length === 0) return
      const index = stops.indexOf(target)
      const next = e.shiftKey ? (index <= 0 ? stops.length - 1 : index - 1) : index === stops.length - 1 ? 0 : index + 1
      e.preventDefault()
      stops[next]?.focus()
      return
    }
    if ((e.key === 'f' || e.key === 'F') && commandHeld(e.nativeEvent, platform)) {
      e.preventDefault()
      search.current?.focus()
      search.current?.select()
      return
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing && (!(target instanceof HTMLButtonElement) || target.getAttribute('role') === 'option')) {
      if (selected) {
        e.preventDefault()
        share()
      }
      return
    }
    const arrows: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columnsOf(root.current), ArrowDown: columnsOf(root.current) }
    const step = arrows[e.key]
    // In the field, left and right move the cursor: only up and down leave it for the cards.
    if (step !== undefined && !(inSearch && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) {
      e.preventDefault()
      const index = selected ? order.indexOf(selected) : -1
      move(order[Math.min(order.length - 1, Math.max(0, index + step))])
      return
    }
    // Typing from a card goes to the search: the key is not lost.
    if (!inSearch && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && e.key !== ' ') search.current?.focus()
  }

  const cards = (list: ShareChoice[], label: string) => (
    <ul className="sp-grid" role="listbox" aria-label={label}>
      {list.map((choice) => (
        <ShareCard key={choice.id} choice={choice} selected={choice.id === selected?.id} picture={pictures?.[choice.id]} last={choice.id === request.lastId} loaded={pictures !== null} onSelect={() => setSelectedId(choice.id)} onShare={() => share(choice)} />
      ))}
    </ul>
  )

  return (
    <section ref={root} className="share-pick" role="dialog" aria-modal="true" aria-labelledby="sp-title" aria-describedby="sp-sub" aria-busy={pictures === null} onKeyDown={onKeyDown}>
      <h3 id="sp-title">{t('share-picker.titre', { site: request.site })}</h3>
      <p className="sp-help" id="sp-sub">
        {t('share-picker.sous-titre')}
      </p>
      <label className="sp-search">
        <span className="sp-sr">{t('share-picker.rechercher-un-ecran-ou-une-fenetre')}</span>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5 14 14" />
        </svg>
        <input ref={search} type="search" value={query} placeholder={t('share-picker.rechercher-un-ecran-ou-une-fenetre')} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="sp-scroll">
        {order.length === 0 ? (
          <div className="sp-empty" role="status">
            <strong>{t('share-picker.aucun-resultat', { query: query.trim() })}</strong>
            {t('share-picker.aucun-resultat-aide')}
            <br />
            <button type="button" className="sp-btn" onClick={() => setQuery('')}>
              {t('share-picker.effacer-la-recherche')}
            </button>
          </div>
        ) : (
          <>
            {screens.length > 0 && (
              <>
                <h4 className="sp-sec">
                  {t('share-picker.ecrans')} <span>{screens.length}</span>
                </h4>
                {cards(screens, t('share-picker.ecrans'))}
              </>
            )}
            {windows.length > 0 && (
              <>
                <h4 className="sp-sec">
                  {t('share-picker.fenetres')} <span>{windows.length}</span>
                </h4>
                {cards(windows, t('share-picker.fenetres'))}
              </>
            )}
            {own.length > 0 && (
              <div className="sp-meeting">
                <h4 className="sp-sec">{t('share-picker.cette-fenetre')}</h4>
                {cards(own, t('share-picker.cette-fenetre'))}
              </div>
            )}
          </>
        )}
      </div>
      {pictures === null && (
        <p className="sp-keys" role="status">
          {t('share-picker.chargement-des-apercus')}
        </p>
      )}
      <p className="sp-keys">{t('share-picker.fenetres-privees')}</p>
      <div className="sp-foot">
        {audioBox && (
          <label className="sp-chk">
            <input type="checkbox" checked={audio} onChange={(e) => setAudio(e.target.checked)} />
            {t('share-picker.partager-le-son')}
          </label>
        )}
        <span className="sp-spacer" />
        <button type="button" className="sp-btn" onClick={() => act.closeOverlay()}>
          {t('menu.annuler')}
        </button>
        {/* No key drawn in a button (design handoff § 4.1): Return is told in the line of the keys below. */}
        <button type="button" className="sp-btn sp-primary" disabled={selected === null} onClick={() => share()}>
          {t('share-picker.partager')}
        </button>
      </div>
      <p className="sp-keys">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd> {t('share-picker.clavier-parcourir')}
        </span>
        <span>
          <kbd>↵</kbd> {t('share-picker.clavier-partager')}
        </span>
        <span>
          <kbd>Esc</kbd> {t('share-picker.clavier-annuler')}
        </span>
        <span>{t('share-picker.clavier-rechercher')}</span>
      </p>
    </section>
  )
}
