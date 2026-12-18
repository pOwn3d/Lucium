import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { tabName, type TabItem, type TabRuntime } from '@shared/model'
import { CARD_MARGIN, cardPlace, cardStatus, pollResources, resourcesLine, splitAddress, type ResourcesReading } from '@shared/hover-card'
import { tabStateNotes, tabStates } from '@shared/tab-state'
import { api } from './api'
import { t } from '@shared/i18n'

/** How long the pointer rests on a tab before its card appears (0.5 s, mockup N05 of the sidebar redesign). */
export const HOVER_DELAY_MS = 500
/** Moving to the next tab soon after a card disappeared shows the next card almost at once, like a tooltip that is already "warm". */
const WARM_DELAY_MS = 120
const WARM_WINDOW_MS = 450
/** How long the card stays after the pointer leaves its row, so that it can be reached (its buttons). */
const CARD_LEAVE_GRACE_MS = 220

interface Anchor {
  tabId: string
  top: number
  bottom: number
  /** Where the pointer was when the card was due. */
  x: number
}

/**
 * The card that follows the tab under the pointer. `start` is called when the pointer enters a row and `hide` when it
 * leaves or does something else (a click, a drag, a key, a scroll): the card is only ever for a pointer that rests.
 */
export function useHoverCard(enabled = true) {
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const visible = useRef(false)
  const hiddenAt = useRef(0)
  const pointerX = useRef(0)
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shownTab = useRef<string | null>(null)
  const onCard = useRef(false)

  const cancel = useCallback((pending: typeof timer) => {
    if (pending.current) clearTimeout(pending.current)
    pending.current = null
  }, [])

  const hide = useCallback(() => {
    cancel(timer)
    cancel(closing)
    if (visible.current) hiddenAt.current = Date.now()
    visible.current = false
    shownTab.current = null
    onCard.current = false
    setAnchor(null)
  }, [cancel])

  const closeSoon = useCallback(() => {
    cancel(closing)
    closing.current = setTimeout(hide, CARD_LEAVE_GRACE_MS)
  }, [cancel, hide])
  // The pointer left the row: the card stays a moment, long enough to reach it. A row only crossed on the way gets no card, and a row
  // that loses the focus to a button of the card changes nothing while the pointer is on it.
  const leave = useCallback(() => {
    if (!visible.current) return hide()
    cancel(timer)
    if (!onCard.current) closeSoon()
  }, [cancel, closeSoon, hide])
  // The pointer is on the card: it stays, and no other row takes its place.
  const keep = useCallback(() => {
    onCard.current = true
    cancel(timer)
    cancel(closing)
  }, [cancel])
  // Slipping off the card is forgiven like leaving the row.
  const cardLeave = useCallback(() => {
    onCard.current = false
    closeSoon()
  }, [closeSoon])

  const start = useCallback((tabId: string, row: HTMLElement, x: number) => {
    cancel(timer)
    cancel(closing)
    // Setting `tabCard`: off, resting on a row shows nothing.
    if (!enabled) return
    onCard.current = false
    pointerX.current = x
    // Back on the row of the card that is there: it stays where it is.
    if (shownTab.current === tabId) return
    const warm = visible.current || Date.now() - hiddenAt.current < WARM_WINDOW_MS
    timer.current = setTimeout(
      () => {
        const rect = row.getBoundingClientRect()
        visible.current = true
        shownTab.current = tabId
        setAnchor({ tabId, top: rect.top, bottom: rect.bottom, x: pointerX.current })
      },
      warm ? WARM_DELAY_MS : HOVER_DELAY_MS
    )
  }, [cancel, enabled])

  // Turned off while a card is there: it goes.
  useEffect(() => {
    if (!enabled) hide()
  }, [enabled, hide])

  // Anything the user does elsewhere dismisses the card; a scroll moves the row away from where the card was placed.
  useEffect(() => {
    // A click or a wheel on the card itself is its own: only what happens elsewhere dismisses it.
    const dismiss = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('.hover-card')) return
      // A focus that goes to a button of the card (a click on it) is not one that goes elsewhere.
      if (event.type === 'blur' && (event as FocusEvent).relatedTarget instanceof Element && ((event as FocusEvent).relatedTarget as Element).closest('.hover-card')) return
      hide()
    }
    const events = ['mousedown', 'keydown', 'wheel', 'blur', 'dragstart', 'contextmenu'] as const
    for (const name of events) window.addEventListener(name, dismiss, true)
    window.addEventListener('scroll', hide, true)
    // The card opens where the pointer is when it is due, not where it entered the row.
    const follow = (event: MouseEvent) => {
      pointerX.current = event.clientX
    }
    window.addEventListener('mousemove', follow, true)
    return () => {
      for (const name of events) window.removeEventListener(name, dismiss, true)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('mousemove', follow, true)
    }
  }, [hide])

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  return { anchor, start, hide, leave, keep, cardLeave }
}

