// The pairing code of the folder (docs/synchronisation.md §33.5): drawn by Lucium from the system's generator, 128 bits, read back the same on every machine.

import { randomBytes } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'

vi.mock('node:crypto', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:crypto')>()
  return { ...real, randomBytes: vi.fn(real.randomBytes) }
})

import { FOLDER_PHRASE_LIMIT } from '@shared/sync-ipc'
import { PASSPHRASE_MAX } from '../export-crypto'
import { FOLDER_PHRASE_MAX, folderSecret, newFolderCode, readFolderCode } from './folder-code'

describe('newFolderCode', () => {
  it('draws 16 bytes from the generator of the system, and shows them as 26 characters in groups of five', () => {
    vi.mocked(randomBytes).mockClear()
    const code = newFolderCode()
    expect(randomBytes).toHaveBeenCalledTimes(1)
    expect(vi.mocked(randomBytes).mock.calls[0]?.[0]).toBe(16)
    expect(code).toMatch(/^[A-Z2-7]{5}(-[A-Z2-7]{5}){4}-[A-Z2-7]$/)
    expect(code.replace(/-/g, '')).toHaveLength(26)
  })

  it('never gives the same code twice', () => {
    expect(new Set(Array.from({ length: 50 }, () => newFolderCode())).size).toBe(50)
  })
})

describe('readFolderCode', () => {
  it('gives back, for what a person types or pastes, the one text the files are sealed with', () => {
    const code = newFolderCode()
    expect(readFolderCode(code)).toBe(code)
    expect(readFolderCode(` ${code.toLowerCase().replace(/-/g, ' ')}\n`)).toBe(code)
    expect(readFolderCode(code.replace(/-/g, ''))).toBe(code)
  })

  it.each([
    ['nothing', undefined],
    ['a number', 42],
    ['an empty text', ''],
    ['a short text', 'ABCDE-FGHIJ'],
    ['a letter out of the alphabet', 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-1'],
    ['a text of the right size with an 8', 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY-8'],
    ['padding bits that are not zero', 'AAAAA-AAAAA-AAAAA-AAAAA-AAAAA-7'],
    ['a very long text', 'A'.repeat(5000)]
  ])('refuses %s', (_name, input) => {
    expect(readFolderCode(input)).toBeNull()
  })
})

describe('folderSecret', () => {
  it('is the code alone for a group begun by 1.1.25, and the code and the phrase together for a group begun with one', () => {
    const code = newFolderCode()
    expect(folderSecret(code, null)).toBe(code)
    expect(folderSecret(code, 'quatre mots que je retiendrai')).toBe(`${code}\nquatre mots que je retiendrai`)
    // Neither is enough: the secret changes with each of the two.
    expect(folderSecret(code, 'quatre mots que je retiendrai')).not.toBe(folderSecret(code, 'quatre mots que je retiendrais'))
    expect(folderSecret(newFolderCode(), 'quatre mots que je retiendrai')).not.toBe(folderSecret(code, 'quatre mots que je retiendrai'))
  })

  it('takes a phrase typed with composed or decomposed letters for the same one', () => {
    const code = newFolderCode()
    expect(folderSecret(code, 'secr\u00e8te phrase de l\u00e9a')).toBe(folderSecret(code, 'secre\u0300te phrase de le\u0301a'))
  })

  it('stays under the limit of the seal with the longest phrase the page may send, and the page and the engine agree on that phrase', () => {
    expect(FOLDER_PHRASE_LIMIT).toBe(FOLDER_PHRASE_MAX)
    expect(folderSecret(newFolderCode(), 'x'.repeat(FOLDER_PHRASE_MAX)).length).toBeLessThanOrEqual(PASSPHRASE_MAX)
  })
})
