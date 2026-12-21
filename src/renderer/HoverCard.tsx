import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { tabName, type TabItem, type TabRuntime } from '@shared/model'
import type { TabCardEntry, TabCardSnapshot, UiSnapshot } from '@shared/ipc'
import { cardStatus, formatMemory, pollResources, resourcesLine, splitAddress, type ResourcesReading } from '@shared/hover-card'
import { tabCardIcon, tabCardSlots, type TabCardAnchor, type TabCardCommand } from '@shared/tab-card'
import { tabStateNotes, tabStates } from '@shared/tab-state'
import { api } from './api'
import { t } from '@shared/i18n'
import { Icon } from './ui/Icon'

/** How long the pointer rests on a tab before its card appears (0.5 s, mockup N05 of the sidebar redesign). */
export const HOVER_DELAY_MS = 500
/** How long the pointer rests on a closed folder before the card of its tabs appears (1.5 s, mockups I01 and I02): a folder is crossed far more often than it is meant. */
export const FOLDER_HOVER_DELAY_MS = 1500
/** Moving to the next tab soon after a card disappeared shows the next card almost at once, like a tooltip that is already "warm". */
const WARM_DELAY_MS = 120
const WARM_WINDOW_MS = 450
/** While a card is there, another row takes its place only once the pointer rests on it: a pointer going to the card crosses rows. */
export const SWITCH_DELAY_MS = 250
/** How long the card stays after the pointer leaves its row, so that it can be reached (its buttons). */
const CARD_LEAVE_GRACE_MS = 220
/** How long the pointer rests on a button of the card before its bubble says what it does. */
export const CARD_TIP_DELAY_MS = 400
/** How long the focus given back to a row by Escape opens no card. */
const QUIET_MS = 100

interface Anchor {
  /** The tab; with `folder`, the closed folder (its card lists its tabs). */
  tabId: string
  folder?: true
  top: number
  bottom: number
  /** The two sides of the sidebar the row is in: the card goes against the one that faces the page. */
  left: number
  right: number
}

/** The keyboard going from the row of the card into the card: Tab, alone; for the card of a folder also the down arrow (mockup I01, note 6). */
const tabIntoCard = (event: Event, tabId: string | null, folder = false): boolean => {
  if (tabId === null || !(event instanceof KeyboardEvent) || !(event.key === 'Tab' || (folder && event.key === 'ArrowDown')) || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false
  return event.target instanceof Element && event.target.closest('[data-id]')?.getAttribute('data-id') === tabId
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
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shownTab = useRef<string | null>(null)
  const shownFolder = useRef(false)
  const onCard = useRef(false)
  const quiet = useRef<ReturnType<typeof setTimeout> | null>(null)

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
    shownFolder.current = false
    onCard.current = false
    setAnchor(null)
  }, [cancel])

  const closeSoon = useCallback(() => {
    cancel(closing)
    closing.current = setTimeout(hide, CARD_LEAVE_GRACE_MS)
  }, [cancel, hide])
  // The pointer left the row: the card stays a moment, long enough to reach it. A row only crossed on the way gets no card, and a row
  // that loses the focus to the card changes nothing while the card holds.
  const leave = useCallback(() => {
    if (!visible.current) return hide()
    cancel(timer)
    if (!onCard.current) closeSoon()
  }, [cancel, closeSoon, hide])
  // The card holds (pointer, keyboard or menu on it): it stays, and no other row takes its place.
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

  /**
   * `folder`: the row is a closed folder, and the card lists its tabs. `now`: the keyboard came to the row, the card shows without waiting
   * (the pointer waits, like for a tab).
   */
  const start = useCallback((tabId: string, row: HTMLElement, { folder = false, now = false }: { folder?: boolean; now?: boolean } = {}) => {
    cancel(timer)
    cancel(closing)
    // Setting `tabCard`: off, resting on a row shows nothing. The focus Escape gives back to a row opens nothing either.
    if (!enabled || quiet.current) return
    onCard.current = false
    // Back on the row of the card that is there: it stays where it is.
    if (shownTab.current === tabId && shownFolder.current === folder) return
    // A closed folder keeps its own long delay even right after a card went: the warm window is for walking down a list of tabs.
    const delay = now ? 0 : visible.current ? SWITCH_DELAY_MS : folder ? FOLDER_HOVER_DELAY_MS : Date.now() - hiddenAt.current < WARM_WINDOW_MS ? WARM_DELAY_MS : HOVER_DELAY_MS
    timer.current = setTimeout(() => {
      const rect = row.getBoundingClientRect()
      const sidebar = (row.closest('.sidebar') ?? row).getBoundingClientRect()
      visible.current = true
      shownTab.current = tabId
      shownFolder.current = folder
      setAnchor({ tabId, ...(folder ? { folder: true as const } : {}), top: rect.top, bottom: rect.bottom, left: sidebar.left, right: sidebar.right })
    }, delay)
  }, [cancel, enabled])

  /** Gives the focus back to the row of the card that Escape closed, without opening it again. */
  const refocus = useCallback((row: HTMLElement) => {
    cancel(quiet)
    quiet.current = setTimeout(() => (quiet.current = null), QUIET_MS)
    row.focus()
  }, [cancel])

  // Turned off while a card is there: it goes.
  useEffect(() => {
    if (!enabled) hide()
  }, [enabled, hide])

  // Anything the user does elsewhere dismisses the card; a scroll moves the row away from where the card was placed.
  useEffect(() => {
    const dismiss = (event: Event) => {
      // A click in the view of the card takes the focus from this one: that is not going elsewhere.
      if (event.type === 'blur' && onCard.current) return
      if (tabIntoCard(event, shownTab.current, shownFolder.current)) {
        event.preventDefault()
        onCard.current = true
        cancel(closing)
        api().tabCardFocus()
        return
      }
      hide()
    }
    const events = ['mousedown', 'keydown', 'wheel', 'blur', 'dragstart', 'contextmenu'] as const
    for (const name of events) window.addEventListener(name, dismiss, true)
    window.addEventListener('scroll', hide, true)
    return () => {
      for (const name of events) window.removeEventListener(name, dismiss, true)
      window.removeEventListener('scroll', hide, true)
    }
  }, [cancel, hide])

  useEffect(
    () => () => {
      for (const pending of [timer, closing, quiet]) if (pending.current) clearTimeout(pending.current)
    },
    []
  )

  return { anchor, start, hide, leave, keep, cardLeave, refocus }
}

