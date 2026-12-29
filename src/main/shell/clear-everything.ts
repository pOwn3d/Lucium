// « Tout effacer » and « Nouvelle identité »: the question, then the erasure. One flow for the menu (app-menu-wiring.ts) and for the command bar
// (ipc.ts), with the box, the erasure, the notice and the new window handed in so that each rule is tested without Electron (clear-everything.test.ts).

import { cleanClearChoice, clearAllChoices, clearAllPrompt, profilesToClear, takesSiteSettings, type ClearAllKind, type ClearAllScope, type ClearChoice, type ClearCounts, type ClearRequest, type ClearSheet } from '@shared/clear-all'
import { HISTORY_RANGE_TEXTS } from '@shared/history-range'
import { t } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { activeProfileId, profileLabel } from '@shared/profiles'

export interface ClearEverythingDeps {
  state(): SidebarState
  isPrivate(): boolean
  /**
   * The question. With `sheet`, a window of Lucium draws the period and the boxes and answers what was chosen (null: cancelled); the box of the system,
   * and a question without a sheet, answer the index of the button pressed.
   */
  ask(options: { type: 'warning'; buttons: string[]; defaultId: number; cancelId: number; message: string; detail: string }, sheet?: ClearSheet): Promise<number | { choice: ClearChoice | null }>
  /** The quantities the sheet shows (Browser.clearCounts); without it, no sheet. */
  counts?(profiles: readonly string[], now: number): Promise<ClearCounts>
  now?(): number
  /**
   * The erasure (Browser.clearEverything / Browser.newIdentity). `request`: what was chosen on the sheet; without it, everything. `profiles`: the ones
   * the question announced, to be erased whatever space is in front by now.
   */
  run(kind: ClearAllKind, scope: ClearAllScope, onUnreadableKept: () => void, request: ClearRequest | undefined, profiles: readonly string[]): Promise<unknown>
  /** « Nouvelle identité » ends in a window of its own. */
  openWindow(): void
  /** `detail` is the second line: what the erasure could not reach, said with its outcome since only one notice shows at a time. */
  notify(message: string, detail?: string): void
}

export type ClearEverythingOutcome = 'cancelled' | 'done' | 'failed' | 'refused'

/** The sheet of « Tout effacer »: one entry per scope offered, with its quantities. Undefined, and said in the log, when they cannot be read. */
async function clearSheet(state: SidebarState, scopes: ClearAllScope[], profilesOf: (scope: ClearAllScope) => string[], counts: NonNullable<ClearEverythingDeps['counts']>, now: number): Promise<ClearSheet | undefined> {
  const name = profileLabel(state.settings, activeProfileId(state))
  const spared = state.settings.clearAllKeepHosts.length > 0
  try {
    return {
      scopes: await Promise.all(
        scopes.map(async (scope) => {
          const counted = await counts(profilesOf(scope), now)
          return {
            scope,
            label: scope === 'all' ? t('clear-all.portee-tous') : t('clear-all.portee-profil', { name }),
            note: [
              scope === 'all' ? t('clear-all.note-tous') : t('clear-all.note-profil', { name }),
              ...(spared ? [t('clear-all.note-sites-gardes')] : []),
              ...(counted.settingSites === null ? [t('clear-all.note-reglages-des-sites-communs')] : [])
            ].join(' '),
            ...counted
          }
        })
      )
    }
  } catch (error) {
    console.error('[clear] the quantities to erase cannot be read, the question is asked without them:', error)
    return undefined
  }
}

/** Asks, and erases when the answer is yes. A failure is logged with its context and told to the user, never swallowed. */
export async function askAndClear(kind: ClearAllKind, deps: ClearEverythingDeps): Promise<ClearEverythingOutcome> {
  // A private window holds no profile data: its session goes with it.
  if (deps.isPrivate()) {
    deps.notify(t('clear-all.indisponible-dans-une-fenetre-privee'))
    return 'refused'
  }
  const state = deps.state()
  const choices = clearAllChoices(state)
  const cancel = choices.length - 1
  const current = activeProfileId(state)
  const prompt = clearAllPrompt(state, current, kind)
  // Frozen at the opening: a space shortcut still works while the question is on screen.
  const profilesOf = (scope: ClearAllScope): string[] => profilesToClear(state, current, scope)
  const now = deps.now?.() ?? Date.now()
  const offered = choices.flatMap((choice) => (choice.scope === null ? [] : [choice.scope]))
  const sheet = kind === 'everything' && deps.counts ? await clearSheet(state, offered, profilesOf, deps.counts.bind(deps), now) : undefined
  const answer = await deps.ask({ type: 'warning', buttons: choices.map((choice) => choice.label), defaultId: cancel, cancelId: cancel, ...prompt }, sheet)
  // What the interface chose is checked again here: nothing is erased on an answer the sheet could not give.
  const picked = typeof answer === 'number' ? null : cleanClearChoice(answer.choice, offered, offered.filter((scope) => takesSiteSettings(state, profilesOf(scope))))
  const scope = typeof answer === 'number' ? (choices[answer]?.scope ?? null) : (picked?.scope ?? null)
  if (scope === null) return 'cancelled'
  const request = picked ? { ...picked, now } : undefined
  let unreadable = false
  const kept = (): string | undefined => (unreadable ? t('profile-erase.une-copie-illisible-de-l-etat-est-gardee') : undefined)
  try {
    await deps.run(kind, scope, () => (unreadable = true), request, profilesOf(scope))
  } catch (error) {
    console.error(`[clear] « ${kind} » did not go through:`, error)
    deps.notify(String((error as Error)?.message ?? error), kept())
    return 'failed'
  }
  if (kind === 'identity') deps.openWindow()
  const done = request && request.period !== 'all' ? HISTORY_RANGE_TEXTS[request.period].done : 'clear-all.donnees-effacees'
  deps.notify(kind === 'identity' ? t('clear-all.nouvelle-identite-prete') : t(done), kept())
  return 'done'
}

/** What starts the flow from outside the menu (the command bar, through IPC): installed once by the menus (app-menu-wiring.ts), which know the windows. */
let starter: ((kind: ClearAllKind) => void) | null = null

export function setClearEverythingStarter(start: ((kind: ClearAllKind) => void) | null): void {
  starter = start
}

/** The command bar asked for « Tout effacer » or « Nouvelle identité »: the question is asked in the window in front. False when no menu is installed to ask it. */
export function startClearEverything(kind: unknown): boolean {
  if ((kind !== 'everything' && kind !== 'identity') || starter === null) {
    console.warn('[clear] the request to clear everything was ignored:', kind === 'everything' || kind === 'identity' ? 'the menus are not installed' : 'not a known kind')
    return false
  }
  starter(kind)
  return true
}
