import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fr } from './i18n-fr'

// A sentence nothing reads is still translated, proofread and searched in, and one that promises something goes stale unseen: every key of the
// catalogues is named somewhere in the code. A key counts as named when it is written as a string (its plural and off-Mac forms follow it), or when
// its beginning is one of the composed ones below.
const COMPOSED: readonly { prefix: string; why: string }[] = [
  { prefix: 'boost.famille-', why: 'BoostEditor.tsx: t(`boost.famille-${font.kind}`)' },
  { prefix: 'settings.fonctions-cout-', why: 'the cost tags of a feature: t(`settings.fonctions-cout-${tag}`)' }
]

const root = join(__dirname, '../..')
const CODE = /\.(tsx?|mjs|cjs|js|swift|html)$/
const SKIPPED = /(^|\/)(node_modules|out|dist|\.build)(\/|$)|i18n-(fr|en|es)\.ts$|\.test\.tsx?$/

function sources(folder: string): string[] {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`
    if (SKIPPED.test(path)) return []
    if (entry.isDirectory()) return sources(path)
    return CODE.test(path) ? [path] : []
  })
}

/** The key without the endings the code never writes: the plural form and the sentence read away from macOS. */
const written = (key: string): string => key.replace(/\.hors-mac$/, '').replace(/\.(zero|one|two|few|many|other)$/, '').replace(/\.hors-mac$/, '')

function unusedKeys(keys: readonly string[], code: string): string[] {
  const named = new Set([...code.matchAll(/['"`]([\w.-]+)['"`]/g)].map((match) => match[1]))
  return keys.filter((key) => !named.has(key) && !named.has(written(key)) && !COMPOSED.some(({ prefix }) => key.startsWith(prefix)))
}

describe('the keys of the catalogues', () => {
  const code = ['src', 'scripts', 'tests'].flatMap(sources).map((path) => readFileSync(join(root, path), 'utf8')).join('\n')

  it('are all read by some code', () => {
    expect(unusedKeys(Object.keys(fr), code), 'Clés sans appelant : les retirer des trois catalogues, ou dire comment elles sont composées').toEqual([])
  })

  it('counts a plural or off-Mac form as read through its base, and a composed key through its prefix', () => {
    const call = "t('a.b'); tp('c.d', 2)"
    expect(unusedKeys(['a.b', 'a.b.hors-mac', 'c.d.one', 'c.d.other', 'boost.famille-systeme', 'a.gone'], call)).toEqual(['a.gone'])
  })

  it('keeps no composed prefix that matches no key', () => {
    for (const { prefix } of COMPOSED) expect(Object.keys(fr).some((key) => key.startsWith(prefix)), prefix).toBe(true)
  })
})
