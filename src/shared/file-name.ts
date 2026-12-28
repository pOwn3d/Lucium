// A long file name is cut in its middle (mock-up W16): the end of the name and its extension stay, since they tell one file from another.

/** What stays of the name before its extension, and the longest extension that is one. */
const KEPT_BEFORE_EXTENSION = 5
const EXTENSION_MAX = 10

/**
 * `head` is what may be cut with « … », `tail` what stays whole; together they are the name. A short name is all head. Counted in characters, not in
 * UTF-16 units: a cut never splits an emoji.
 */
export function splitFileName(name: string): { head: string; tail: string } {
  const chars = [...name]
  const dot = chars.lastIndexOf('.')
  const extension = dot > 0 && chars.length - dot <= EXTENSION_MAX ? chars.length - dot : 0
  const tail = KEPT_BEFORE_EXTENSION + extension
  if (chars.length <= tail * 2) return { head: name, tail: '' }
  return { head: chars.slice(0, -tail).join(''), tail: chars.slice(-tail).join('') }
}

/** At most `max` characters, cut in the middle so that the end and the extension stay: a long name cannot hide what the file is. */
export function shortenFileName(name: string, max: number): string {
  const chars = [...name]
  if (chars.length <= max) return name
  const end = Math.ceil(max / 2)
  return `${chars.slice(0, max - end - 1).join('')}…${chars.slice(-end).join('')}`
}
