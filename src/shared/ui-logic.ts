// The rules of the components of the new interface (src/renderer/ui), apart from their drawing so that they are measured without a window.

/** Where the arrows go in a segmented selector (a radio group): round the ends, `current` for any other key. */
export function nextSegment(current: number, count: number, key: string): number {
  if (count <= 0) return -1
  if (key === 'ArrowRight' || key === 'ArrowDown') return (current + 1) % count
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (current - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return current
}

/**
 * The entry of a menu the focus goes to for a key, from the entry `current` (-1: none yet). `reachable` says which entries take the focus: separators and
 * disabled entries do not. A menu is a ring.
 */
export function nextMenuEntry(current: number, reachable: readonly boolean[], key: string): number {
  const usable = reachable.flatMap((ok, index) => (ok ? [index] : []))
  if (usable.length === 0) return -1
  const first = usable[0]!
  const last = usable[usable.length - 1]!
  if (key === 'Home') return first
  if (key === 'End') return last
  if (key === 'ArrowDown') return usable.find((index) => index > current) ?? first
  if (key === 'ArrowUp') return current < 0 ? last : ([...usable].reverse().find((index) => index < current) ?? last)
  return current
}

/**
 * The entry a letter typed in a menu goes to (MENUS.md, rule 9): the next reachable entry after `current` whose label starts with it, from the top
 * again past the end; -1 when none does. Accents and case are not told apart (« é » finds « Effacer »).
 */
export function menuEntryByLetter(current: number, labels: readonly (string | undefined)[], reachable: readonly boolean[], letter: string): number {
  const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
  const wanted = fold(letter)
  if ([...wanted].length !== 1 || !/\S/u.test(wanted)) return -1
  const count = labels.length
  for (let step = 1; step <= count; step++) {
    const index = (((current + step) % count) + count) % count
    if (reachable[index] && fold(labels[index] ?? '').startsWith(wanted)) return index
  }
  return -1
}

/** Rows a page key moves by in a drop-down list. */
export const SELECT_PAGE = 8

/** Where the list of a drop-down opens: under the button, or above it when the room under it is short and the room above is larger; from the left edge of
 *  the button, or from its right edge when a list of `width` would leave the window. */
export function listPlacement(button: { top: number; bottom: number; left: number; right: number }, viewport: { width: number; height: number }, wanted: { width: number; height: number }): { above: boolean; end: boolean; maxHeight: number } {
  const below = viewport.height - button.bottom - 8
  const over = button.top - 8
  const above = below < wanted.height && over > below
  const end = button.left + wanted.width > viewport.width - 8 && button.right - wanted.width >= 8
  return { above, end, maxHeight: Math.max(120, Math.floor(above ? over : below)) }
}

/**
 * Where the menu of a menu button goes, in the window: under the button and from its left edge, over it when the room is under `above` or short below,
 * and ending at its right edge when `end` asks for it or when it would leave the window. The window is the only box it must fit: the menu is drawn
 * out of the flow, so that a list that scrolls or a sheet that cuts what overflows cannot hide it.
 */
export function menuPlacement(button: { top: number; bottom: number; left: number; right: number }, viewport: { width: number; height: number }, menu: { width: number; height: number }, prefer: { above?: boolean; end?: boolean } = {}): { left: number; top: number; maxHeight: number } {
  const gap = 4
  const edge = 8
  const below = viewport.height - button.bottom - gap - edge
  const over = button.top - gap - edge
  const above = prefer.above ? over >= menu.height || over >= below : below < menu.height && over > below
  const maxHeight = Math.max(0, Math.floor(above ? over : below))
  const height = Math.min(menu.height, maxHeight)
  const wanted = prefer.end || button.left + menu.width > viewport.width - edge ? button.right - menu.width : button.left
  return { left: Math.max(edge, Math.min(wanted, viewport.width - edge - menu.width)), top: above ? button.top - gap - height : button.bottom + gap, maxHeight }
}

export interface SelectKeyInput {
  open: boolean
  /** The option the keys reach while the list is open (-1: none). */
  active: number
  /** The option that holds the value (-1: none). */
  chosen: number
  reachable: readonly boolean[]
  labels: readonly string[]
  key: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
}

/** What a key does to a drop-down: nothing, open the list on `index`, move to `index`, choose `index`, or close the list. */
export interface SelectKeyOutcome {
  action: 'none' | 'open' | 'move' | 'choose' | 'close'
  index: number
  /** The default action of the key is cancelled (a key left to the page, like Tab, is not). */
  prevent: boolean
  /** The key stops here: Escape closes the list and does not close the sheet around it. */
  stop: boolean
}

const NO_KEY: SelectKeyOutcome = { action: 'none', index: -1, prevent: false, stop: false }

/**
 * The keys of the select-only combobox of WAI-ARIA (design handoff § 8.3), shared by the drop-down of React (ui/Select.tsx) and by the one drawn without
 * React (ui/select-dom.ts): closed, the arrows, Enter and Space open it on the chosen option and a letter on the option it starts; open, the arrows,
 * Home, End and the page keys move, Enter and Space choose, Escape closes it alone, Tab leaves without changing anything.
 */
export function selectKeyOutcome({ open, active, chosen, reachable, labels, key, altKey, ctrlKey, metaKey }: SelectKeyInput): SelectKeyOutcome {
  const start = chosen >= 0 && reachable[chosen] ? chosen : nextMenuEntry(-1, reachable, 'ArrowDown')
  const modified = Boolean(metaKey || ctrlKey || altKey)
  if (!open) {
    if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') return { ...NO_KEY, action: 'open', index: start, prevent: true }
    if (key === 'Home' || key === 'End') return { ...NO_KEY, action: 'open', index: nextMenuEntry(start, reachable, key), prevent: true }
    const byLetter = modified ? -1 : menuEntryByLetter(start, labels, reachable, key)
    return byLetter < 0 ? NO_KEY : { ...NO_KEY, action: 'open', index: byLetter, prevent: true }
  }
  if (key === 'Escape') return { action: 'close', index: -1, prevent: true, stop: true }
  if (key === 'Tab') return { ...NO_KEY, action: 'close' }
  if (key === 'Enter' || key === ' ' || (key === 'ArrowUp' && altKey)) return { ...NO_KEY, action: 'choose', index: active, prevent: true }
  if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') return { ...NO_KEY, action: 'move', index: nextMenuEntry(active, reachable, key), prevent: true }
  if (key === 'PageDown' || key === 'PageUp') {
    let next = active
    for (let step = 0; step < SELECT_PAGE; step++) {
      const moved = nextMenuEntry(next, reachable, key === 'PageDown' ? 'ArrowDown' : 'ArrowUp')
      if ((key === 'PageDown' && moved < next) || (key === 'PageUp' && moved > next)) break
      next = moved
    }
    return { ...NO_KEY, action: 'move', index: next, prevent: true }
  }
  const byLetter = modified ? -1 : menuEntryByLetter(active, labels, reachable, key)
  return byLetter < 0 ? NO_KEY : { ...NO_KEY, action: 'move', index: byLetter, prevent: true }
}

/** The shortest passphrase (§ 4.2). */
export const PASSPHRASE_MIN = 12

export interface PassphraseState {
  longEnough: boolean
  /** Null while the second field is empty: nothing is said about a match yet. */
  identical: boolean | null
  /** Filled segments of the four of the gauge. It measures length only: it promises nothing about how hard the phrase is to guess. */
  segments: 0 | 1 | 2 | 3 | 4
  /** The main button stays off until both rules hold. */
  ready: boolean
}

/** The word under the gauge. Like the gauge it measures length only. Null while nothing is typed. */
export const passphraseStrength = (segments: PassphraseState['segments']): 'weak' | 'fair' | 'strong' | null => (segments === 0 ? null : segments === 1 ? 'weak' : segments === 2 ? 'fair' : 'strong')

export function passphraseState(first: string, second: string): PassphraseState {
  // Characters as a person counts them: an emoji is one, not two.
  const length = [...first].length
  const longEnough = length >= PASSPHRASE_MIN
  const identical = second === '' ? null : first === second
  const segments = length === 0 ? 0 : length < PASSPHRASE_MIN ? 1 : length < 16 ? 2 : length < 20 ? 3 : 4
  return { longEnough, identical, segments, ready: longEnough && identical === true }
}

/**
 * The one rule of a passphrase typed twice (Settings › export). Length is counted as a person counts it, on the NFKC form the main process seals with
 * (an emoji is one character). The confirmation is compared as typed: a typo there must refuse, never be normalised away.
 * 'short' comes first: a phrase too short is told so before the two are compared.
 */
export function passphraseProblem(first: string, second: string, min: number): 'short' | 'different' | null {
  if ([...first.normalize('NFKC')].length < min) return 'short'
  return first === second ? null : 'different'
}
