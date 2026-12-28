// The address of a hovered link (docs/refonte/SPEC.md § 6.2): a bubble at the bottom left of the page, while the pointer is on the link only, on the surface of
// the interface with its shadow (the shape of a message, § 4.9: 40 px high, corners 10, a text of 13 px on one line, 12 px from the edges of the page). What it
// says and where it goes are worked out here; the view that draws it is main/shell/link-bubble.ts.

export const LINK_BUBBLE = {
  /** From the left and bottom edges of the page (§ 4.9). */
  margin: 12,
  height: 40,
  /** The transparent band around the bubble that its shadow is drawn in (`--ombre`: 32 px of blur, 12 down). */
  shadow: 20,
  /** The bubble never takes more than this share of the width of the page: a long address is cut with « … ». */
  share: 0.5,
  /** The most characters of an address the bubble is given: the rest could never be seen. */
  chars: 400
} as const

export interface BubbleRect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * What the bubble says for the address Chromium gives for the link under the pointer: the address itself, whole (the host is what a person checks before a
 * click), without the characters that cannot be drawn, at most `LINK_BUBBLE.chars` characters. Null for no link (the pointer left it: '' from the engine).
 */
export function linkBubbleText(url: unknown): string | null {
  if (typeof url !== 'string') return null
  const line = url.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').trim()
  if (line === '') return null
  // The internal addresses (lucium:, lucium-error:, lucium-ui:…) are the shell's own: a person has nothing to check in them (graphiste 1.4).
  if (/^lucium(?:-[a-z]+)?:/i.test(line)) return null
  const shown = withoutCredentials(line)
  return shown.length > LINK_BUBBLE.chars ? `${shown.slice(0, LINK_BUBBLE.chars - 1)}…` : shown
}

/** The longest host the bubble writes whole: a longer one is cut by its start, its end being the domain that says whose site it is. */
const HOST_CHARS = 60

/**
 * The address without the name and the password written before the host (`https://accounts.google.com:x@evil.example/` must not read as
 * Google's), and with a long host cut by its start: the bubble cuts what does not fit by its end.
 */
function withoutCredentials(line: string): string {
  if (!URL.canParse(line)) return line
  const url = new URL(line)
  if (url.username === '' && url.password === '' && url.host.length <= HOST_CHARS) return line
  url.username = ''
  url.password = ''
  const host = url.host
  return host.length <= HOST_CHARS ? url.href : url.href.replace(host, `…${host.slice(1 - HOST_CHARS)}`)
}

/** The widest the bubble may be on a page `pageWidth` wide (its shadow band not counted). */
export const linkBubbleMaxWidth = (pageWidth: number): number => Math.max(0, Math.floor(pageWidth * LINK_BUBBLE.share))

/**
 * Where the view of the bubble goes, its shadow band included, for a page at `page` (coordinates of the window) and a bubble `width` wide: at the bottom left
 * of the page, 12 px from its edges. When the pointer is where the bubble would be (a link at the foot of the page), it goes to the bottom right, so that it
 * never sits under the pointer: the pointer would leave the link for the bubble and the bubble would go, again and again.
 */
export function linkBubbleBounds(page: BubbleRect, width: number, pointer?: { x: number; y: number }): BubbleRect {
  const inner = Math.min(width, linkBubbleMaxWidth(page.width))
  const { margin, height, shadow } = LINK_BUBBLE
  const top = page.y + page.height - margin - height
  const left = page.x + margin
  const under = (x: number): boolean => pointer !== undefined && pointer.x >= x && pointer.x < x + inner && pointer.y >= top && pointer.y < top + height
  const x = under(left) ? page.x + page.width - margin - inner : left
  return { x: x - shadow, y: top - shadow, width: inner + shadow * 2, height: height + shadow * 2 }
}