/**
 * The sidebar's side of the card: it says to the main process which row the card is for (the card is drawn in a view of its own, over the page), and
 * follows what the main process says of it (held by the pointer, closed by a command or by Escape).
 */
export function useTabCardLink(hover: ReturnType<typeof useHoverCard>, snapshot: UiSnapshot, { right, dragging, list }: { right: boolean; dragging: boolean; list: { current: HTMLElement | null } }): void {
  const { anchor, keep, cardLeave, hide, refocus } = hover
  const wanted = dragging ? null : anchor
  const sent = useRef(false)
  useEffect(() => {
    if (!wanted) {
      if (sent.current) api().tabCard(null)
      sent.current = false
      return
    }
    sent.current = true
    api().tabCard({ tabId: wanted.tabId, ...(wanted.folder ? { folder: true as const } : {}), top: wanted.top, edge: right ? wanted.left : wanted.right, side: right ? 'left' : 'right' })
  }, [wanted, right])
  // The sidebar goes (hidden, space changed): its card goes with it.
  useEffect(
    () => () => {
      if (sent.current) api().tabCard(null)
      sent.current = false
    },
    []
  )

  const held = snapshot.tabCard?.held === true && snapshot.tabCard.tabId === anchor?.tabId && snapshot.tabCard.folder === anchor?.folder
  const wasHeld = useRef(false)
  useEffect(() => {
    if (held === wasHeld.current) return
    wasHeld.current = held
    if (held) keep()
    else cardLeave()
  }, [held, keep, cardLeave])

  const dismissed = snapshot.tabCardDismissed
  const seen = useRef(dismissed?.count ?? 0)
  useEffect(() => {
    if (!dismissed || dismissed.count === seen.current) return
    seen.current = dismissed.count
    hide()
    if (dismissed.tabId === undefined) return
    const row = [...(list.current?.querySelectorAll<HTMLElement>('[data-id]') ?? [])].find((element) => element.getAttribute('data-id') === dismissed.tabId)
    const target = row?.querySelector<HTMLElement>('.tab-main') ?? row
    if (target) refocus(target)
  }, [dismissed, hide, refocus, list])
}

