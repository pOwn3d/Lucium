// What the command bar of the page annotation shows, worked out from the state the main process holds. page-annotate-command.ts puts it in the page; it is
// kept apart from that script, which runs against the page as soon as it is loaded, so that it can be tested without a window.

import { getKeyPlatform, getLanguage, t, tp } from '@shared/i18n'
import { BAR_EDGES, dragStarted, type BarEdge, type NudgeDirection } from '@shared/annotate-bar'
import { AUTO_CLEAR_SECONDS, DEFAULT_AUTO_CLEAR_SECONDS, type AutoClear } from '@shared/annotate-auto-clear'
import { macKeysFor } from '@shared/key-words'
import { opensMenu } from '@shared/menu-key'
import { formatAcceleratorFor, type PlatformId } from '@shared/platform'
import { BAR_POPOVERS, LASER_STYLES, type BarPopover, PAGE_CLEAR_ALL_PRESS, PAGE_CLEAR_PRESS, pageShortcut, pageKeyAction, type BarDrag, type LaserStyle, type PageBrush, type PageEdit, type PageMode } from '@shared/page-annotate'

/** The looks of the laser, by name (the dot in the selector shows each one). */
export const LASER_LABEL: Record<LaserStyle, () => string> = {
  net: () => t('page-annotate.laser-net'),
  discret: () => t('page-annotate.laser-discret'),
  lumiere: () => t('page-annotate.laser-lumiere')
}

/** One chip of the selector of the laser's look. */
export interface LaserChip {
  style: LaserStyle
  title: string
  label: string
  /** The classes of its preview dot, which only the page styles. */
  dotClass: string
}

/** The chips of the selector, one per look the layer draws, in the order of the list. */
export function laserChips(): LaserChip[] {
  return LASER_STYLES.map((style) => ({
    style,
    // The light look is for dark backgrounds only: its title says so.
    title: style === 'lumiere' ? t('page-annotate.laser-lumiere-titre') : LASER_LABEL[style](),
    label: LASER_LABEL[style](),
    dotClass: `page-annotate-dot page-annotate-dot-${style}`
  }))
}

/** The entries of the menu of the laser: one per look, the one main keeps is checked. */
export function laserChoices(current: LaserStyle): (LaserChip & { checked: boolean })[] {
  return laserChips().map((chip) => ({ ...chip, checked: chip.style === current }))
}

/** A tool is pressed only while drawing: in Cursor mode the page has the pointer, and the Cursor button alone is pressed. */
export const toolPressed = (mode: PageMode, active: boolean): boolean => mode === 'draw' && active

/**
 * The title of the Cursor button. In draw mode it says what the button does, and how to reach the page for a moment without it (holding Command
 * lets a click through, Control the scrolling: on a Mac a Control-click is a right click). In pass mode it says how to draw again.
 */
/** The mode after a choice in the bar: a tool picked while the page has the pointer is meant to be used, so drawing comes back; a colour changes nothing. */
export function modeAfterChoice(mode: PageMode, next: { tool?: unknown }): PageMode {
  return next.tool !== undefined && mode === 'pass' ? 'draw' : mode
}

export function modeButtonTitle(mode: PageMode): string {
  if (mode === 'pass') return `${t('page-annotate.curseur-actif')} (${cursorKeys()})`
  return `${t('page-annotate.curseur-titre')} (${cursorKeys()}) · ${t('page-annotate.aide-maintien')}`
}

/** The system whose keys the bar names; a window told no system reads as on macOS. */
const system = (): PlatformId => getKeyPlatform() ?? 'darwin'

/** A press written as macOS spells it, as the system of this window names it. */
const pressed = (mac: string): string =>
  macKeysFor(mac, system(), { shift: t('platform.maj'), enter: t('platform.entree'), backspace: t('platform.retour-arriere'), delete: t('platform.suppr'), space: t('platform.espace') })

