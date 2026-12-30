// One word for one thing in the French catalogue (docs/glossaire.md), and a sentence that quotes a label quotes it as it is written.

import { describe, expect, it } from 'vitest'
import { en } from './i18n-en'
import { es } from './i18n-es'
import { fr } from './i18n-fr'

const lines = Object.entries(fr) as Array<[string, string]>
const having = (pattern: RegExp): string[] => lines.filter(([key, text]) => !key.endsWith('-synonymes') && pattern.test(text)).map(([key]) => key)

describe('the vocabulary of the French catalogue', () => {
  it.each([
    ['« barre de commandes », plural', /[Bb]arre de commande(?!s)/],
    ['« Archive », singular', /\bArchives\b/],
    ['a pointer clicks', /Touchez une étiquette/],
    ['always « vous »', /\bRetires-/],
    ['Lucium speaks of itself by name', /\bNous pouvons\b/],
    ['the list is « Aujourd’hui », its tabs « les onglets d’Aujourd’hui »', /onglets? du jour/],
    ['« vider » the cache', /[Ee]ffacer le cache/],
    ['the list of files is « Fichiers »', /[Bb]ibliothèque de fichiers/],
    ['the place is « Liste de lecture », « Lire plus tard » is the action', /([Ll]iste|[Dd]ans|[Cc]lasser|copie hors ligne de) («\s)?Lire plus tard/],
    ['the filter of the features says « activées »', /^(Allumées|Coupées) \{/]
  ])('%s', (_what, pattern) => {
    expect(having(pattern)).toEqual([])
  })

  it('tells the cache of the site from the whole one, in the same menu', () => {
    for (const catalogue of [fr, en, es]) expect(catalogue['toolbar.vider-le-cache-et-recharger']).not.toBe(catalogue['menu.effacer-le-cache-et-actualiser'])
  })

  it('names each secret by what it opens: « code de verrouillage », « mot de passe principal », « mot de passe du fichier » (« phrase secrète » is the one of the synchronization)', () => {
    expect(having(/[Pp]hrase (secrète|du verrou|du coffre)/).filter((key) => !key.startsWith('sync.'))).toEqual([])
  })

  it('never asks for « la phrase » of the vault: its secret is « mot de passe principal » in every sentence about it', () => {
    expect(having(/\bphrases?\b/i).filter((key) => /^(pwd|pwd-touch|passwords|passwords-panel|passwords-settings)\./.test(key))).toEqual([])
  })

  it('says « Fermer » for what the person does to a tab, « Archive » for the place it goes to', () => {
    expect(having(/Archiver (l’onglet|cet onglet|les onglets au-dessus|les onglets en dessous|les autres|\{count\}|«)/)).toEqual([])
    expect(new Set(['menu.archiver-l-onglet', 'ctx.fermer-l-onglet'].map((key) => fr[key as keyof typeof fr])).size).toBe(1)
  })

  it('answers « Bloquer » to a site that asks for a permission, as its choices are named', () => {
    for (const [key, words] of [['permissions.refuser', ['Bloquer', 'Block', 'Bloquear']], ['site-panel.refuse', ['Bloqué', 'Blocked', 'Bloqueado']]] as const) expect([fr[key], en[key], es[key]]).toEqual(words)
  })

  it('quotes the box of the tip of the day by its own name', () => {
    for (const catalogue of [fr, en, es]) expect(catalogue['discover.astuce-arretee']).toContain(catalogue['discover.astuce-case'])
  })
})
