// The tokens of the new interface (src/renderer/ui/ui-tokens.css, read after src/renderer/tokens.css), measured: the pairs of the design handoff (jetons/contrastes.txt) in
// both schemes and for the ten space colours, and the promise that they change nothing for the surfaces that do not use them.

import { describe, expect, it } from 'vitest'
import tokensCss from '../renderer/tokens.css?raw'
import uiTokensCss from '../renderer/ui/ui-tokens.css?raw'
import { AA_CONTROL, AA_TEXT } from './contrast'
import { pairRatio, tokenValues, type Scheme, type TokenPair } from './design-tokens'

const SCHEMES: readonly Scheme[] = ['light', 'dark']
const SPACES = ['sable', 'rose', 'lavande', 'corail', 'orange', 'jaune', 'vert', 'turquoise', 'bleu', 'nuit']

const pair = (fg: string, bg: string, min: number): TokenPair => ({ fg: `var(--${fg})`, bg: `var(--${bg})`, min, use: `${fg} on ${bg}` })
const text = (fg: string, ...grounds: string[]): TokenPair[] => grounds.map((bg) => pair(fg, bg, AA_TEXT))
const control = (fg: string, ...grounds: string[]): TokenPair[] => grounds.map((bg) => pair(fg, bg, AA_CONTROL))

const ROLE_PAIRS: readonly TokenPair[] = [
  ...text('texte', 'fenetre', 'surface', 'accent-doux', 'danger-doux', 'attention-doux', 'info-doux', 'succes-doux'),
  ...text('texte-2', 'fenetre', 'surface', 'surface-2'),
  ...text('texte-3', 'fenetre', 'surface'),
  ...text('texte-inverse', 'inverse'),
  ...text('accent', 'surface', 'fenetre', 'accent-doux'),
  ...text('sur-accent', 'accent'),
  ...control('focus', 'surface', 'fenetre'),
  ...control('ligne-forte', 'surface'),
  ...text('danger', 'surface', 'danger-doux'),
  ...text('sur-danger', 'danger'),
  ...text('attention', 'surface', 'attention-doux'),
  ...text('succes', 'surface', 'succes-doux'),
  ...text('info', 'surface', 'info-doux')
]

const SPACE_PAIRS: readonly TokenPair[] = [...text('texte', 'espace'), ...text('texte-2', 'espace'), ...control('espace-glyphe', 'espace'), ...control('sur-espace-plein', 'espace-plein')]

const values = (scheme: Scheme, scopes: string[]) => tokenValues([tokensCss, uiTokensCss], { scheme, hue: 250, scopes })

function failures(pairs: readonly TokenPair[], scheme: Scheme, scopes: string[]): string[] {
  const worked = values(scheme, scopes)
  return pairs.flatMap((entry) => {
    const ratio = pairRatio(worked, entry, scheme)
    return ratio < entry.min ? [`${scheme} ${scopes.join('')}: ${entry.use} is ${ratio.toFixed(2)}:1, needs ${entry.min}`] : []
  })
}

describe('the tokens of the new interface', () => {
  it('reach their contrast in both schemes', () => {
    expect(SCHEMES.flatMap((scheme) => failures(ROLE_PAIRS, scheme, ['.lu']))).toEqual([])
  })

  it.each(SPACES)('reach their contrast on the space colour %s, in both schemes', (name) => {
    expect(SCHEMES.flatMap((scheme) => failures(SPACE_PAIRS, scheme, ['.lu', `.espace-${name}`]))).toEqual([])
  })

  it('cover every pair of the handoff', () => {
    expect((ROLE_PAIRS.length + SPACE_PAIRS.length * SPACES.length) * SCHEMES.length).toBe(138)
  })

  it('measure the new values, not the old ones of the same name', () => {
    expect(values('light', ['.lu']).get('--surface-2')).toBe('#EFEEF4')
    expect(values('dark', ['.lu']).get('--accent')).toBe('#A193F8')
  })

  it('leave the six names already taken as they were for every surface that does not carry `lu`', () => {
    const light = values('light', [])
    const dark = values('dark', [])
    expect([light.get('--surface'), dark.get('--surface'), light.get('--danger'), dark.get('--info')]).toEqual(['#ffffff', '#1e2027', '#c93a2f', '#6ea2ff'])
    expect(light.get('--accent')).toMatch(/^hsl\(250 /)
    expect(light.get('--surface-2')).toMatch(/^hsl\(250 /)
    expect(light.get('--focus')).toBe(light.get('--accent'))
  })
})
