import { describe, expect, it } from 'vitest'
import { MESSAGES_MAX, menuEntryByLetter, nextMenuEntry, nextSegment, passphraseState, pushMessage } from './ui-logic'

describe('the arrows of a segmented selector', () => {
  it('go round the ends and leave other keys alone', () => {
    expect([nextSegment(2, 3, 'ArrowRight'), nextSegment(0, 3, 'ArrowLeft'), nextSegment(1, 3, 'End'), nextSegment(1, 3, 'a'), nextSegment(0, 0, 'ArrowRight')]).toEqual([0, 2, 2, 1, -1])
  })
})

describe('the arrows of a menu', () => {
  // entry, separator, disabled, entry
  const reachable = [true, false, false, true]

  it('skip what takes no focus, and go round', () => {
    expect([nextMenuEntry(0, reachable, 'ArrowDown'), nextMenuEntry(3, reachable, 'ArrowDown'), nextMenuEntry(0, reachable, 'ArrowUp')]).toEqual([3, 0, 3])
  })

  it('start at the right end when no entry has the focus, and answer -1 for a menu with nothing to choose', () => {
    expect([nextMenuEntry(-1, reachable, 'ArrowDown'), nextMenuEntry(-1, reachable, 'ArrowUp'), nextMenuEntry(-1, [false], 'ArrowDown')]).toEqual([0, 3, -1])
  })
})

describe('a letter typed in a menu', () => {
  // Copier, separator, Coller (disabled), Couper, Effacer
  const labels = ['Copier', undefined, 'Coller', 'Couper', 'Effacer']
  const reachable = [true, false, false, true, true]

  it('goes to the next entry that starts with it, round past the end, and skips what takes no focus', () => {
    expect([menuEntryByLetter(-1, labels, reachable, 'c'), menuEntryByLetter(0, labels, reachable, 'c'), menuEntryByLetter(3, labels, reachable, 'C')]).toEqual([0, 3, 0])
  })

  it('does not tell accents apart', () => {
    expect(menuEntryByLetter(0, labels, reachable, 'é')).toBe(4)
  })

  it('answers -1 for a letter no entry starts with, a key that is no letter, and a space', () => {
    expect([menuEntryByLetter(0, labels, reachable, 'z'), menuEntryByLetter(0, labels, reachable, 'Tab'), menuEntryByLetter(0, labels, reachable, ' ')]).toEqual([-1, -1, -1])
  })
})

describe('the stack of messages', () => {
  it('keeps the newest three, the newest last, one per id', () => {
    let shown: { id: string }[] = []
    for (const id of ['a', 'b', 'c', 'd']) shown = pushMessage(shown, { id })
    expect(shown.map((entry) => entry.id)).toEqual(['b', 'c', 'd'])
    expect(pushMessage(shown, { id: 'b' }).map((entry) => entry.id)).toEqual(['c', 'd', 'b'])
    expect(MESSAGES_MAX).toBe(3)
  })
})

describe('a new passphrase', () => {
  it('needs 12 characters and twice the same', () => {
    expect(passphraseState('a'.repeat(11), 'a'.repeat(11))).toMatchObject({ longEnough: false, identical: true, ready: false })
    expect(passphraseState('a'.repeat(12), 'a'.repeat(11))).toMatchObject({ longEnough: true, identical: false, ready: false })
    expect(passphraseState('a'.repeat(12), 'a'.repeat(12))).toMatchObject({ longEnough: true, identical: true, ready: true })
    expect(passphraseState('a'.repeat(12), '').identical).toBeNull()
  })

  it('counts characters as a person does, and fills the gauge by length', () => {
    expect(passphraseState('🔑'.repeat(6), '').longEnough).toBe(false)
    expect([0, 1, 12, 16, 20].map((length) => passphraseState('a'.repeat(length), '').segments)).toEqual([0, 1, 2, 3, 4])
  })
})
