// What the command bar adds to the ranked lines: the short list shown before anything is typed, the line that says nothing of the person's own
// lists matched, and the two private commands. Pure rules, the component only draws them.

import { t } from './i18n'
import { TAB_URL_MAX } from './state-clean'
import type { Candidate } from './command-bar-types'

/** Recent tabs and commands listed while nothing is typed; the rest is behind « Tout voir ». */
export const EMPTY_TABS = 5
export const EMPTY_ACTIONS = 3

/** The list shown before anything is typed, cut short, with the line that shows everything. « Nouvel espace » is only in the whole list. */
export function shortEmptyList(candidates: readonly Candidate[]): Candidate[] {
  const tabs = candidates.filter((c) => c.kind === 'tab').slice(0, EMPTY_TABS)
  const actions = candidates.filter((c) => c.kind === 'action' && c.action !== 'new-space').slice(0, EMPTY_ACTIONS)
  const short = [...tabs, ...actions]
  return short.length === candidates.length ? short : [...short, { kind: 'more', id: 'more', label: t('cmd.tout-voir'), detail: '' }]
}

const OWN_KINDS: ReadonlySet<Candidate['kind']> = new Set(['tab', 'bookmark', 'history', 'archived', 'readlater'])

/** Whether the words typed matched nothing in the tabs, the bookmarks and the history (nor in the archive or « Lire plus tard »). */
export function nothingOfYours(query: string, candidates: readonly Candidate[]): boolean {
  return query.trim() !== '' && candidates.some((c) => c.kind === 'open' && c.search === true) && !candidates.some((c) => OWN_KINDS.has(c.kind))
}

/** Whether a new private window may be asked for this address: a web address only. The main process refuses any other. */
export const opensInPrivateWindow = (address: string): boolean => address.length <= TAB_URL_MAX && /^https?:\/\//i.test(address)

/**
 * The ranked lines with the private commands: « Ouvrir dans une fenêtre privée » after a typed address (and the shortcut of its site), and the
 * private mode of the bar, which its name finds as well as the button « Privé » of the row of the genres.
 */
export function withPrivateCommands(candidates: readonly Candidate[], query: string, where: { window: boolean; mode: boolean }): Candidate[] {
  const list = [...candidates]
  const address = list.find((c) => c.kind === 'open' && c.id !== 'open:site' && c.search !== true)
  if (where.window && address?.kind === 'open' && opensInPrivateWindow(address.url) && query.trim()) {
    const after = list.findIndex((c) => c.kind === 'action' && c.action === 'create-shortcut')
    list.splice((after >= 0 ? after : list.indexOf(address)) + 1, 0, { kind: 'action', id: 'action:open-private-window', label: t('cmd.ouvrir-dans-une-fenetre-privee'), detail: '', action: 'open-private-window', url: address.url })
  }
  const typed = query.trim().toLowerCase()
  if (where.mode && typed.length >= 3 && t('cmd.mode-prive-dans-la-barre').toLowerCase().includes(typed)) list.push({ kind: 'action', id: 'action:private-mode', label: t('cmd.mode-prive-dans-la-barre'), detail: '', action: 'private-mode' })
  return list
}