interface CardProps {
  tab: TabItem
  anchor: Anchor
  runtime: TabRuntime | undefined
  sidebarWidth: number
  /** Where the sidebar starts in the window: 0 with the sidebar at the left, further in when it is at the right. */
  sidebarLeft?: number
  /** "Show Hover Preview": the picture of the page, its address and its state join the name. */
  preview: boolean
  /** Setting `tabCardImage`: the preview has its picture of the page. */
  image?: boolean
  /** "Afficher la mémoire de chaque onglet": a line with the memory and processor of the tab's page. Off, nothing is measured. */
  resources: boolean
  /** Setting `tabStateBadges`: the card tells what the page is doing (a failed load, a frozen page). Off, the card is what it was. */
  badges?: boolean
  /** The card's buttons: pin or unpin, sleep, close, copy the address. The sidebar does them and closes the card. */
  onAction?: (action: CardAction) => void
  /** The pointer is on the card (it stays open) or has left it. */
  onEnter?: () => void
  onLeave?: () => void
}

export type CardAction = 'pin' | 'sleep' | 'close' | 'copy'

/** The memory and processor of a tab, measured only while its card is open and only when asked for (see `pollResources`). */
function useTabResources(tabId: string, enabled: boolean): ResourcesReading {
  const [reading, setReading] = useState<ResourcesReading>({ state: 'waiting' })
  useEffect(() => {
    if (!enabled) return
    setReading({ state: 'waiting' })
    return pollResources(
      () => api().tabResources(tabId),
      setReading,
      (error) => console.warn('[hover card] no resources for the tab:', error)
    )
  }, [tabId, enabled])
  return reading
}

/**
 * The bubble of a tab: its name, the word « Épinglé » for a pinned one, and its actions. With the preview on it also has a picture of the page,
 * the address and the state. It stays inside the sidebar (a page view would hide anything beyond it).
 */
export function HoverCard({ tab, anchor, runtime, sidebarWidth, sidebarLeft = 0, preview, image = true, resources, badges = false, onAction, onEnter, onLeave }: CardProps) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  // The picture of the page is asked for when the card shows; most tabs have one, a tab never shown since the launch has none.
  const [thumbnail, setThumbnail] = useState<string | null>(null)
  const reading = useTabResources(tab.id, resources)
  const states = tabStates(badges, runtime)
  // A sleeping tab has no process: the card says so in words ("Mémoire libérée") rather than with dashes.
  const resourcesText = resources ? (states.includes('asleep') ? t('tab-state.memoire-liberee') : resourcesLine(reading)) : ''
  useEffect(() => {
    if (!preview || !image) return
    let live = true
    api()
      .tabThumbnail(tab.id)
      .then((picture) => live && setThumbnail(picture))
      .catch((error: unknown) => console.warn('[hover card] no picture:', error))
    return () => {
      live = false
    }
  }, [tab.id, preview, image])

  // Where the card goes (`cardPlace`, shared/hover-card.ts). The coordinates are the window's; the card is placed in the sidebar, which may itself be moved (the floating copy is inset 5 px).
  useLayoutEffect(() => {
    const box = ref.current
    const parent = box?.offsetParent
    if (!box || !parent) return
    const origin = parent.getBoundingClientRect()
    const { left, top } = cardPlace({ pointerX: anchor.x, row: anchor, card: { width: box.offsetWidth, height: box.offsetHeight }, sidebar: { left: sidebarLeft, width: sidebarWidth }, windowHeight: window.innerHeight })
    setPlace({ left: left - origin.left - parent.clientLeft, top: top - origin.top - parent.clientTop })
  }, [anchor, tab.title, tab.url, thumbnail, sidebarWidth, sidebarLeft, preview, resourcesText])

  // « Épinglé » is the badge beside the name: the status line says the rest.
  const status = preview ? cardStatus({ pinned: false }, runtime, badges) : ''
  const notes = tabStateNotes(states, resources)
  const address = splitAddress(tab.url)
  const name = tabName(tab)

  return (
    // A group named by the tab, not a tooltip: a tooltip holds no control, and the card has its buttons.
    <div ref={ref} className={`hover-card ${preview ? 'preview' : ''} ${onAction ? 'actionable' : ''}`} role="group" aria-labelledby={titleId} onMouseEnter={onEnter} onMouseLeave={onLeave} style={{ left: place?.left ?? CARD_MARGIN, top: place?.top ?? 0, visibility: place ? 'visible' : 'hidden' }}>
      {preview && image && thumbnail && <img className="hover-card-thumb" src={thumbnail} alt="" draggable={false} />}
      <div className="hover-card-head">
        <div id={titleId} className="hover-card-title">{name}</div>
        {tab.pinned && <span className="hover-card-pinned">{t('hover-card.epingle')}</span>}
      </div>
      {preview && (
        <div className="hover-card-url" title={tab.url}>
          <strong>{address.host}</strong>
          {address.rest}
        </div>
      )}
      {status && <div className="hover-card-status">{status}</div>}
      {notes.map((note, i) => (
        <div key={note} className={`hover-card-note ${i === 0 && states.includes('error') ? 'error' : ''}`}>
          {note}
        </div>
      ))}
      {resources && <div className="hover-card-resources">{resourcesText}</div>}
      {onAction && (
        <div className="hover-card-actions">
          <button type="button" onClick={() => onAction('pin')}>{tab.pinned ? t('ctx.desepingler') : t('ctx.epingler')}</button>
          <button type="button" onClick={() => onAction('sleep')} disabled={states.includes('asleep')}>{t('ctx.mettre-en-veille')}</button>
          <button type="button" onClick={() => onAction('copy')}>{t('hover-card.copier-l-adresse')}</button>
          <button type="button" onClick={() => onAction('close')}>{t('ctx.fermer-l-onglet')}</button>
        </div>
      )}
    </div>
  )
}
