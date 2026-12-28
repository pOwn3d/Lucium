import { describe, expect, it } from 'vitest'
import { shortenFileName, splitFileName } from './file-name'

describe('splitFileName', () => {
  it('keeps the end of the name and the extension of a long file', () => {
    expect(splitFileName('rapport-annuel-de-la-maison-2026.pdf')).toEqual({ head: 'rapport-annuel-de-la-maison', tail: '-2026.pdf' })
  })

  it('leaves a short name whole', () => {
    expect(splitFileName('notes.txt')).toEqual({ head: 'notes.txt', tail: '' })
    expect(splitFileName('')).toEqual({ head: '', tail: '' })
  })

  it('takes no extension from a hidden file, or from a last dot followed by a sentence', () => {
    expect(splitFileName('.configuration-de-la-machine').tail).toBe('chine')
    expect(splitFileName('compte rendu. suite de la réunion').tail).toBe('union')
  })

  it('never cuts a character in two, and loses none', () => {
    const name = `photo-de-vacances-à-la-mer-${'🌊'.repeat(6)}.jpg`
    const { head, tail } = splitFileName(name)
    expect(head + tail).toBe(name)
    expect(tail).toBe(`${'🌊'.repeat(5)}.jpg`)
  })
})

describe('a name shortened for a box', () => {
  it('keeps its extension at the end', () => {
    const out = shortenFileName(`facture.pdf${' '.repeat(200)}.exe`, 120)
    expect([...out]).toHaveLength(120)
    expect(out.startsWith('facture.pdf')).toBe(true)
    expect(out.endsWith('.exe')).toBe(true)
    expect(shortenFileName('a.txt', 120)).toBe('a.txt')
  })
})
