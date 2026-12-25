// The tokens of the new interface (src/renderer/ui/ui-tokens.css, read after src/renderer/tokens.css), measured: the pairs of the design handoff (jetons/contrastes.txt) in
// both schemes and for the ten space colours, and the promise that they change nothing for the surfaces that do not use them.

import { describe, expect, it } from 'vitest'
import tokensCss from '../renderer/tokens.css?raw'
import uiTokensCss from '../renderer/ui/ui-tokens.css?raw'
import uiCss from '../renderer/ui/ui.css?raw'
import { AA_CONTROL, AA_TEXT } from './contrast'
import { colorOf, pairRatio, tokenValues, type Scheme, type TokenPair } from './design-tokens'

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
  ...control('ligne-forte', 'surface', 'surface-2'),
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
    expect((ROLE_PAIRS.length + SPACE_PAIRS.length * SPACES.length) * SCHEMES.length).toBe(140)
  })

  it('measure the new values, not the old ones of the same name', () => {
    expect(values('light', ['.lu']).get('--surface-2')).toBe('#EFEEF4')
    expect(values('dark', ['.lu']).get('--accent')).toBe('#A193F8')
  })

  // "Augmenter le contraste" (handoff § 16): --ligne takes the value of --ligne-forte and --texte-3 the one of --texte-2, whether the system asks (the media
  // query) or the setting forces it (data-contrast on the root).
  describe.each([
    ['the system asks', true],
    ['the setting forces it', 'forced']
  ] as const)('with « Augmenter le contraste » (%s)', (_how, contrast) => {
    const withContrast = (scheme: Scheme, scopes: string[]) => tokenValues([tokensCss, uiTokensCss], { scheme, hue: 250, scopes, contrast })

    it.each(SCHEMES)('gives the decorative line the value of the line of a control and the faintest text the one of the second text, in the %s scheme', (scheme) => {
      const worked = withContrast(scheme, ['.lu'])
      expect(worked.get('--ligne')).toBe(worked.get('--ligne-forte'))
      expect(worked.get('--texte-3')).toBe(worked.get('--texte-2'))
      expect(worked.get('--focus-largeur')).toBe('3px')
    })

    it('keeps every pair of the handoff, on the ten space colours too', () => {
      const failed = SCHEMES.flatMap((scheme) => {
        const worked = (scopes: string[]) => withContrast(scheme, scopes)
        const check = (pairs: readonly TokenPair[], scopes: string[]) =>
          pairs.flatMap((entry) => {
            const ratio = pairRatio(worked(scopes), entry, scheme)
            return ratio < entry.min ? [`${scheme} ${scopes.join('')}: ${entry.use} is ${ratio.toFixed(2)}:1, needs ${entry.min}`] : []
          })
        return [...check(ROLE_PAIRS, ['.lu']), ...SPACES.flatMap((name) => check(SPACE_PAIRS, ['.lu', `.espace-${name}`]))]
      })
      expect(failed).toEqual([])
    })
  })

  it('leaves the line and the faintest text as they are when nothing asks for more contrast', () => {
    for (const scheme of SCHEMES) {
      const worked = values(scheme, ['.lu'])
      expect(worked.get('--ligne')).not.toBe(worked.get('--ligne-forte'))
      expect(worked.get('--texte-3')).not.toBe(worked.get('--texte-2'))
      expect(worked.get('--focus-largeur')).toBe('2px')
    }
  })

  // "Réduire la transparence": the surfaces that carry text or hold a menu are opaque in every context, so there is nothing for the preference to take away.
  it.each([false, true, 'forced'] as const)('keeps the surfaces opaque when « Réduire la transparence » is %s', (transparency) => {
    for (const scheme of SCHEMES) {
      const worked = tokenValues([tokensCss, uiTokensCss], { scheme, hue: 250, scopes: ['.lu'], transparency })
      for (const name of ['fenetre', 'surface', 'surface-2', 'inverse', 'accent-doux', 'danger-doux', 'attention-doux', 'succes-doux', 'info-doux']) {
        expect(colorOf(worked, `var(--${name})`, scheme).a, `${scheme} --${name}`).toBe(1)
      }
    }
  })

  // "Réduire les animations": the three durations are nil for the system's wish and for the setting, and what appears fades in without moving.
  describe('with « Réduire les animations »', () => {
    const block = (head: string): string => {
      const start = uiTokensCss.indexOf(head)
      expect(start, head).toBeGreaterThanOrEqual(0)
      return uiTokensCss.slice(start, uiTokensCss.indexOf('}', start))
    }
    it.each(['@media (prefers-reduced-motion: reduce) {\n  :root {', ":root[data-motion='reduce'] {"])('makes every duration 0 ms (%s)', (head) => {
      const body = block(head)
      for (const name of ['--duree-courte', '--duree', '--duree-longue']) expect(body).toMatch(new RegExp(`${name}: 0ms;`))
    })

    it('swaps the movement of every surface that appears for a fade, for the system and for the setting', () => {
      const surfaces = ['.lu-menu', '.lu-popover', '.lu-sheet', '.lu-dialog']
      expect(uiCss).toMatch(/@keyframes lu-fade \{ from \{ opacity: 0; \} \}/)
      const system = uiCss.slice(uiCss.indexOf('@media (prefers-reduced-motion: reduce) {\n  .lu-menu'))
      const forced = uiCss.slice(uiCss.indexOf(":root[data-motion='reduce'] :is(.lu-menu"))
      for (const rule of [system, forced]) for (const surface of surfaces) expect(rule, surface).toContain(surface)
      expect(system).toContain('animation-name: lu-fade')
      expect(forced).toContain('animation-name: lu-fade')
      // The swap comes after every `animation` shorthand of the sheet: before one, it would be reset.
      expect(uiCss.lastIndexOf('animation: lu-')).toBeLessThan(uiCss.indexOf('@keyframes lu-fade'))
    })

    it('stops the spinner for the system and for the setting', () => {
      expect(uiCss).toContain('@media (prefers-reduced-motion: reduce) { .lu-spinner { animation: none; } }')
      expect(uiCss).toContain(":root[data-motion='reduce'] .lu-spinner { animation: none; }")
    })
  })

  it('leave the six names already taken as they were for every surface that does not carry `lu`', () => {
    const light = values('light', [])
    const dark = values('dark', [])
    expect([light.get('--surface'), dark.get('--surface'), light.get('--danger'), dark.get('--info')]).toEqual(['#ffffff', '#1e2027', '#b8352b', '#6ea2ff'])
    expect(light.get('--accent')).toMatch(/^hsl\(250 /)
    expect(light.get('--surface-2')).toMatch(/^hsl\(250 /)
    // The ring of the keyboard is the one exception: it takes the value of the handoff everywhere at once (tokens-handoff.test.ts).
    expect(light.get('--focus')).toBe('#3d2bd0')
    expect(dark.get('--focus')).toBe('#a193f8')
  })
})
