// The tooltip (mock-up W01): a small dark box that shows after the pointer has rested on a control, at once on the keyboard's focus. The UI only says WHAT and WHERE; the shell
// draws it in a window of its own (see main/shell/tooltip.ts), because a capsule that drops below the toolbar must overlap the page.

import type { FocusEvent, MouseEvent } from 'react'
import { TOOLTIP, type TooltipRequest } from '@shared/ipc'
import { MEDIA_PLAYER } from '@shared/media-player'
import { api } from './api'

let timer: ReturnType<typeof setTimeout> | null = null
let visible = false
/** When the last capsule that was on screen went: the next one, within TOOLTIP.warmMs, does not wait. */
let hiddenAt = Number.NEGATIVE_INFINITY
/** The control the pointer is resting on (its text), once armed: moving inside it does not start the wait again. */
let armedFor: string | null = null
/** Whether a capsule waits or shows: the delegate of the native titles (tip-delegate.ts) leaves a control that has its own alone. */
export const tipArmed = (): boolean => armedFor !== null

/** What draws a capsule (null puts it away): the window of the shell, or the page itself in a window that has none (`drawInPage`, tip-delegate.ts). */
type Draw = (request: TooltipRequest | null) => void
const byShell: Draw = (request) => api().tooltip(request)
let draw: Draw = byShell
export function drawTipsWith(own: Draw | null): void {
  hideTooltip()
  draw = own ?? byShell
}

/** Watches the document while a capsule is armed, to put it away when its control leaves the document. */
let watcher: MutationObserver | null = null

/**
 * Puts the capsule away when `control` is taken out of the document. A control that disappears under the pointer (a button of the media player when
 * the sound stops, a tile whose tab closes, a button that a narrower window folds away) gets no `mouseleave` and no `blur`: nothing else would
 * hide its capsule, which the main process draws in a window of its own.
 */
function watchRemoval(control: unknown): void {
  if (typeof MutationObserver === 'undefined' || typeof Node === 'undefined' || typeof document === 'undefined' || !document.body) return
  if (!(control instanceof Node)) return
  watcher = new MutationObserver(() => {
    if (!control.isConnected) hideTooltip()
  })
  watcher.observe(document.body, { childList: true, subtree: true })
}

export function hideTooltip(): void {
  if (timer) clearTimeout(timer)
  timer = null
  armedFor = null
  watcher?.disconnect()
  watcher = null
  if (visible) {
    visible = false
    hiddenAt = Date.now()
    draw(null)
  }
}

/**
 * Puts the capsule away, or keeps the one that waits from showing, while the pointer stays where it is: the control stays armed, so a move inside it
 * does not bring the capsule back; leaving it and coming back does. The wait of the next one is not shortened by it.
 */
export function dismissTooltip(): void {
  if (armedFor === null) return
  const kept = armedFor
  hideTooltip()
  armedFor = kept
  hiddenAt = Number.NEGATIVE_INFINITY
}

/**
 * Escape puts the capsule away without the pointer or the focus having to move (WCAG 1.4.13). The key is not taken: it still closes the panel or
 * leaves the field it would have.
 */
export function dismissTooltipOnEscape(event: { key: string }): void {
  if (event.key === 'Escape') dismissTooltip()
}

/** Whether the window listens for Escape already: one listener for every control, set when the first capsule is armed. */
let listening = false
function listenForEscape(): void {
  if (listening || typeof document === 'undefined') return
  listening = true
  document.addEventListener('keydown', dismissTooltipOnEscape, true)
}

type ControlBox = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>
export type Spot = Pick<TooltipRequest, 'x' | 'y' | 'side' | 'top'>

/**
 * Where the capsule of a control is asked for (mock-up W01): centred 6 px under it, or, for a tile of the collapsed sidebar, beside it (`side` says
 * which side faces the page). With no box to measure it stays at the pointer.
 */
export function tipPoint(pointer: { x: number; y: number }, box: ControlBox | null, side?: 'left' | 'right'): Spot {
  if (!box) return pointer
  if (side) return { x: side === 'left' ? box.left : box.right, y: (box.top + box.bottom) / 2, side }
  return { x: (box.left + box.right) / 2, y: box.bottom, side: 'under', top: box.top }
}

/** The box of the control an event was handed to, or null when it has none (a test, or a control already gone). */
function boxOf(control: unknown): ControlBox | null {
  const measure = (control as { getBoundingClientRect?: () => ControlBox } | null)?.getBoundingClientRect
  return typeof measure === 'function' ? measure.call(control) : null
}

/** Shows a capsule at the spot `place` gives once the wait is over, unless it is already armed for this text (then nothing is measured). */
export function armTip(request: Pick<TooltipRequest, 'text' | 'detail' | 'keys' | 'variant'>, place: () => Spot, control: unknown, wait: number): void {
  if (armedFor === request.text) return
  hideTooltip()
  listenForEscape()
  armedFor = request.text
  watchRemoval(control)
  const spot = place()
  const show = () => {
    timer = null
    visible = true
    draw({ ...request, ...spot })
  }
  if (wait === 0) show()
  else timer = setTimeout(show, wait)
}

/** The wait before a capsule: none while the last one has just gone (the pointer goes along a row of buttons). */
export const tipDelay = (): number => (Date.now() - hiddenAt < TOOLTIP.warmMs ? 0 : TOOLTIP.delayMs)

/**
 * Props to spread on a control: `text` and the keycaps of its shortcut, shown after the pointer rests on it, or at once when the keyboard brings the
 * focus to it. `look: 'media'` is the bubble of the media player (a wait of 1.5 s, at the pointer). `side` is for a tile of the collapsed sidebar.
 */
export function tipProps(text: string, keys?: string[], look?: 'media', side?: 'left' | 'right', detail?: string) {
  const armAt = (place: () => Spot, control: unknown, wait: number) => armTip({ text, ...(detail ? { detail } : {}), ...(keys ? { keys } : {}), ...(look ? { variant: look } : {}) }, place, control, wait)
  const delay = () => (look === 'media' ? MEDIA_PLAYER.tooltipDelayMs : tipDelay())
  // `mouseenter` is the usual start; a move inside the control arms it too, for the entry the browser did not report.
  const arm = (event: MouseEvent) => {
    const { clientX: x, clientY: y, currentTarget: control } = event
    armAt(() => (look === 'media' ? { x, y } : tipPoint({ x, y }, boxOf(control), side)), control, delay())
  }
  // A focus the keyboard gave (not the one a click gives: the pointer is there already).
  const focus = (event: FocusEvent<Element>) => {
    const control = event.currentTarget
    if (!control.matches(':focus-visible')) return
    armAt(() => tipPoint({ x: 0, y: 0 }, control.getBoundingClientRect(), side), control, 0)
  }
  return { onMouseEnter: arm, onMouseMove: arm, onMouseLeave: hideTooltip, onMouseDown: dismissTooltip, onFocus: focus, onBlur: hideTooltip }
}
