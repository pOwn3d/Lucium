// « Découvrir Lucium », the marks on the cards and the discovery notebook (renderer/Discover.tsx and DiscoverNotebook.tsx draw them). Pure.
// One switch, `discoverMarks`, off by default: while it is off nothing is written and nothing is shown. One memory, `discoverSeen`: the ids of the
// cards a person tried or says they know, each once, in the order of the catalogue (so the list says nothing of when or in which order). A bare id is
// « tried », the suffix `:known` is « I know this ». No date, no count, no usage is observed; the list is not synced and is cleaned when the state is read.

import { ALL_DISCOVER_ENTRIES, type DiscoverTask } from './discover'
import type { MessageKey } from './i18n'
import type { Settings } from './model'

export type DiscoverMark = 'tried' | 'known'

const KNOWN = ':known'

type MarkSettings = Pick<Settings, 'discoverMarks' | 'discoverSeen'>

/** The marks of a saved list: cards of the catalogue only. A card written twice keeps one mark, « known » (said by the person) over « tried ». */
function parse(raw: unknown): Map<string, DiscoverMark> {
  const marks = new Map<string, DiscoverMark>()
  for (const value of Array.isArray(raw) ? raw : []) {
    if (typeof value !== 'string') continue
    const known = value.endsWith(KNOWN)
    const id = known ? value.slice(0, -KNOWN.length) : value
    if (known || !marks.has(id)) marks.set(id, known ? 'known' : 'tried')
  }
  return marks
}

/** The list as it is written: whatever is not a card of the catalogue is dropped. */
function write(marks: ReadonlyMap<string, DiscoverMark>): string[] {
  return ALL_DISCOVER_ENTRIES.flatMap(({ id }) => {
    const mark = marks.get(id)
    return mark === undefined ? [] : [mark === 'known' ? `${id}${KNOWN}` : id]
  })
}

export const cleanDiscoverSeen = (raw: unknown): string[] => write(parse(raw))

/** The marks to show: none while the switch is off, whatever the file holds. */
export const marksOf = (settings: MarkSettings): ReadonlyMap<string, DiscoverMark> => (settings.discoverMarks === true ? parse(settings.discoverSeen) : new Map())

/** « Essayer » was used on a card: the patch that marks it, or null when there is nothing to write (switch off, or a card already marked). */
export function triedPatch(settings: MarkSettings, id: string): Pick<Settings, 'discoverSeen'> | null {
  if (settings.discoverMarks !== true) return null
  const marks = parse(settings.discoverSeen)
  if (marks.has(id)) return null
  return { discoverSeen: write(marks.set(id, 'tried')) }
}

/** The box « Je connais »: ticked, the card is known; unticked, it has no mark at all. Null while the switch is off. */
export function knownPatch(settings: MarkSettings, id: string, on: boolean): Pick<Settings, 'discoverSeen'> | null {
  if (settings.discoverMarks !== true) return null
  const marks = parse(settings.discoverSeen)
  if (on) marks.set(id, 'known')
  else marks.delete(id)
  return { discoverSeen: write(marks) }
}

/** « Oublier mes repères » and « Vider mon carnet ». */
export const forgetMarksPatch = (): Pick<Settings, 'discoverSeen'> => ({ discoverSeen: [] })

// ---------- the notebook ----------

export interface NotebookFamily {
  /** The family takes the name of the task chip (`TASK_LABELS`); its cards are chosen by hand and may come from another task. */
  id: DiscoverTask
  /** What the person earns when every card of the family is discovered: a sentence on screen, computed, never stored. */
  title: MessageKey
  cards: readonly string[]
}

export const NOTEBOOK_FAMILIES: readonly NotebookFamily[] = [
  { id: 'fast', title: 'discover.carnet-titre-vite', cards: ['command-bar', 'tab-search', 'tab-grid', 'shortcut-help', 'settings-search'] },
  { id: 'organise', title: 'discover.carnet-titre-organiser', cards: ['spaces', 'pin-tab', 'split-view', 'archive', 'reopen-closed-tab'] },
  { id: 'read', title: 'discover.carnet-titre-lire', cards: ['reader-mode', 'find', 'zoom', 'mini-window', 'glance'] },
  { id: 'keep', title: 'discover.carnet-titre-garder', cards: ['capture', 'capture-full', 'markdown', 'bookmarks', 'read-later'] },
  { id: 'focus', title: 'discover.carnet-titre-concentrer', cards: ['focus-mode', 'compact-mode', 'mute-tab', 'aside-space', 'tab-reminders'] },
  { id: 'protect', title: 'discover.carnet-titre-proteger', cards: ['private-window', 'protection', 'third-party-cookies', 'security-check', 'clear-site-data'] }
]

/** How far one family is. There is no total over the families, on purpose. */
export function familyProgress(cards: readonly string[], marks: ReadonlyMap<string, DiscoverMark>): { done: number; total: number; complete: boolean } {
  const done = cards.filter((id) => marks.has(id)).length
  return { done, total: cards.length, complete: cards.length > 0 && done === cards.length }
}
