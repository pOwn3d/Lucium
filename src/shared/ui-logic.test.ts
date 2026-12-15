import { describe, expect, it } from 'vitest'
import { menuEntryByLetter, nextMenuEntry, nextSegment, passphraseProblem, passphraseState, selectKeyOutcome, type SelectKeyInput } from './ui-logic'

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

describe('the keys of a drop-down (§ 8.3)', () => {
  // Automatique, Clair, Grisé (disabled), Sombre; « Clair » holds the value.
  const labels = ['Automatique', 'Clair', 'Grisé', 'Sombre']
  const base: SelectKeyInput = { open: false, active: -1, chosen: 1, reachable: [true, true, false, true], labels, key: '' }
  const press = (key: string, more: Partial<SelectKeyInput> = {}) => selectKeyOutcome({ ...base, key, ...more })

  it('opens closed on the chosen option with the arrows, Enter and Space, and cancels the key', () => {
    for (const key of ['ArrowDown', 'ArrowUp', 'Enter', ' ']) expect(press(key), key).toEqual({ action: 'open', index: 1, prevent: true, stop: false })
  })

  it('opens on the first option when no option holds the value, on the last with End', () => {
    expect(press('ArrowDown', { chosen: -1 }).index).toBe(0)
    expect(press('End')).toMatchObject({ action: 'open', index: 3 })
  })

  it('opens on the option a letter starts, and leaves a key with a modifier or an unknown key to the page', () => {
    expect(press('s')).toMatchObject({ action: 'open', index: 3 })
    expect(press('s', { metaKey: true })).toMatchObject({ action: 'none', prevent: false })
    expect(press('x')).toMatchObject({ action: 'none', prevent: false })
  })

  it('moves open past a disabled option, round the ends, and by a page', () => {
    const open = { open: true, active: 1 }
    expect(press('ArrowDown', open).index).toBe(3)
    expect(press('ArrowDown', { open: true, active: 3 }).index).toBe(0)
    expect(press('End', open).index).toBe(3)
    expect(press('PageDown', open)).toMatchObject({ action: 'move', index: 3 })
    expect(press('PageUp', { open: true, active: 3 })).toMatchObject({ action: 'move', index: 0 })
    expect(press('a', { open: true, active: 3 })).toMatchObject({ action: 'move', index: 0, prevent: true })
  })

  it('chooses with Enter, Space and Alt+↑ ; Escape closes alone and stops there ; Tab leaves without cancelling', () => {
    const open = { open: true, active: 3 }
    for (const [key, altKey] of [['Enter', false], [' ', false], ['ArrowUp', true]] as const) expect(press(key, { ...open, altKey }), key).toEqual({ action: 'choose', index: 3, prevent: true, stop: false })
    expect(press('Escape', open)).toEqual({ action: 'close', index: -1, prevent: true, stop: true })
    expect(press('Tab', open)).toEqual({ action: 'close', index: -1, prevent: false, stop: false })
    // Closed, Escape is the window's.
    expect(press('Escape')).toMatchObject({ action: 'none', prevent: false, stop: false })
  })
})

describe('a passphrase typed twice (export)', () => {
  it('accepts the same phrase at the minimum', () => {
    expect(passphraseProblem('a'.repeat(8), 'a'.repeat(8), 8)).toBeNull()
  })

  it('refuses a confirmation that differs, empty or with one typo', () => {
    expect(passphraseProblem('a'.repeat(8), '', 8)).toBe('different')
    expect(passphraseProblem('a'.repeat(8), `${'a'.repeat(7)}b`, 8)).toBe('different')
  })

  it('refuses a phrase that is too short, even when confirmed, and says so first', () => {
    expect(passphraseProblem('a'.repeat(7), 'a'.repeat(7), 8)).toBe('short')
    expect(passphraseProblem('a'.repeat(7), 'b', 8)).toBe('short')
    expect(passphraseProblem('', '', 8)).toBe('short')
  })

  it('counts an emoji as one character, on the NFKC form', () => {
    expect(passphraseProblem('🔑'.repeat(7), '🔑'.repeat(7), 8)).toBe('short')
    expect(passphraseProblem('🔑'.repeat(8), '🔑'.repeat(8), 8)).toBeNull()
    expect(passphraseProblem('ﬁ'.repeat(4), 'ﬁ'.repeat(4), 8)).toBeNull()
  })
})
