// A help is read in a bubble of 300 px or under a switch: past a few short sentences nobody reads it. What it leaves out is in docs/reglages-en-detail.md
// (the limits, the cases apart), which Aide › Documentation opens.

import { describe, expect, it } from 'vitest'
import { en } from './i18n-en'
import { es } from './i18n-es'
import { fr } from './i18n-fr'

/** The longest a text of the interface may be. */
const LONGEST = 420

/** Said whole before a choice is made, not beside a switch: what goes to the network, what a restored file replaces, what a trace holds, who sees the traffic of a profile. */
const WHOLE = new Set(['menu-actions.sans-action-de-votre-part-partent-du-reseau', 'menu-actions.a-votre-demande-seulement-le-chrome-web-store', 'menu-actions.vos-espaces-onglets-dossiers-favoris-retouches', 'menu-actions.la-trace-couvre-toutes-les-categories-d', 'extpage.tout-le-trafic-de-ce-profil-passera'])

describe('the texts of the interface', () => {
  it.each(Object.entries({ fr, en, es }))('hold in a few sentences, in %s', (_language, catalogue) => {
    const long = Object.entries(catalogue)
      .filter(([key, text]) => text.length > LONGEST && !WHOLE.has(key.replace(/\.hors-mac$/, '')))
      .map(([key, text]) => `${key} (${text.length})`)
    expect(long).toEqual([])
  })
})
