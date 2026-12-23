// The six combinations of density and shape (canvas X02), read from the sheet itself.
import { describe, expect, it } from 'vitest'
import sheet from './density-shape.css?raw'
import tokens from './tokens.css?raw'
import uiTokens from './ui/ui-tokens.css?raw'
import sidebar from './sidebar.css?raw'
import { DENSITIES, SHAPES, applyDensityShape, cardRadius, type Density, type Shape } from '@shared/density'

const css = sheet.replace(/\/\*[\s\S]*?\*\//g, '')
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }))
const declared = (selector: string): Record<string, string> => Object.fromEntries([...(rules.find((rule) => rule.selector === selector)?.body ?? '').matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]))
/** The value of a token as the sheets of 1.1.22 write it (the first declaration, the one of `:root`). */
const written = (source: string, name: string): string | undefined => new RegExp(`${name}:\\s*([^;]+);`).exec(source)?.[1]

// element: [token, compact, what the build draws as standard, airy]. Where the build's standard is not the board's (sections 16 and not 12, tiles 36 and
// not 40, menu lines 26 and not 24, settings rows 46 and not 44), compact and airy keep the board's step from the board's standard.
const DENSITY: Array<[string, string, string, string]> = [
  ['--ligne-barre', '26px', '32px', '38px'],
  ['--ligne-barre-compacte', '24px', '28px', '34px'],
  ['--ligne-menu', '24px', '26px', '30px'],
  ['--d-section-head', '24px', '28px', '32px'],
  ['--d-row-pad', '6px', '8px', '10px'],
  ['--d-tile', '30px', '36px', '42px'],
  ['--d-field', '26px', '30px', '34px'],
  ['--d-button', '24px', '28px', '32px'],
  ['--d-pref-row', '36px', '46px', '54px']
]
const SHARP: Array<[string, string, string]> = [['--r-petit', '6px', '4px'], ['--r-moyen', '8px', '4px'], ['--r-grand', '12px', '6px'], ['--r-feuille', '14px', '8px']]

const combinations = DENSITIES.flatMap((density) => SHAPES.map((shape): [Density, Shape] => [density, shape]))

describe('density and shape: six combinations', () => {
  it.each(combinations)('%s + %s: the attributes of the root and the values they give', (density, shape) => {
    const attributes: Record<string, string> = {}
    applyDensityShape({ setAttribute: (name, value) => void (attributes[name] = value), removeAttribute: (name) => void delete attributes[name] }, { density, shape })
    expect(attributes).toEqual({ ...(density === 'standard' ? {} : { 'data-density': density }), ...(shape === 'round' ? {} : { 'data-shape': shape }) })
    const tight = declared(`:root[data-density='${attributes['data-density']}']`)
    for (const [token, compact, standard, airy] of DENSITY) expect(tight[token] ?? standard, token).toBe({ compact, standard, airy }[density])
    const corners = declared(`:root[data-shape='${attributes['data-shape']}']`)
    for (const [token, round, sharp] of SHARP) expect(corners[token] ?? round, token).toBe(shape === 'sharp' ? sharp : round)
  })

  it('leaves the default alone: every rule is gated by an attribute that standard and round never set', () => {
    for (const { selector } of rules) {
      // Split on the commas between selectors, not those inside :is() or :not().
      for (const part of selector.split(/,(?![^(]*\))/)) expect(part.trim(), selector).toMatch(/^:root\[data-(density|shape)(=|\])/)
    }
  })

  it('compares with what the other sheets write', () => {
    for (const [token, , standard] of DENSITY.slice(0, 3)) expect(written(uiTokens, token), token).toBe(standard)
    for (const [token, round] of SHARP) expect(written(uiTokens, token), token).toBe(round)
    expect(written(uiTokens, '--t-texte')).toBe('13px')
    expect(sidebar).toContain('height: var(--ligne-barre)')
  })

  it('does not touch what does not move: the text, the icons, the width of the bar, the focus ring', () => {
    expect(css).not.toMatch(/--t-|font-size|--icone|--sidebar-width|--focus|\boutline\b/)
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i)
  })

  it('keeps every target of the compact density at 24 px or more', () => {
    for (const token of ['--ligne-barre', '--ligne-barre-compacte', '--ligne-menu', '--d-field', '--d-button', '--d-pref-row']) expect(parseFloat(declared(":root[data-density='compact']")[token]!), token).toBeGreaterThanOrEqual(24)
  })

  it('is loaded by the sheet every surface loads first', () => {
    expect(tokens.startsWith("@import './density-shape.css';")).toBe(true)
  })

  // The values that are not a token of the rows above: gaps, spaces between sections, and the corners the board gives an element of its own.
  it('gives the gaps, the section spaces and the corners of each element the board names', () => {
    const at = (density: string): string[] => ['--d-row-margin', '--d-section-top', '--d-section-bottom'].map((token) => declared(`:root[data-density='${density}']`)[token]!)
    // Gap 1 and 4 px (twice the margin of a row); sections 12 and 20 px around the 1 px line, the build's 16 minus and plus 4.
    expect([at('compact'), at('airy')]).toEqual([['0.5px', '7px', '5px'], ['2px', '12px', '8px']])
    const corner = (part: string): string | undefined => /border-radius:\s*([^;]+);/.exec(rules.find((rule) => rule.selector.startsWith(":root[data-shape='sharp']") && rule.selector.includes(part))?.body ?? '')?.[1]
    expect(['.tab,', '.favorite,', '.space-tile', '.lu-menu-row', '.drawn-menu-box .lu-menu', '.pref-group', '.pane-ring'].map(corner)).toEqual(['3px', '4px', '3px', '2px', '6px', '5px', '5px'])
  })

  // Rules of the other sheets that write their own radius: without a line here they stay round in the sharp shape.
  it.each([
    ['.settings-window .button', '4px'],
    ['.shell.outlined .stage::before', '5px'],
    ['.side-panel-header', '5px 5px 0 0'],
    ['.lu-message', '6px'],
    [':is(.pref-callout, .profile-box)', '5px']
  ])('sharpens %s', (element, radius) => {
    expect(rules.find((rule) => rule.selector === `:root[data-shape='sharp'] ${element}`)?.body.trim()).toBe(`border-radius: ${radius};`)
  })

  it('rounds the page card by the shape, inside the ring of a focused pane too', () => {
    expect([cardRadius('round', false), cardRadius('round', true), cardRadius('sharp', false), cardRadius('sharp', true)]).toEqual([8, 6, 5, 3])
  })
})
