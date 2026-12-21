// The card of a hovered tab (mockups J01 to J04): the actions it can carry, how many places it has and where its view goes. Pure: no Electron.

/**
 * The actions a person can put on the card, besides « Fermer l’onglet », which is always there, alone at the right. All of them exist in the right-click
 * menu of a tab or in the menus of the application: the main process runs that same command (main/shell/tab-card-actions.ts).
 */
export const TAB_CARD_ACTIONS = ['pin', 'sleep', 'copy', 'duplicate', 'reload', 'mute', 'readLater', 'bookmark', 'split', 'little', 'move', 'remind', 'archive', 'share'] as const
export type TabCardActionId = (typeof TAB_CARD_ACTIONS)[number]
/** What the card can be asked to do: an action of the list, or close. */
export type TabCardCommand = TabCardActionId | 'close'

export const TAB_CARD_DEFAULT: readonly TabCardActionId[] = ['pin', 'sleep', 'copy']
/** The places of the bar, « Fermer » not counted. */
export const TAB_CARD_SLOTS = 5

export const isTabCardAction = (value: unknown): value is TabCardActionId => (TAB_CARD_ACTIONS as readonly unknown[]).includes(value)

/** The icon of a command: what it will do to the tab as it is now. The card draws it on its button, the menu of the fifth place before the label. */
export function tabCardIcon(command: TabCardCommand | 'more', tab: { pinned: boolean; asleep: boolean; muted: boolean }) {
  const icons = {
    pin: tab.pinned ? 'pin-off' : 'pin',
    sleep: tab.asleep ? 'sun' : 'sleep',
    copy: 'copy',
    duplicate: 'tab',
    reload: 'reload',
    mute: tab.muted ? 'sound' : 'muted',
    readLater: 'book',
    bookmark: 'bookmark',
    split: 'split',
    little: 'mini-window',
    move: 'space',
    remind: 'remind',
    archive: 'archive',
    share: 'share',
    close: 'close',
    more: 'more'
  } as const
  return icons[command]
}

/** The saved list, cleaned: known actions, once each, in the order given. A value that is no list gives the default; an empty list stays empty. */
export function cleanTabCardActions(raw: unknown): TabCardActionId[] {
  if (!Array.isArray(raw)) return [...TAB_CARD_DEFAULT]
  return [...new Set(raw.filter(isTabCardAction))]
}

/** Up to five actions are all on the bar; beyond, four stay and the fifth place opens the others (« Plus d’actions »). */
export function tabCardSlots<T>(actions: readonly T[]): { shown: T[]; more: T[] } {
  if (actions.length <= TAB_CARD_SLOTS) return { shown: [...actions], more: [] }
  return { shown: actions.slice(0, TAB_CARD_SLOTS - 1), more: actions.slice(TAB_CARD_SLOTS - 1) }
}

/** `list` with the entry at `from` moved to `to`; unchanged when either is outside it. */
export function moveEntry<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list]
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return next
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export const TAB_CARD = {
  width: 280,
  /** The card of a closed folder is wider: a title and a host on two lines (mockup I01). */
  folderWidth: 300,
  /** The transparent band the shadow is drawn in, on every side but the one against the sidebar: a view takes the clicks of its whole box. */
  shadow: 20,
  /** The card starts this much above its row. */
  lift: 2,
  /** The least room kept above and below the card. */
  margin: 6,
  /** The most a card can measure, in CSS pixels. */
  maxWidth: 320,
  maxHeight: 520
} as const

export type TabCardSide = 'left' | 'right'
export type TabCardSize = { width: number; height: number }
/** The room taken before the card has told its height (that of a card without picture): it says its own as soon as it is drawn. */
export const TAB_CARD_FIRST_SIZE: TabCardSize = { width: TAB_CARD.width, height: 200 }

/**
 * What the sidebar says of the card it wants: the tab, the top of its row, and the edge of the sidebar that faces the page (`side`: where the card goes
 * from that edge). CSS pixels of the sidebar's view.
 */
export interface TabCardRequest {
  /** The tab; with `folder`, the id of the closed folder the card is for (the card of its tabs, shared/folder-hover-card.ts). */
  tabId: string
  /** The card is the one of a closed folder: it has no button, only its list of tabs. */
  folder?: true
  top: number
  edge: number
  side: TabCardSide
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= -10_000 && value <= 100_000
const isTabId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 100

export function parseTabCardRequest(raw: unknown): TabCardRequest | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { tabId, folder, top, edge, side } = raw as Record<string, unknown>
  if (!isTabId(tabId) || !isNumber(top) || !isNumber(edge) || (side !== 'left' && side !== 'right') || (folder !== undefined && folder !== true)) return null
  return { tabId, ...(folder === true ? { folder } : {}), top, edge, side }
}

export function parseTabCardSize(raw: unknown): TabCardSize | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { width, height } = raw as Record<string, unknown>
  const ok = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= max
  return ok(width, TAB_CARD.maxWidth) && ok(height, TAB_CARD.maxHeight) ? { width, height } : null
}

/** A button of the card, in the CSS pixels of the card's view: the menu it opens hangs under it. */
export type TabCardAnchor = { x: number; y: number; width: number; height: number }

/** The message of a click on the card: the tab it is for, what to do, and the button (for the actions that open a menu; `more`: the fifth place). */
export function parseTabCardRun(raw: unknown): { tabId: string; command: TabCardCommand | 'more' | 'open'; anchor: TabCardAnchor | null; target?: string } | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { tabId, command, anchor, target } = raw as Record<string, unknown>
  if (!isTabId(tabId) || !(command === 'close' || command === 'more' || command === 'open' || isTabCardAction(command))) return null
  // « open » is the card of a folder showing one of its tabs: it names that tab, and only it does.
  if ((command === 'open') !== (target !== undefined) || (target !== undefined && !isTabId(target))) return null
  if (anchor === undefined || anchor === null) return { tabId, command, anchor: null, ...(target !== undefined ? { target } : {}) }
  if (typeof anchor !== 'object') return null
  const { x, y, width, height } = anchor as Record<string, unknown>
  if (!isNumber(x) || !isNumber(y) || !isNumber(width) || !isNumber(height)) return null
  return { tabId, command, anchor: { x, y, width, height }, ...(target !== undefined ? { target } : {}) }
}

/**
 * The box of the card's view, in points of the window: against the edge of the sidebar, on the side of the page (it never covers the sidebar), level with
 * its row, and lifted when it would run off the foot of the window. `origin` is where the sidebar's view starts in the window, `k` the zoom of the interface.
 */
export function tabCardBounds({ request, origin, k, size, window }: { request: TabCardRequest; origin: { x: number; y: number }; k: number; size: TabCardSize; window: { width: number; height: number } }): { x: number; y: number; width: number; height: number } {
  const width = Math.round(size.width * k)
  const height = Math.round(size.height * k)
  const shadow = Math.round(TAB_CARD.shadow * k)
  const margin = Math.round(TAB_CARD.margin * k)
  const edge = origin.x + Math.round(request.edge * k)
  const wanted = origin.y + Math.round((request.top - TAB_CARD.lift) * k)
  const top = Math.max(margin, Math.min(wanted, window.height - height - margin))
  const x = request.side === 'right' ? edge : edge - width - shadow
  const y = Math.max(0, top - shadow)
  return { x, y, width: width + shadow, height: top - y + height + shadow }
}
