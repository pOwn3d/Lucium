// The rule of a passphrase typed twice, as the main process revalidates it. The interface already refuses a mismatch (shared/ui-logic.ts, `passphraseProblem`),
// but a message that reaches the main process through IPC does not have to come from that interface: every request that sets a phrase carries the
// confirmation too, and is refused here when it is absent or different. The phrase itself is never part of a message or a log line.

import { t } from './i18n'

/** Why a phrase is not confirmed: the second typing is absent, or it is not the first one. */
export type PhraseConfirmationProblem = 'confirmation-missing' | 'confirmation-different'

/** Null when `confirmation` is the same text as `phrase`. Compared as typed: a typo must refuse, never be normalised away. */
export function phraseConfirmationProblem(phrase: string, confirmation: unknown): PhraseConfirmationProblem | null {
  if (typeof confirmation !== 'string' || confirmation === '') return 'confirmation-missing'
  return confirmation === phrase ? null : 'confirmation-different'
}

/** The sentence the interface shows for a refusal. */
export function phraseConfirmationMessage(problem: PhraseConfirmationProblem): string {
  return problem === 'confirmation-missing' ? t('phrase-confirmation.confirmez-la-phrase-en-la-saisissant-une-seconde-fois') : t('passwords-panel.les-deux-phrases-ne-sont-pas-identiques')
}