interface CardProps {
  tab: TabItem
  runtime: TabRuntime | undefined
  /** "Show Hover Preview": the address of the page and its state join the name. */
  preview: boolean
  /** Setting `tabCardImage`: the card has its picture of the page. */
  image?: boolean
  /** "Afficher la mémoire de chaque onglet": the memory of the tab's page, the processor in the bubble of the line. Off, nothing is measured. */
  resources: boolean
  /** Setting `tabStateBadges`: the card tells what the page is doing (a failed load, a frozen page). */
  badges?: boolean
  /** The buttons of the card, as the main process gives them: the actions that apply to the tab, then « Fermer ». */
  entries?: TabCardEntry[]
  /** The keyboard was given to the card. */
  keyboard?: TabCardSnapshot['keyboard']
  /** The menu of the fifth place is open. */
  menu?: TabCardSnapshot['menu']
  onRun?: (command: TabCardCommand | 'more', anchor: TabCardAnchor) => void
  onEscape?: () => void
  /** The pointer is on the card (it stays open) or has left it. */
  onPointer?: (inside: boolean) => void
}

/** The memory and processor of a tab, measured only while its card is open and only when asked for (see `pollResources`). */
export function useTabResources(tabId: string, enabled: boolean): ResourcesReading {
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

/** The icon of a button: what it will do to the tab as it is now. */
export const iconOf = (command: TabCardCommand | 'more', tab: TabItem, runtime: TabRuntime | undefined): string =>
  tabCardIcon(command, { pinned: tab.pinned, asleep: !!runtime && !runtime.awake, muted: runtime?.muted === true })

/** The line under the name of a card: the site (« Show Hover Preview »), what the page is doing, and its memory. */
export function cardLine(tab: TabItem, runtime: TabRuntime | undefined, reading: ResourcesReading, { preview, resources, badges }: { preview: boolean; resources: boolean; badges: boolean }): string {
  // A sleeping tab has no process: the card says so in words ("Mémoire libérée") rather than with dashes.
  const asleep = tabStates(badges, runtime).includes('asleep')
  const memory = !resources ? '' : asleep ? t('tab-state.memoire-liberee') : reading.state === 'read' && reading.resources ? formatMemory(reading.resources.memoryMb) : reading.state === 'waiting' ? '…' : '—'
  // « Épinglé » is the badge beside the name: the status says the rest.
  const status = preview ? cardStatus({ pinned: false }, runtime, badges) : ''
  return [preview ? splitAddress(tab.url).host : '', status, memory].filter(Boolean).join(' · ')
}

interface Tip {
  command: TabCardCommand | 'more'
  text: string
  keys?: string[] | undefined
  /** The middle of the button, and the top of the bar, both from the card's own left and top. */
  x: number
  y: number
}

/** The bar of the card: the buttons, and the bubble of the one under the pointer or the keyboard, drawn in the card itself (a view cannot draw outside its box). */
function Actions({ tab, runtime, entries, menu, onRun }: { tab: TabItem; runtime: TabRuntime | undefined; entries: TabCardEntry[]; menu: boolean; onRun: NonNullable<CardProps['onRun']> }) {
  const [tip, setTip] = useState<Tip | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const forget = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setTip(null)
  }
  useEffect(() => forget, [])
  // The bubble stays inside the card.
  useLayoutEffect(() => {
    const element = bubble.current
    const room = bar.current?.offsetWidth ?? 0
    if (!element || !tip) return
    element.style.left = `${Math.max(4, Math.min(tip.x - element.offsetWidth / 2, room - element.offsetWidth - 4))}px`
  }, [tip])

  const { shown, more } = tabCardSlots(entries.filter((entry) => entry.id !== 'close'))
  const close = entries.find((entry) => entry.id === 'close')
  const button = (command: TabCardCommand | 'more', label: string, keys?: string[]) => {
    const show = (element: HTMLElement, wait: number) => {
      forget()
      const next: Tip = { command, text: label, keys, x: element.offsetLeft + element.offsetWidth / 2, y: element.offsetTop }
      if (wait === 0) setTip(next)
      else timer.current = setTimeout(() => setTip(next), wait)
    }
    return (
      <button
        key={command}
        type="button"
        data-command={command}
        className={`tab-card-button ${command === 'close' ? 'close' : ''}`}
        aria-label={label}
        // The bubble that shows this name is drawn by the card itself: a `title` would leave the view and add a second one.
        data-tip={label}
        aria-haspopup={command === 'more' || command === 'move' || command === 'remind' ? 'menu' : undefined}
        aria-expanded={command === 'more' && menu ? true : undefined}
        onMouseEnter={(e: ReactMouseEvent<HTMLButtonElement>) => show(e.currentTarget, CARD_TIP_DELAY_MS)}
        onMouseLeave={forget}
        onFocus={(e: FocusEvent<HTMLButtonElement>) => e.currentTarget.matches(':focus-visible') && show(e.currentTarget, 0)}
        onBlur={forget}
        onClick={(e) => {
          forget()
          const { x, y, width, height } = e.currentTarget.getBoundingClientRect()
          onRun(command, { x, y, width, height })
        }}
      >
        <Icon name={iconOf(command, tab, runtime)} />
      </button>
    )
  }
  return (
    <div ref={bar} className="hover-card-actions" role="group" aria-label={t('tab-card.actions')}>
      {shown.map((entry) => button(entry.id, entry.label, entry.keys))}
      {more.length > 0 && button('more', t('toolbar.plus-d-actions'))}
      {close && button('close', close.label, close.keys)}
      {tip && (
        <div ref={bubble} className="tab-card-tip" role="tooltip" style={{ top: tip.y }}>
          {tip.text}
          {tip.keys && <kbd>{tip.keys.join('')}</kbd>}
        </div>
      )}
    </div>
  )
}

