import { describe, expect, it } from 'vitest'
import { UPDATE_CHOICES, UPDATE_POINTS_MAX, UPDATE_POINT_CHARS, updateChoiceOf, updatePoints } from './update-sheet'

describe('the points of the sheet « Lucium {version} est disponible »', () => {
  it('keeps three at most, without their list marks, empty lines left out', () => {
    expect(updatePoints('- Un\n\n* Deux\n• Trois\n1. Quatre\n# Cinq')).toEqual(['Un', 'Deux', 'Trois'])
    expect(updatePoints('# Nouveautés\r\n- Un\r\n- Deux')).toEqual(['Nouveautés', 'Un', 'Deux'])
    expect(UPDATE_POINTS_MAX).toBe(3)
  })

  it('gives none for notes with no line, and keeps a line that has no mark as it is', () => {
    expect(updatePoints('')).toEqual([])
    expect(updatePoints('  \n \n')).toEqual([])
    expect(updatePoints('Correctifs de sécurité')).toEqual(['Correctifs de sécurité'])
  })

  it('cuts a long line at a word, with an ellipsis, and never beyond the length it allows', () => {
    const long = `${'mot '.repeat(60)}fin`
    const [point] = updatePoints(long)
    expect(point!.endsWith('…')).toBe(true)
    expect(point!.length).toBeLessThanOrEqual(UPDATE_POINT_CHARS + 1)
    expect(point!.endsWith(' …')).toBe(false)
    // One word with no space to cut at is cut where it must be.
    expect(updatePoints('x'.repeat(300))[0]).toBe(`${'x'.repeat(UPDATE_POINT_CHARS)}…`)
  })
})

describe('the choice of the sheet, as the main process reads it', () => {
  it('knows three, and takes nothing else from the window', () => {
    for (const choice of UPDATE_CHOICES) expect(updateChoiceOf(choice)).toBe(choice)
    for (const value of ['', 'INSTALL', 'install ', undefined, null, 1, true, {}, ['install'], '__proto__', 'constructor']) expect(updateChoiceOf(value), String(value)).toBeNull()
  })
})