/** The keys of the Cursor button: ⌥⌘P, « Ctrl+Alt+P » away from macOS. */
export const cursorKeys = (): string => formatAcceleratorFor(pageShortcut(system()), system())

/** The entries of the menu of the timer: off, then each delay; the value in use is checked, the default one of the code is tagged. */
export function autoClearChoices(current: AutoClear): { value: AutoClear; label: string; tag: string; checked: boolean }[] {
  return ([0, ...AUTO_CLEAR_SECONDS] as const).map((value) => ({
    value,
    label: value === 0 ? t('page-annotate.minuterie-desactivee') : tp('page-annotate.minuterie-secondes', value),
    tag: value === 0 ? t('page-annotate.minuterie-installation') : value === DEFAULT_AUTO_CLEAR_SECONDS ? t('page-annotate.minuterie-activation') : '',
    checked: value === current
  }))
}

const EDGE_CHOICE: Readonly<Record<BarEdge, () => string>> = {
  bottom: () => t('page-annotate.position-menu-bas'),
  top: () => t('page-annotate.position-menu-haut'),
  left: () => t('page-annotate.position-menu-gauche'),
  right: () => t('page-annotate.position-menu-droite')
}

/** The entries of the menu of the Position button: the edges of `BAR_EDGES`, in the order of the board (bottom, top, left, right); none checked while the bar floats. */
export function barEdgeChoices(current: BarEdge | null): { edge: BarEdge; label: string; checked: boolean }[] {
  return [...BAR_EDGES].reverse().map((edge) => ({ edge, label: EDGE_CHOICE[edge](), checked: edge === current }))
}

/** What the timer button of the automatic clearing shows. */
export interface AutoClearButton {
  /** The clearing is on: the button is drawn in the accent. */
  on: boolean
  /** The delay under or beside the icon (« 5 s »); empty while off, when the icon is alone. */
  text: string
  /** Its accessible name: what it is, and its state, in a whole sentence. */
  label: string
  /** Its description: the name, and what a click does. */
  title: string
}

/** The timer button for the clearing main keeps: off (0) or a delay in seconds. */
export function autoClearButton(autoClear: AutoClear): AutoClearButton {
  const on = autoClear > 0
  const label = on ? tp('page-annotate.effacement-auto-apres', autoClear) : t('page-annotate.effacement-auto-desactive')
  return {
    on,
    text: on ? t('page-annotate.effacement-auto-duree', { seconds: autoClear }) : '',
    label,
    title: `${label} · ${t('page-annotate.effacement-auto-aide')}`
  }
}

/**
 * Where the menu of the positions opens when it is asked for from a control and not with the pointer (the keyboard, the Position button): under that control,
 * in the coordinates of the window of the bar, whole and never negative (what main accepts, `isBarMenuAnchor`).
 */
export function menuAnchorUnder(box: { left: number; bottom: number }): { x: number; y: number } {
  return { x: Math.max(0, Math.round(box.left)), y: Math.max(0, Math.round(box.bottom)) }
}

/** Whether a key press dismisses the first-use hint: Escape alone (with Command, Control, Alt or Shift it is another shortcut's). */
export function dismissesHint(event: { key: string; shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean }): boolean {
  return event.key === 'Escape' && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey
}

/** What a key pressed on the grip asks for: the options, the menu of the positions, or a step of a floating bar. */
export type GripKeyAction = { kind: 'options' } | { kind: 'menu' } | { kind: 'nudge'; direction: NudgeDirection; large: boolean }

const ARROWS: Readonly<Record<string, NudgeDirection>> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }

/**
 * The keys of the grip. The menu key, or Shift + F10 (the keys that open the menu of a control) open the menu « Position de la barre »; Return or Space press the grip,
 * which opens its options (the positions are there too: a Mac keyboard has no menu key); an arrow moves a floating bar a step, with Shift a larger one. A key with Command, Control or Alt is not the grip's.
 */
