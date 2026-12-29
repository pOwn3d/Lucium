// One tooltip for the whole window (the capsule of tooltip.ts). The controls of the bars name theirs with `tipProps`; everything else names it with the plain attribute
// `title`, or `data-tip` where the control has a bubble at the foot of the sidebar. Here one listener on the document draws all of them, so that a panel, a row and a
// button say their name in the same box, after the same wait, and at once under the keyboard, which the system's own tooltip never answers.
//
// A name cut by its row (`text-overflow: ellipsis`) with no tooltip of its own shows the whole of it, whatever the row is.

import { TOOLTIP, type TooltipRequest } from '@shared/ipc'
import { TOOLTIP_TEXT_MAX } from '@shared/tooltip'
import { armTip, dismissTooltip, drawTipsWith, hideTooltip, tipArmed, tipDelay, tipPoint, type Spot } from './tooltip'

/** How far up from the pointer a cut name is looked for: the text, its span, the row. */
const CUT_DEPTH = 4

interface Named {
  control: Element
  text: string
  detail?: string
}

const short = (text: string | null | undefined): string | null => {
  const read = text?.trim() ?? ''
  return read !== '' && read.length <= TOOLTIP_TEXT_MAX ? read : null
}

/** The words of a `title`: a second line is the quieter one of the capsule; more lines, or a page of text, are left to the system. */
function wordsOf(control: Element): Omit<Named, 'control'> | null {
  const lines = (control.getAttribute('data-tip') ?? control.getAttribute('title') ?? '').split('\n').filter((line) => line.trim() !== '')
  const text = short(lines[0])
  if (text === null || lines.length > 2) return null
  const detail = short(lines[1])
  return lines.length === 2 && detail === null ? null : { text, ...(detail === null ? {} : { detail }) }
}

/** The name that `at` belongs to, when its box cuts it. A row whose card shows the whole title (`data-carded="yes"`) says nothing here. */
function cutName(at: Element): Named | null {
  let control: Element | null = at
  for (let depth = 0; control !== null && depth < CUT_DEPTH; depth++, control = control.parentElement) {
    if (control.scrollWidth <= control.clientWidth || getComputedStyle(control).textOverflow !== 'ellipsis') continue
    const text = control.closest('[data-carded]')?.getAttribute('data-carded') === 'yes' ? null : short(control.textContent)
    return text === null ? null : { control, text }
  }
  return null
}

/** What the capsule says for the element under the pointer: the nearest name given, else the one that is cut. */
function namedAt(at: Element): Named | null {
  const control = at.closest('[title], [data-tip]')
  if (control && control.namespaceURI === 'http://www.w3.org/1999/xhtml' && control.tagName !== 'IFRAME') {
    const words = wordsOf(control)
    if (words) return { control, ...words }
    if (control.hasAttribute('title')) return null
  }
  return cutName(at)
}

/** Under the control, or over the strip it stands in when that one keeps its own names clear (`data-tip-above`: the foot of the sidebar, under the name of the space). */
function spotOf(control: Element): Spot {
  const box = control.getBoundingClientRect()
  const strip = control.closest('[data-tip-above]')
  return strip ? { x: (box.left + box.right) / 2, y: strip.getBoundingClientRect().top, side: 'above' } : tipPoint({ x: 0, y: 0 }, box)
}

/** The least room left between a capsule drawn in the page and the edges of the window. */
const EDGE = 4

/**
 * Draws the capsules in the page itself, for the windows the shell draws none for (the Settings, the task manager, « À propos », a page of the interface in a tab)
 * and for the floating sidebar, whose own coordinates are not the window's. A popover, so that it stands over a dialog as well.
 */
