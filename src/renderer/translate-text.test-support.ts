import { actionCandidates } from '@shared/command-bar-sources'
import type { PlatformId } from '@shared/platform'
import { createInitialState } from '@shared/sidebar'

/** The translation actions the command bar lists. */
export function commandCandidates(translateLocal: boolean, platform: PlatformId): string[] {
  let n = 0
  const state = createInitialState({ now: 1, newId: () => `id${++n}` })
  return actionCandidates({ ...state, settings: { ...state.settings, translateLocal } }, platform).flatMap((c) => (c.kind === 'action' && c.action.startsWith('translate-') ? [c.action] : []))
}