export function gripKeyAction(event: { key: string; shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean }): GripKeyAction | null {
  if (event.metaKey || event.ctrlKey || event.altKey) return null
  if (opensMenu(event)) return { kind: 'menu' }
  if (event.key === 'Enter' || event.key === ' ') return { kind: 'options' }
  const direction = Object.hasOwn(ARROWS, event.key) ? ARROWS[event.key] : undefined
  return direction ? { kind: 'nudge', direction, large: event.shiftKey } : null
}

/** What the grip reads of a pointer event. */
export interface GripPointer {
  button: number
  ctrlKey: boolean
  screenX: number
  screenY: number
}

/**
 * The drag of the grip, as what it tells main: the phase and where the pointer is on the screen (the bar is a window of its own, which only main can move).
 * `down` says whether a drag began, and the page then keeps the pointer; `up` and `cancel` say whether one ended. The primary button only starts a drag, and not
 * with Control held (a right click on a Mac, which opens the menu), nor while the annotation is off. The pointer events go through this object, so that the
 * rules are tested without a page.
 */
export function gripDrag(send: (drag: BarDrag) => void, enabled: () => boolean): { down(event: GripPointer): boolean; move(event: GripPointer): void; up(event: GripPointer): 'click' | 'drop' | null; cancel(event: GripPointer): boolean } {
  let dragging = false
  // Where the press was, and whether the pointer ever left its neighbourhood: a release without it is a click.
  let from = { x: 0, y: 0 }
  let moved = false
  const track = (event: GripPointer): void => {
    moved ||= dragStarted(from, { x: event.screenX, y: event.screenY })
  }
  const at = (phase: BarDrag['phase'], event: GripPointer): void => send({ phase, x: event.screenX, y: event.screenY })
  const finish = (phase: 'end' | 'cancel', event: GripPointer): boolean => {
    if (!dragging) return false
    dragging = false
    at(phase, event)
    return true
  }
  return {
    down: (event) => {
      if (event.button !== 0 || event.ctrlKey || !enabled()) return false
      dragging = true
      from = { x: event.screenX, y: event.screenY }
      moved = false
      at('start', event)
      return true
    },
    move: (event) => {
      if (!dragging) return
      track(event)
      at('move', event)
    },
    up: (event) => {
      if (dragging) track(event)
      return finish('end', event) ? (moved ? 'drop' : 'click') : null
    },
    cancel: (event) => finish('cancel', event)
  }
}

// ---------- The elements of the buttons ----------

/** The part of `document` the buttons of the bar are built with. */
export interface ElementMaker {
  createElement(name: 'span'): HTMLElement
  createElementNS(namespace: 'http://www.w3.org/2000/svg', name: 'svg' | 'path'): Element
}

const SVG_NS = 'http://www.w3.org/2000/svg'

/**
 * A stroked icon of the bar, as elements. Nothing of a button is written as markup: a label that comes from the catalogue of texts is text
 * whatever it holds, and the bar is built the way the bar of a share is (window-share-command.ts).
 */
export function strokedIcon(maker: ElementMaker, d: string): Element {
  const svg = maker.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.7')
  svg.setAttribute('aria-hidden', 'true')
  const path = maker.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', d)
  svg.append(path)
  return svg
}

/**
 * The key capsules of a button that has a key of one letter or digit: named only while those keys act (the setting `annotateLetterKeys`), so that the bar
 * never advertises a key that does nothing.
 */
export const letterKeysOf = (letter: string | undefined, letterKeys: boolean): string[] => (letter && letterKeys ? [letter] : [])

/** The keys of the two ways to clear: with ⌘ and ⌥, and E or X as well while the keys of one letter act. */
export function clearKeys(letterKeys: boolean): { page: string[]; all: string[] } {
  return { page: [pressed(PAGE_CLEAR_PRESS), ...letterKeysOf('E', letterKeys)], all: [pressed(PAGE_CLEAR_ALL_PRESS), ...letterKeysOf('X', letterKeys)] }
}

