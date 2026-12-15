// The sheet « Lucium {version} est disponible » (design handoff § 14): what the feed's notes become on it. Pure; nothing here reads the network.

/** The sheet shows at most three points of the notes (§ 14), each short enough for a line or two of a sheet of 460 px. */
export const UPDATE_POINTS_MAX = 3
export const UPDATE_POINT_CHARS = 110

/** What a choice of the sheet is: the download, « Plus tard » (also Escape and a click outside), or the page of all the news. */
export const UPDATE_CHOICES = ['install', 'later', 'notes'] as const
export type UpdateChoice = (typeof UPDATE_CHOICES)[number]

/** A choice read from what the window sent: anything that is not one of the three is no choice. */
export const updateChoiceOf = (value: unknown): UpdateChoice | null => (UPDATE_CHOICES as readonly unknown[]).includes(value) ? (value as UpdateChoice) : null

/**
 * The points of the notes of a feed: each non-empty line, a list mark (« - », « * », « • », « 1. ») and a title mark (« # ») taken off, cut at a word when it is long,
 * the first three only. Notes with no line give none, and the sheet has then its two sentences alone.
 */
export function updatePoints(notes: string): string[] {
  const points: string[] = []
  for (const raw of notes.split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[-*•–]|\d+[.)]|#{1,6})\s+/, '').trim()
    if (line === '') continue
    points.push(line.length > UPDATE_POINT_CHARS ? `${line.slice(0, line.lastIndexOf(' ', UPDATE_POINT_CHARS) > 40 ? line.lastIndexOf(' ', UPDATE_POINT_CHARS) : UPDATE_POINT_CHARS)}…` : line)
    if (points.length === UPDATE_POINTS_MAX) break
  }
  return points
}
