import { describe, expect, it } from 'vitest'
import { lockPhraseProblem, LOCK_PHRASE_MIN } from './lock'
import { phraseProblem } from './passwords'
import { t } from './i18n'
import { isTrivialPhrase } from './weak-phrase'

describe('isTrivialPhrase', () => {
  it.each(['aaaaaaaaaaaa', 'abababababab', 'abcabcabcabcab', '123456789012', 'abcdefghijkl', 'zyxwvutsrqpo', 'qwertyuiopas', 'Password1234', 'motdepasse123', 'azerty123456', 'kittenkitten'])('refuses %s', (phrase) => {
    expect(isTrivialPhrase(phrase)).toBe(true)
  })

  it.each(['river lamp stone', 'trois petits chats gris', 'Xk9!mQ2#vL7pRt', 'le-verrou-du-bureau'])('accepts %s', (phrase) => {
    expect(isTrivialPhrase(phrase)).toBe(false)
  })

  it('is applied to the phrase of the vault and to the phrase of the lock', () => {
    expect(phraseProblem('aaaaaaaaaaaa')).toBe(t('passwords.la-phrase-est-trop-courante'))
    expect(lockPhraseProblem('123456789012')).toBe(t('passwords.la-phrase-est-trop-courante'))
    expect(LOCK_PHRASE_MIN).toBe(12)
  })
})