/** What a key pressed in a popover does, as the popover does it for a click. */
export interface PopoverKeyActions {
  choose(next: Partial<PageBrush>): void
  edit(command: PageEdit): void
  /** Clears every page from the options, which then offer to take it back. */
  clearEverywhere(): void
  close(): void
}

/**
 * The keys a popover names act in it: main only hears those of the page, and the popover has the keyboard. The same rule as in the page
 * (`pageKeyAction`, in draw mode: a tool picked brings drawing back), then the popover closes; undo and redo leave it open. In the popover of the
 * options, clearing every page offers to take it back, as its entry does. Returns whether the key was taken. Escape is the caller's.
 */
export function popoverKey(
  event: { key: string; shiftKey: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean },
  popover: BarPopover,
  letterKeys: boolean,
  actions: PopoverKeyActions
): boolean {
  const input = { type: 'keyDown', key: event.key, shift: event.shiftKey, meta: event.metaKey, control: event.ctrlKey, alt: event.altKey } as const
  const action = pageKeyAction(input, 'draw', letterKeys, system(), getLanguage())
  if (!action || action.kind === 'stop') return false
  if (action.kind === 'edit' && (action.command === 'undo' || action.command === 'redo')) {
    actions.edit(action.command)
    return true
  }
  if (action.kind === 'edit' && action.command === 'clear-all' && popover === 'options') {
    actions.clearEverywhere()
    return true
  }
  if (action.kind === 'tool') actions.choose({ tool: action.tool })
  else if (action.kind === 'color') actions.choose({ color: action.color })
  else actions.edit(action.command)
  actions.close()
  return true
}

/**
 * A shortcut as the capsules of a tooltip show it, one for each key: « ⌥⌘P » is three of them on a Mac, « Ctrl+Alt+P » three elsewhere.
 */
export const keyCapsules = (keys: string): string[] => (keys.includes('+') ? keys.split('+') : (keys.match(/[⌃⌥⇧⌘]|[^⌃⌥⇧⌘]+/g) ?? []))

/** The keys of undo and redo, as this system names them. */
export const historyKeys = (): { undo: string; redo: string } => ({ undo: pressed('⌘Z'), redo: pressed('⇧⌘Z') })

/** A span the screen reader skips (the button's own label names it): the letter of a tool, the dot of a look of the laser. */
export function hiddenSpan(maker: ElementMaker, className: string, text = ''): HTMLElement {
  const span = maker.createElement('span')
  span.className = className
  span.setAttribute('aria-hidden', 'true')
  if (text !== '') span.textContent = text
  return span
}

/** A button with words (« Effacer », « Terminé »): the row writes the words, the column draws the icon alone; the words name it in both. */
export function nameEdit(maker: ElementMaker, button: HTMLButtonElement, d: string, label: string): void {
  const words = maker.createElement('span')
  words.className = 'page-annotate-label'
  words.textContent = label
  button.setAttribute('aria-label', label)
  button.replaceChildren(strokedIcon(maker, d), words)
}

/** The icons of the edits and of the end (24 px grid). */
export const EDIT_ICON = {
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6',
  redo: 'M15 7l5 5-5 5M20 12H10a6 6 0 0 0-6 6',
  clear: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  share: 'M12 15V4M8 8l4-4 4 4M5 12v8h14v-8',
  stop: 'M5 12.5l4.500 4.500L19 7.500'
} as const

export type AnnotateView = 'bar' | 'hint' | BarPopover

/** Which window this document is: the bar, the bubble of its first-use hint, or one of its popovers (`?view=`, shell/page-annotate.ts). */
export function annotateView(search: string): AnnotateView {
  const view = new URLSearchParams(search).get('view')
  return view === 'hint' || (BAR_POPOVERS as readonly (string | null)[]).includes(view) ? (view as AnnotateView) : 'bar'
}

/** The bubble is drawn by its own window only, while the annotation runs and the hint was not dismissed. */
export const hintShown = (view: AnnotateView, state: { on: boolean; hint: boolean }): boolean => view === 'hint' && state.on && state.hint
