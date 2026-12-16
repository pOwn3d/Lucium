// Where the messages (§ 4.9) are drawn: a view of the interface of their own, laid above the page at the middle of its foot, because the page is a native view above
// everything the interface draws (the same reason as the bubble of a link, shared/link-bubble.ts). The view is as big as the stack it holds, and no bigger, so
// that the page stays clickable around it: the stack tells its size (`parseMessagesSize`), and the main process puts the view where `messagesBounds` says.
// The view touches the bottom edge of the page area and is centred on it: the stack is 16 px up from that edge inside it.

import type { BubbleRect } from './link-bubble'

export const MESSAGE_VIEW = {
  /** From the bottom edge of the page. */
  margin: 16,
  /** The transparent band above and beside the stack that its shadow is drawn in (`--ombre`: 32 px of blur, 12 down). Below it the band is the margin: the view stops at the edge of the page area. */
  shadow: 20,
  /** The most the stack can measure, in CSS pixels: a message is one line, three at most (shared/message-queue.ts). */
  maxWidth: 1200,
  maxHeight: 240
} as const

export interface MessagesSize {
  width: number
  height: number
}

/** The size the stack reported (CSS pixels, its shadow band included), or null for anything that is not a plausible one: the view keeps its last size. */
export function parseMessagesSize(raw: unknown): MessagesSize | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { width, height } = raw as Record<string, unknown>
  const ok = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max
  if (!ok(width, MESSAGE_VIEW.maxWidth + MESSAGE_VIEW.shadow * 2) || !ok(height, MESSAGE_VIEW.maxHeight + MESSAGE_VIEW.shadow * 2)) return null
  return { width, height }
}

/** What the view is given before its stack has told its size (the first frame of a new message): room for the widest, so that nothing is cut while it lays itself out. */
export const MESSAGES_FIRST_SIZE: MessagesSize = { width: MESSAGE_VIEW.maxWidth + MESSAGE_VIEW.shadow * 2, height: MESSAGE_VIEW.maxHeight + MESSAGE_VIEW.shadow * 2 }

/**
 * The bounds of the view for a stack of `size` (points: the CSS size times the zoom `k` of the interface) at the foot of `page` (the page area, in points of the
 * window): centred on the page, its bottom edge that of the page area. Never wider or higher than the page, so never over the sidebar. Null while the stack is empty.
 */
export function messagesBounds(page: BubbleRect, size: MessagesSize = MESSAGES_FIRST_SIZE, k = 1, at: 'foot' | 'middle' = 'foot'): BubbleRect | null {
  if (size.width === 0 || size.height === 0) return null
  const width = Math.max(0, Math.min(Math.round(size.width * k), page.width))
  const height = Math.max(0, Math.min(Math.round(size.height * k), page.height))
  const below = at === 'middle' ? Math.round((page.height - height) / 2) : 0
  return { x: page.x + Math.round((page.width - width) / 2), y: page.y + page.height - height - below, width, height }
}
