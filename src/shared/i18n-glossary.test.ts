// One word for one thing in the French catalogue (docs/glossaire.md), and a sentence that quotes a label quotes it as it is written.

import { describe, expect, it } from 'vitest'
import { en } from './i18n-en'
import { es } from './i18n-es'
import { fr } from './i18n-fr'
import { ACTION_NOTICE_MS } from './toast'

const lines = Object.entries(fr) as Array<[string, string]>
const having = (pattern: RegExp): string[] => lines.filter(([, text]) => pattern.test(text)).map(([key]) => key)

describe('the vocabulary of the French catalogue', () => {
  it.each([
    ['« barre de commandes », plural', /[Bb]arre de commande(?!s)/],
    ['« Archive », singular', /\bArchives\b/],
    ['a pointer clicks', /Touchez une étiquette/],
    ['always « vous »', /\bRetires-/],
    ['Lucium speaks of itself by name', /\bNous pouvons\b/],
    ['the filter of the features says « activées »', /^(Allumées|Coupées) \{/]
  ])('%s', (_what, pattern) => {
    expect(having(pattern)).toEqual([])
  })

  it('announces the ten seconds the notice really stays', () => {
    expect(ACTION_NOTICE_MS).toBe(10_000)
    for (const key of ['space-manage.supprimer-aide', 'space-manage.supprimer-mis-de-cote-aide'] as const) {
      expect(fr[key]).toContain('dix secondes')
      expect(en[key]).toContain('ten seconds')
      expect(es[key]).toContain('diez segundos')
    }
  })

  it('quotes the box of the tip of the day by its own name', () => {
    for (const catalogue of [fr, en, es]) expect(catalogue['discover.astuce-arretee']).toContain(catalogue['discover.astuce-case'])
  })
})
