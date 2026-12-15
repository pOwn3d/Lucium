import { describe, expect, it } from 'vitest'
import { t } from './i18n'
import { phraseConfirmationMessage, phraseConfirmationProblem } from './phrase-confirmation'

// Synthetic phrases only: nothing here is, or looks like, a phrase someone uses.
const PHRASE = 'synthetic phrase one'

describe('the confirmation of a phrase typed twice', () => {
  it('accepts the same text typed a second time', () => {
    expect(phraseConfirmationProblem(PHRASE, PHRASE)).toBeNull()
  })

  it('refuses a confirmation that is absent, empty or not a text, and says it is missing', () => {
    for (const confirmation of [undefined, null, '', 42, {}, ['x']]) expect(phraseConfirmationProblem(PHRASE, confirmation), String(confirmation)).toBe('confirmation-missing')
  })

  it('refuses a confirmation that differs, even by a letter, a case or a space, and does not normalise it away', () => {
    for (const confirmation of ['synthetic phrase onE', 'Synthetic phrase one', `${PHRASE} `, 'synthetic phrase tow']) expect(phraseConfirmationProblem(PHRASE, confirmation), confirmation).toBe('confirmation-different')
    // « é » typed as one character or as two is the same to NFKC but not the same typing: a typo must refuse, never be absorbed.
    expect(phraseConfirmationProblem('caf\u00e9 and more words', 'cafe\u0301 and more words')).toBe('confirmation-different')
  })

  it('says each refusal in its own sentence, and neither holds the phrase', () => {
    const missing = phraseConfirmationMessage('confirmation-missing')
    const different = phraseConfirmationMessage('confirmation-different')
    expect(missing).toBe(t('phrase-confirmation.confirmez-la-phrase-en-la-saisissant-une-seconde-fois'))
    expect(different).toBe(t('passwords-panel.les-deux-phrases-ne-sont-pas-identiques'))
    expect(missing).not.toBe(different)
    for (const message of [missing, different]) expect(message).not.toContain(PHRASE)
  })
})
