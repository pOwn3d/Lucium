// The light variant of the two cards drawn over a page: a light fill that takes its tint from the page, and text of the light tokens that reads on it.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cardSurface, popoverSurface, spacePopoverSurface } from './command-bar-surface'
import { AA_CONTROL, AA_TEXT, compositeOver, contrastRatio, parseColor, relativeLuminance } from './contrast'
import { colorOf, tokenValues } from './design-tokens'

const PAGES = ['#ffffff', '#f0f0f0', '#808080', '#ffe600', '#1da1f2', '#ff0000', '#25d366', '#212225', '#000000']
const tokens = readFileSync(new URL('../renderer/tokens.css', import.meta.url), 'utf8')

describe('the light cards', () => {
  it.each([
    ['cardSurface', (page?: string) => cardSurface(page, 'light').fill],
    ['popoverSurface', (page?: string) => popoverSurface(page, 'light').fill]
  ])('%s is light over any page and takes its tint from it', (_name, fill) => {
    for (const page of PAGES) expect(relativeLuminance(parseColor(fill(page))!), page).toBeGreaterThan(0.7)
    expect(fill('#ff0000')).not.toBe(fill('#1da1f2'))
    // No tab: an empty light window lies behind.
    expect(fill(undefined)).toBe(fill('#ffffff'))
  })

  it('leave the dark cards as they were', () => {
    for (const page of PAGES) {
      expect(cardSurface(page, 'dark')).toEqual(cardSurface(page))
      expect(popoverSurface(page, 'dark')).toEqual(popoverSurface(page))
    }
  })

  it.each(['light', 'dark'] as const)('%s: the command bar reads its three texts at 4.5:1 and its focus ring at 3:1, on the card, a tile and the chosen row', (scheme) => {
    const lines: string[] = []
    for (const hue of Array.from({ length: 72 }, (_, i) => i * 5)) {
      const values = tokenValues(tokens, { scheme, hue })
      const of = (name: string) => colorOf(values, `var(${name})`, scheme)
      for (const page of PAGES) {
        const card = parseColor(cardSurface(page, scheme).fill)!
        const check = (ink: string, ground: string | null, min: number) => {
          const under = ground ? compositeOver(of(ground), card) : card
          const ratio = contrastRatio(of(ink), under)
          if (ratio < min) lines.push(`${ink} on ${ground ?? 'card'} over ${page}, hue ${hue}: ${ratio.toFixed(2)}`)
        }
        check('--text', null, AA_TEXT)
        check('--text-2', null, AA_TEXT)
        check('--text-3', null, AA_TEXT)
        check('--text-2', '--tile', AA_TEXT)
        check('--text-2', '--accent-soft', AA_TEXT)
        check('--focus', null, AA_CONTROL)
      }
    }
    expect(lines.slice(0, 8)).toEqual([])
  })
})

describe('the control center in the colour of the active space', () => {
  const colors = ['#ff0000', '#1da1f2', '#25d366']

  it.each(['dark', 'light'] as const)('leans toward the colour of the space, a different card for three different spaces (%s)', (scheme) => {
    const base = popoverSurface('#ffffff', scheme)
    const fills = colors.map((color) => spacePopoverSurface(base, color, scheme).fill)
    expect(new Set(fills).size).toBe(3)
    for (const fill of fills) expect(fill).not.toBe(base.fill)
    expect(colors.map((color) => spacePopoverSurface(base, color, scheme).tile)).not.toContain(base.tile)
  })

  it('comes back as it was without a usable colour, and the dark and light cards of the other panels are not touched', () => {
    const base = popoverSurface('#ffffff')
    expect(spacePopoverSurface(base, null)).toBe(base)
    expect(spacePopoverSurface(base, 'not-a-colour')).toBe(base)
    expect(popoverSurface('#ffffff')).toEqual(base)
  })

  it('is asked for by the site panel only: the downloads popover keeps the plain surface', () => {
    const panel = readFileSync(new URL('../renderer/SitePanel.tsx', import.meta.url), 'utf8')
    const downloads = readFileSync(new URL('../renderer/Panels.tsx', import.meta.url), 'utf8')
    expect(panel).toContain('spacePopoverSurface(surface, space ? spaceColorOf(space.theme) : null, scheme)')
    expect(panel).toContain('spaceColorVars(space.theme, scheme)')
    expect(downloads).not.toContain('spacePopoverSurface')
  })
})
