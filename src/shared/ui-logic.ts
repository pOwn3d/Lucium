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

/** Messages stacked at most (§ 4.9): the oldest leaves first. */
export const MESSAGES_MAX = 3

/** The messages on screen once `message` is added: the newest last, one per id. */
export function pushMessage<T extends { id: string }>(shown: readonly T[], message: T): T[] {
  return [...shown.filter((entry) => entry.id !== message.id), message].slice(-MESSAGES_MAX)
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

export function passphraseState(first: string, second: string): PassphraseState {
  // Characters as a person counts them: an emoji is one, not two.
  const length = [...first].length
  const longEnough = length >= PASSPHRASE_MIN
  const identical = second === '' ? null : first === second
  const segments = length === 0 ? 0 : length < PASSPHRASE_MIN ? 1 : length < 16 ? 2 : length < 20 ? 3 : 4
  return { longEnough, identical, segments, ready: longEnough && identical === true }
}
