// The texts of the design handoff (docs/refonte/textes/textes.csv) each come with a maximum length: the room the screen keeps for them (handoff § 16, last line).
// A text of the catalogues that is the handoff's French text must not have an English text longer than the maximum the handoff gives for it. The catalogues
// have their own keys, so the two are matched on the French text, which is the same sentence on both sides.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { en } from './i18n-en'
import { fr } from './i18n-fr'

interface HandoffText {
  id: string
  fr: string
  en: string
  max: number
}

/** The rows of a CSV with quoted fields (`"a, b"`, `""` for a quote, a line break inside a quote). */
function csvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      field = ''
      if (row.some((cell) => cell !== '')) rows.push(row)
      row = []
    } else field += ch
  }
  row.push(field)
  if (row.some((cell) => cell !== '')) rows.push(row)
  return rows
}

const csv = readFileSync(fileURLToPath(new URL('../../docs/refonte/textes/textes.csv', import.meta.url)), 'utf8')
const [header, ...body] = csvRows(csv)
const column = (name: string): number => header!.indexOf(name)
const texts: HandoffText[] = body.map((row) => ({ id: row[column('id')]!, fr: row[column('fr')]!, en: row[column('en')]!, max: Number(row[column('longueur max')]) }))

describe('the lengths of the texts of the handoff', () => {
  it('reads the whole file: a header of six columns and a number as every maximum', () => {
    expect(header).toEqual(['id', 'où', 'fr', 'en', 'longueur max', 'remarque'])
    expect(texts.length).toBeGreaterThan(200)
    expect(texts.filter((entry) => !Number.isInteger(entry.max) || entry.max <= 0).map((entry) => entry.id)).toEqual([])
  })

  it('are kept by the English catalogue: no text of the handoff is longer in English than the room it was given', () => {
    const keysOf = new Map<string, string[]>()
    for (const [key, text] of Object.entries(fr)) keysOf.set(text, [...(keysOf.get(text) ?? []), key])
    const english = en as Record<string, string>
    const over = texts.flatMap((entry) => (keysOf.get(entry.fr) ?? []).filter((key) => (english[key] ?? '').length > entry.max).map((key) => `${key} (${entry.id}): ${english[key]!.length} > ${entry.max}: ${english[key]}`))
    expect(over).toEqual([])
  })

  it('match at least a part of the handoff in the catalogues, so that the check above looks at something', () => {
    const french = new Set(Object.values(fr))
    expect(texts.filter((entry) => french.has(entry.fr)).length).toBeGreaterThan(20)
  })
})