/**
 * The card of a tab (mockups J01 and J02): its picture, its name, the word « Épinglé » for a pinned one, one line for the site and the memory, and its
 * buttons. It is drawn in a view of its own beside the sidebar (tab-card.tsx).
 */
export function HoverCard({ tab, runtime, preview, image = true, resources, badges = false, entries, keyboard = false, menu = false, onRun, onEscape, onPointer }: CardProps) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  // The picture of the page is asked for when the card shows; most tabs have one, a tab never shown since the launch has none.
  const [thumbnail, setThumbnail] = useState<string | null>(null)
  const reading = useTabResources(tab.id, resources)
  const states = tabStates(badges, runtime)
  const asleep = states.includes('asleep')
  useEffect(() => {
    if (!image) return
    let live = true
    api()
      .tabThumbnail(tab.id)
      .then((picture) => live && setThumbnail(picture))
      .catch((error: unknown) => console.warn('[hover card] no picture:', error))
    return () => {
      live = false
    }
  }, [tab.id, image])

  // Asked for by the keyboard: the first button takes the focus.
  useEffect(() => {
    if (keyboard) ref.current?.querySelector<HTMLButtonElement>('.tab-card-button')?.focus()
  }, [keyboard])

  const line = cardLine(tab, runtime, reading, { preview, resources, badges })
  const bubble = [preview ? tab.url : '', resources && !asleep ? resourcesLine(reading) : ''].filter(Boolean).join('\n')

  return (
    // A group named by the tab, not a tooltip: a tooltip holds no control, and the card has its buttons.
    <div ref={ref} className={`hover-card ${preview ? 'preview' : ''}`} role="group" aria-labelledby={titleId} onMouseEnter={() => onPointer?.(true)} onMouseLeave={() => onPointer?.(false)} onKeyDown={(e) => e.key === 'Escape' && onEscape?.()}>
      {image && thumbnail && <img className="hover-card-thumb" src={thumbnail} alt="" draggable={false} />}
      <div className="hover-card-body">
        <div className="hover-card-head">
          <div id={titleId} className="hover-card-title">{tabName(tab)}</div>
          {tab.pinned && <span className="hover-card-pinned">{t('hover-card.epingle')}</span>}
        </div>
        {line && (
          <div className={`hover-card-line ${resources ? 'hover-card-resources' : ''}`} title={bubble || undefined}>
            {line}
          </div>
        )}
        {tabStateNotes(states, resources).map((note, i) => (
          <div key={note} className={`hover-card-note ${i === 0 && states.includes('error') ? 'error' : ''}`}>
            {note}
          </div>
        ))}
      </div>
      {entries && onRun && <Actions tab={tab} runtime={runtime} entries={entries} menu={menu} onRun={onRun} />}
    </div>
  )
}