function pageCapsule(doc: Document): (request: TooltipRequest | null) => void {
  let box: HTMLElement | null = null
  return (request) => {
    box?.remove()
    box = null
    if (!request) return
    box = doc.createElement('div')
    box.className = 'page-tip'
    // Read already by the name of the control: a second reading would repeat it.
    box.setAttribute('aria-hidden', 'true')
    box.setAttribute('popover', 'manual')
    const line = (className: string, text: string): void => {
      const part = doc.createElement('span')
      part.className = className
      part.textContent = text
      box!.append(part)
    }
    line('page-tip-text', request.text)
    if (request.keys?.length) line('page-tip-keys', request.keys.join(request.keys.some((key) => key.length > 1) ? '+' : ''))
    if (request.detail) line('page-tip-detail', request.detail)
    doc.body.append(box)
    box.showPopover?.()
    const { width, height } = box.getBoundingClientRect()
    const { clientWidth, clientHeight } = doc.documentElement
    const beside = request.side === 'left' || request.side === 'right'
    const left = beside ? (request.side === 'right' ? request.x + TOOLTIP.offsetY : request.x - TOOLTIP.offsetY - width) : request.x - width / 2
    const under = request.y + TOOLTIP.offsetY
    const over = (request.side === 'above' ? request.y : (request.top ?? request.y)) - TOOLTIP.offsetY - height
    const top = beside ? request.y - height / 2 : request.side === 'above' || (under + height > clientHeight && over >= 0) ? over : under
    box.style.left = `${Math.round(Math.max(EDGE, Math.min(left, clientWidth - width - EDGE)))}px`
    box.style.top = `${Math.round(Math.max(EDGE, top))}px`
  }
}

/** Listens on the document; the returned function stops it. `inPage`: the capsules are drawn by the page (`pageCapsule`), not by the shell. */
export function installTips({ inPage = false, doc = document }: { inPage?: boolean; doc?: Document } = {}): () => void {
  if (inPage) drawTipsWith(pageCapsule(doc))
  let current: Element | null = null
  /** The `title` of the control, emptied while the pointer is on it: the system would draw its own bubble over the capsule. */
  let taken: string | null = null

  const release = (): void => {
    if (current === null) return
    // Drawn again meanwhile with another title, or with none (a sleeping tab that woke), the control keeps what it was given.
    if (taken !== null && current.getAttribute('title') === '') current.setAttribute('title', taken)
    current = null
    taken = null
    hideTooltip()
  }
  const over = (event: Event): void => {
    const at = event.target
    if (!(at instanceof Element)) return
    // Still on the control the capsule is for (its title is empty meanwhile), and not on one inside it that has its own.
    const inner = at.closest('[title], [data-tip]')
    if (current?.contains(at) && (inner === null || inner === current || !current.contains(inner))) return
    release()
    // A control with a capsule of its own (`tipProps`) has armed it by now.
    if (tipArmed()) return
    const named = namedAt(at)
    if (!named) return
    current = named.control
    armTip({ text: named.text, ...(named.detail === undefined ? {} : { detail: named.detail }) }, () => spotOf(named.control), named.control, tipDelay())
    if (named.control.hasAttribute('title')) {
      taken = named.control.getAttribute('title')
      named.control.setAttribute('title', '')
    }
  }
  const out = (event: Event): void => {
    if ((event as MouseEvent).relatedTarget === null) release()
  }
  const focus = (event: Event): void => {
    const at = event.target
    if (!(at instanceof Element) || !at.matches(':focus-visible') || tipArmed()) return
    // The title stays in place: a screen reader reads it, and the system draws nothing for the keyboard.
    const words = at.matches('[title], [data-tip]') ? wordsOf(at) : null
    if (words) armTip(words, () => spotOf(at), at, 0)
  }
  const blur = (): void => {
    if (current === null) hideTooltip()
  }
  const press = (): void => {
    if (tipArmed()) dismissTooltip()
  }

  doc.addEventListener('mouseover', over)
  doc.addEventListener('mouseout', out)
  doc.addEventListener('mousedown', press, true)
  doc.addEventListener('scroll', press, true)
  doc.addEventListener('focusin', focus)
  doc.addEventListener('focusout', blur)
  return () => {
    release()
    if (inPage) drawTipsWith(null)
    doc.removeEventListener('mouseover', over)
    doc.removeEventListener('mouseout', out)
    doc.removeEventListener('mousedown', press, true)
    doc.removeEventListener('scroll', press, true)
    doc.removeEventListener('focusin', focus)
    doc.removeEventListener('focusout', blur)
  }
}
