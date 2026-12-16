// The table of contrasts of two sheets drawn on the colour of a space: the layout bar of a split view (split-bar.css, with the « 62 / 38 » bubble of a
// drag of the divider) and the mini window (little.css: its header, its banner, its main button, its pin; then its space picker, its downloads tray
// and the window of a web application, which keep fixed colours). Every pair a person reads is measured in the light and the dark appearance, with
// « Augmenter le contraste » off, asked by the system and forced in Réglages, on the ten named colours, the twenty ready themes and the default.
// WCAG 2.2 AA: 4.5:1 for text, 3:1 for a glyph, a focus ring or the mark of a state (1.4.3, 1.4.11). The colours are read from the rules themselves,
// so a rule that goes back to a paler colour fails here. seen-surfaces-contrast.test.ts measures the secondary inks of both on every colour of the pad.

import { describe, expect, it } from 'vitest'
import littleCss from './little.css?raw'
import paletteCss from './palette.css?raw'
import splitBarCss from './split-bar.css?raw'
import tokensCss from './tokens.css?raw'
import uiTokensCss from './ui/ui-tokens.css?raw'
import { littleWindowVars } from '@shared/little'
import { AA_CONTROL, AA_TEXT, compositeOver, contrastRatio, parseColor, type Rgba } from '@shared/contrast'
import { colorOf, tokenValues, type Preference, type Scheme } from '@shared/design-tokens'
import { presetTheme } from '@shared/space-creation'
import { defaultTheme, resolveAppearance, spaceGround, themeHue, themeVars, type SpaceTheme } from '@shared/theme'
import { NAMED_COLORS } from '@shared/theme-colors'
import { READY_THEMES } from '@shared/theme-presets'
import { readyThemeRoleVars, spaceColorVars } from '@shared/theme-roles'

// ---------- reading the sheets ----------

const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** The blocks of a sheet: its rules outside any `@media`, and the inside of each `@media (…)` by its condition. */
function blocksOf(css: string): { outside: string; media: Map<string, string> } {
  const text = withoutComments(css)
  const media = new Map<string, string>()
  let outside = ''
  let from = 0
  for (;;) {
    const start = text.indexOf('@media', from)
    if (start < 0) return { outside: outside + text.slice(from), media }
    const open = text.indexOf('{', start)
    let depth = 1
    let end = open + 1
    while (end < text.length && depth > 0) depth += text[end++] === '{' ? 1 : text[end - 1] === '}' ? -1 : 0
    const condition = text.slice(start + '@media'.length, open).trim()
    media.set(condition, (media.get(condition) ?? '') + text.slice(open + 1, end - 1))
    outside += text.slice(from, start)
    from = end
  }
}

/** What the rules of a text declare, by selector then by property (the last one wins, as in the cascade of one file). */
function declarations(text: string): Map<string, Map<string, string>> {
  const bySelector = new Map<string, Map<string, string>>()
  for (const [, selectors, body] of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const one of selectors!.split(/,(?![^()]*\))/)) {
      const known = bySelector.get(one.trim()) ?? new Map<string, string>()
      for (const declaration of body!.split(';')) {
        const colon = declaration.indexOf(':')
        if (colon > 0) known.set(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).replace('!important', '').trim())
      }
      bySelector.set(one.trim(), known)
    }
  }
  return bySelector
}

/** What a sheet declares under exactly this selector for the context, or undefined: its `@media (prefers-contrast: more)` rules when the system asks for more contrast, its `:root[data-contrast='more']` ones when Réglages force it, else its plain rules. */
function declaredOrNone(css: string, selector: string, property: string, contrast: Preference = false): string | undefined {
  const { outside, media } = blocksOf(css)
  const more = contrast === true ? declarations(media.get('(prefers-contrast: more)') ?? '').get(selector)?.get(property) : undefined
  const forced = contrast === 'forced' ? declarations(outside).get(`:root[data-contrast='more'] ${selector}`)?.get(property) : undefined
  return more ?? forced ?? declarations(outside).get(selector)?.get(property)
}

/** The same for a declaration that must be there: a rule that was renamed or lost fails the test instead of being skipped. */
function declared(css: string, selector: string, property: string, contrast: Preference = false): string {
  const found = declaredOrNone(css, selector, property, contrast)
  if (found === undefined) throw new Error(`no ${property} under ${selector}`)
  return found
}

/** The colour of a `box-shadow` or an `outline` (its last word, a colour or a token). */
const colorWord = (value: string): string => /(var\([^)]*\)|#[0-9a-fA-F]+|[a-z-]+\([^)]*\))\s*$/.exec(value)![1]!

// ---------- the contexts ----------

/** The colours a person gives a space: the default, the ten named ones as « Nouvel espace » makes them, and the twenty ready themes. */
const THEMES: ReadonlyArray<{ id: string; theme: SpaceTheme }> = [
  { id: 'default', theme: defaultTheme() },
  ...NAMED_COLORS.map((named) => ({ id: named.id, theme: presetTheme(named.hex) })),
  ...READY_THEMES.map((ready) => ({ id: ready.id, theme: ready.theme }))
]
const SCHEMES: readonly Scheme[] = ['light', 'dark']
const CONTRASTS: readonly Preference[] = [false, true, 'forced']
const CONTRAST_NAMES: Record<string, string> = { false: 'standard', true: 'contrast asked', forced: 'contrast forced' }

interface Context {
  theme: SpaceTheme
  scheme: Scheme
  contrast: Preference
  /** The tokens as the element of the sheet sees them. */
  values: Map<string, string>
  /** The colour of the space under the sheet (§ 18.3). */
  ground: Rgba
}

/** A pair of a table: what is read, on what, and the minimum. Each layer of `on` is laid over the next one, the last over the ground of the context. */
interface Pair {
  surface: string
  name: string
  min: number
  ink: (c: Context) => string
  on: (c: Context) => readonly string[]
  /** Measured only in these contexts (a ring drawn only under more contrast). */
  when?: (c: Context) => boolean
}

function ratio(pair: Pair, c: Context): number {
  const under = [...pair.on(c)].reverse().reduce<Rgba>((below, layer) => compositeOver(colorOf(c.values, layer, c.scheme), below), c.ground)
  return contrastRatio(colorOf(c.values, pair.ink(c), c.scheme), under)
}

interface Row {
  surface: string
  name: string
  scheme: Scheme
  contrast: string
  min: number
  worst: number
  theme: string
}

/** The lowest ratio of each pair, by appearance and setting of contrast, over the themes: the table. A theme is measured in the appearance it is drawn in. */
function table(pairs: readonly Pair[], contextOf: (theme: SpaceTheme, scheme: Scheme, contrast: Preference) => Context): Row[] {
  const rows = new Map<string, Row>()
  for (const { id, theme } of THEMES) {
    for (const scheme of SCHEMES) {
      if (resolveAppearance(theme, scheme === 'dark') !== scheme) continue
      for (const contrast of CONTRASTS) {
        const c = contextOf(theme, scheme, contrast)
        for (const pair of pairs) {
          if (pair.when && !pair.when(c)) continue
          const key = `${pair.surface}|${pair.name}|${scheme}|${String(contrast)}`
          const measured = ratio(pair, c)
          const known = rows.get(key)
          if (!known || measured < known.worst) rows.set(key, { surface: pair.surface, name: pair.name, scheme, contrast: CONTRAST_NAMES[String(contrast)]!, min: pair.min, worst: measured, theme: id })
        }
      }
    }
  }
  return [...rows.values()]
}

const failures = (rows: readonly Row[]): string[] => rows.filter((row) => row.worst < row.min).map((row) => `${row.surface} · ${row.name} (${row.scheme}, ${row.contrast}, ${row.theme}): ${row.worst.toFixed(2)}:1, needs ${row.min}`)

// ---------- the layout bar of a split view ----------

/** The shell of the main window as App.tsx styles it for a space, then the sheets of the bar. */
function shellContext(sheet: string) {
  return (theme: SpaceTheme, scheme: Scheme, contrast: Preference): Context => {
    const inline = { ...themeVars(theme, scheme), ...readyThemeRoleVars(theme, scheme), ...spaceColorVars(theme, scheme) }
    const shell = `.shell { ${Object.entries(inline).filter(([name]) => name !== '--bg-gradient' && name !== '--grain-image').map(([name, value]) => `${name}: ${value}`).join('; ')} }`
    const values = tokenValues([tokensCss, paletteCss, uiTokensCss, sheet, shell], { scheme, hue: themeHue(theme), contrast })
    return { theme, scheme, contrast, values, ground: parseColor(spaceGround(theme, scheme))! }
  }
}

const splitPairs = (css: string): readonly Pair[] => {
  const pill = (): string => declared(css, '.split-bar', 'background')
  const hovered = ".sb-btn:hover:not([aria-pressed='true'])"
  const chosen = ".sb-btn[aria-pressed='true']"
  const surface = 'split bar'
  return [
    { surface, name: 'text of the bar', min: AA_TEXT, ink: () => declared(css, '.split-bar', 'color'), on: () => [pill()] },
    { surface, name: 'share (« 50/50 »…)', min: AA_TEXT, ink: () => declared(css, '.sb-btn', 'color'), on: () => [pill()] },
    { surface, name: 'share under the pointer', min: AA_TEXT, ink: () => declared(css, hovered, 'color'), on: () => [declared(css, hovered, 'background'), pill()] },
    { surface, name: 'chosen share', min: AA_TEXT, ink: () => declared(css, chosen, 'color'), on: () => [declared(css, chosen, 'background'), pill()] },
    { surface, name: 'ring of the chosen share, on the bar', min: AA_CONTROL, ink: () => colorWord(declared(css, chosen, 'box-shadow')), on: () => [pill()] },
    { surface, name: 'focus ring, on the bar', min: AA_CONTROL, ink: () => colorWord(declared(css, '.sb-btn:focus-visible', 'outline')), on: () => [pill()] },
    { surface, name: 'edge of the bar, on the space', min: AA_CONTROL, ink: (c) => declared(css, '.split-bar', 'border-color', c.contrast), on: () => [], when: (c) => c.contrast !== false },
    { surface, name: 'bubble « 62 / 38 »', min: AA_TEXT, ink: () => declared(css, '.split-share-bubble', 'color'), on: () => [declared(css, '.split-share-bubble', 'background')] }
  ]
}

describe('the layout bar of a split view: the table of its contrasts', () => {
  const rows = table(splitPairs(splitBarCss), shellContext(splitBarCss))

  it('measures every pair in both appearances and the three settings of contrast', () => {
    for (const scheme of SCHEMES) for (const contrast of Object.values(CONTRAST_NAMES)) expect(rows.filter((row) => row.scheme === scheme && row.contrast === contrast).length, `${scheme} ${contrast}`).toBeGreaterThanOrEqual(7)
  })

  it('reads at 4.5:1, and its rings at 3:1, on every colour of a space', () => {
    expect(failures(rows)).toEqual([])
  })

  it('measures what it says: the chosen share as it was (the ink of the space on the stronger wash) with a faint ring, and a bubble in the ink of a border, fail', () => {
    const paler = splitBarCss.replace('background: var(--surface-2); color: var(--texte); box-shadow: inset 0 0 0 1px var(--ligne-forte); }', 'background: var(--surface-2); color: var(--ligne-forte); box-shadow: inset 0 0 0 1px var(--ligne); }')
    expect(paler).not.toBe(splitBarCss)
    const lines = failures(table(splitPairs(paler), shellContext(paler)))
    expect(lines.some((line) => line.startsWith('split bar · chosen share ('))).toBe(true)
    expect(lines.some((line) => line.startsWith('split bar · ring of the chosen share'))).toBe(true)
    const bubble = splitBarCss.replace('color: var(--texte-inverse);', 'color: var(--ligne-forte);')
    expect(bubble).not.toBe(splitBarCss)
    expect(failures(table(splitPairs(bubble), shellContext(bubble))).some((line) => line.startsWith('split bar · bubble'))).toBe(true)
  })
})

// ---------- the mini window ----------

/** The variables of the header of a mini window over a space (`.la.themed`, `.la.light` when the space is light), for the context. */
function laVars(css: string, scheme: Scheme, contrast: Preference): Record<string, string> {
  const vars: Record<string, string> = {}
  const { outside } = blocksOf(css)
  const plain = declarations(outside)
  for (const selector of ['.la', ...(scheme === 'light' ? ['.la.light'] : []), '.la.themed']) for (const [name, value] of plain.get(selector) ?? []) if (name.startsWith('--la-')) vars[name] = value
  // Not every ink has a variant for more contrast: the plain one, already in `vars`, then stays.
  for (const name of ['--la-fg', '--la-glyph', '--la-host']) vars[name] = declaredOrNone(css, '.la.themed', name, contrast) ?? vars[name]!
  return vars
}

function littleContext(css: string) {
  return (theme: SpaceTheme, scheme: Scheme, contrast: Preference): Context => {
    const inline = { ...littleWindowVars(theme, scheme), ...laVars(css, scheme, contrast) }
    const la = `.la { ${Object.entries(inline).filter(([name]) => name !== '--bg-gradient' && name !== '--grain-image').map(([name, value]) => `${name}: ${value}`).join('; ')} }`
    const values = tokenValues([tokensCss, paletteCss, la], { scheme, hue: themeHue(theme), contrast })
    return { theme, scheme, contrast, values, ground: parseColor(spaceGround(theme, scheme))! }
  }
}

const littlePairs = (css: string): readonly Pair[] => {
  const surface = 'mini window'
  const strip = (c: Context): string => declared(css, c.scheme === 'light' ? '.la.light .la-strip' : '.la-strip', 'background')
  const accent = (): string => declared(css, '.la-open', 'background')
  const onAccent = (): string => declared(css, '.la-open', 'color')
  return [
    { surface, name: 'title, in the field', min: AA_TEXT, ink: () => 'var(--la-fg)', on: () => ['var(--la-field)'] },
    { surface, name: 'address, in the field', min: AA_TEXT, ink: () => 'var(--la-host)', on: () => ['var(--la-field)'] },
    { surface, name: 'back, forward, reload, copy', min: AA_CONTROL, ink: () => declared(css, '.la-sq', 'color'), on: () => ['var(--la-field)'] },
    { surface, name: 'the same under the pointer', min: AA_CONTROL, ink: () => declared(css, '.la-sq:hover', 'color'), on: () => [declared(css, '.la-sq:hover', 'background'), 'var(--la-field)'] },
    { surface, name: 'their focus ring, in the field', min: AA_CONTROL, ink: () => colorWord(declared(css, '.la-sq:focus-visible', 'outline')), on: () => ['var(--la-field)'] },
    { surface, name: '« Ouvrir dans la fenêtre »', min: AA_TEXT, ink: onAccent, on: () => [accent()] },
    { surface, name: '« Ouvrir dans la fenêtre » under the pointer', min: AA_TEXT, ink: onAccent, on: () => [declared(css, '.la-open-main:hover', 'background'), accent()] },
    { surface, name: 'its key (⌘O)', min: AA_TEXT, ink: onAccent, on: () => [declared(css, '.la-open-main kbd', 'background').replace('currentColor', onAccent()), accent()] },
    { surface, name: 'its key under the pointer', min: AA_TEXT, ink: onAccent, on: () => [declared(css, '.la-open-main kbd', 'background').replace('currentColor', onAccent()), declared(css, '.la-open-main:hover', 'background'), accent()] },
    { surface, name: 'its focus ring', min: AA_CONTROL, ink: () => colorWord(declared(css, '.la-open button:focus-visible', 'outline')), on: () => [accent()] },
    { surface, name: 'pin « Garder ouvert »', min: AA_CONTROL, ink: () => declared(css, '.la-pin', 'color'), on: () => [declared(css, '.la-pin', 'background')] },
    { surface, name: 'pin under the pointer', min: AA_CONTROL, ink: () => declared(css, '.la-pin:hover', 'color'), on: () => [declared(css, '.la-pin:hover', 'background')] },
    { surface, name: 'pin pressed', min: AA_CONTROL, ink: () => declared(css, ".la-pin[aria-pressed='true']", 'color'), on: () => [declared(css, ".la-pin[aria-pressed='true']", 'background')] },
    { surface, name: 'pin focus ring, on the space', min: AA_CONTROL, ink: () => colorWord(declared(css, '.la-pin:focus-visible', 'outline')), on: () => [] },
    { surface, name: 'text of the banner', min: AA_TEXT, ink: () => declared(css, '.la-strip', 'color'), on: (c) => [strip(c)] },
    { surface, name: 'icon of the banner', min: AA_CONTROL, ink: () => declared(css, '.la-strip-icon', 'color'), on: (c) => [strip(c)] },
    { surface, name: 'icon of a kept window', min: AA_CONTROL, ink: (c) => declared(css, c.scheme === 'light' ? '.la.light .la-strip.kept .la-strip-icon' : '.la-strip.kept .la-strip-icon', 'color'), on: (c) => [strip(c)] },
    { surface, name: 'link of the banner under the pointer', min: AA_TEXT, ink: () => declared(css, '.la-strip-link', 'color'), on: (c) => [declared(css, '.la-strip-link:hover', 'background'), strip(c)] },
    { surface, name: 'focus ring of the banner link', min: AA_CONTROL, ink: () => colorWord(declared(css, '.la-strip-link:focus-visible', 'outline')), on: (c) => [strip(c)] }
  ]
}

describe('the mini window over a space: the table of its contrasts', () => {
  const rows = table(littlePairs(littleCss), littleContext(littleCss))

  it('measures every pair in both appearances and the three settings of contrast', () => {
    for (const scheme of SCHEMES) for (const contrast of Object.values(CONTRAST_NAMES)) expect(rows.filter((row) => row.scheme === scheme && row.contrast === contrast).length, `${scheme} ${contrast}`).toBe(littlePairs(littleCss).length)
  })

  it('reads at 4.5:1, and its glyphs and rings at 3:1, on every colour of a space', () => {
    expect(failures(rows)).toEqual([])
  })

  it('measures what it says: a banner in the fixed grey of the glyphs, and a focus ring of white on white, fail', () => {
    const grey = littleCss.replace('.la-strip { position: absolute; left: 0; right: 0; bottom: 0; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 0 4px 0 12px; font-size: 12px; font-weight: 500; color: var(--la-fg);', '.la-strip { position: absolute; left: 0; right: 0; bottom: 0; box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 0 4px 0 12px; font-size: 12px; font-weight: 500; color: var(--fixed-787681);')
    expect(grey).not.toBe(littleCss)
    expect(failures(table(littlePairs(grey), littleContext(grey))).some((line) => line.startsWith('mini window · text of the banner'))).toBe(true)
    const white = littleCss.replace('.la-sq:focus-visible { outline: 2px solid var(--accent);', '.la-sq:focus-visible { outline: 2px solid var(--fixed-ffffff-60);')
    expect(white).not.toBe(littleCss)
    expect(failures(table(littlePairs(white), littleContext(white))).some((line) => line.startsWith('mini window · their focus ring'))).toBe(true)
  })
})

// ---------- what keeps fixed colours: the header before a space is known, the space picker, the tray, the window of a web application ----------

interface FixedPair {
  name: string
  min: number
  ink: string
  /** From the top layer down; the last one is opaque. */
  on: readonly string[]
}

const fixedValues = tokenValues([tokensCss, paletteCss], { scheme: 'dark', hue: 250, contrast: false })
const fixedRatio = (pair: FixedPair, scheme: Scheme = 'dark'): number => {
  const layers = pair.on.map((layer) => colorOf(fixedValues, layer, scheme))
  const under = layers.slice(0, -1).reduceRight<Rgba>((below, layer) => compositeOver(layer, below), layers.at(-1)!)
  return contrastRatio(colorOf(fixedValues, pair.ink, scheme), under)
}

const fixedPairs = (css: string): readonly FixedPair[] => {
  const la = declarations(blocksOf(css).outside).get('.la')!
  const ends = /linear-gradient\(155deg, (var\([^)]+\)), (var\([^)]+\))\)\)/.exec(la.get('background')!)!.slice(1, 3)
  const wa = declarations(blocksOf(css).outside).get('.wa')!
  const waLight = declarations(blocksOf(css).media.get('(prefers-color-scheme: light)') ?? '').get('.wa')!
  return [
    ...ends.flatMap((end) => [
      { name: `header before a space is known, title, on ${end}`, min: AA_TEXT, ink: la.get('--la-fg')!, on: [la.get('--la-field')!, end] },
      { name: `header before a space is known, address, on ${end}`, min: AA_TEXT, ink: la.get('--la-host')!, on: [la.get('--la-field')!, end] },
      { name: `header before a space is known, glyphs, on ${end}`, min: AA_CONTROL, ink: la.get('--la-glyph')!, on: [la.get('--la-field')!, end] }
    ]),
    { name: 'space picker, name of a space', min: AA_TEXT, ink: declared(css, '.lp', 'color'), on: [declared(css, '.lp', 'background')] },
    { name: 'space picker, name of the chosen space', min: AA_TEXT, ink: declared(css, '.lp', 'color'), on: [declared(css, '.lp-list li.on', 'background')] },
    { name: 'space picker, placeholder of the search', min: AA_TEXT, ink: declared(css, '.lp-input::placeholder', 'color'), on: [declared(css, '.lp', 'background')] },
    { name: 'space picker, lens', min: AA_CONTROL, ink: declared(css, '.lp-lens', 'color'), on: [declared(css, '.lp', 'background')] },
    { name: 'space picker, fold button', min: AA_CONTROL, ink: declared(css, '.lp-fold', 'color'), on: [declared(css, '.lp-fold', 'background')] },
    { name: 'space picker, « no space »', min: AA_TEXT, ink: declared(css, '.lp-list li.lp-empty', 'color'), on: [declared(css, '.lp', 'background')] },
    { name: 'tray, name of a download', min: AA_TEXT, ink: declared(css, '.lt-name', 'color'), on: [declared(css, '.lt', 'background')] },
    { name: 'tray, status', min: AA_TEXT, ink: declared(css, '.lt-status', 'color'), on: [declared(css, '.lt', 'background')] },
    { name: 'tray, buttons', min: AA_CONTROL, ink: declared(css, '.lt-btn', 'color'), on: [declared(css, '.lt', 'background')] },
    { name: 'tray, buttons under the pointer', min: AA_CONTROL, ink: declared(css, '.lt-btn:hover', 'color'), on: [declared(css, '.lt-btn:hover', 'background')] },
    { name: 'tray, icon of a file', min: AA_CONTROL, ink: declared(css, '.lt-icon', 'color'), on: [declared(css, '.lt', 'background')] },
    { name: 'tray, bubble text', min: AA_TEXT, ink: declared(css, '.lt-bubble', 'color'), on: [declared(css, '.lt-bubble', 'background')] },
    { name: 'tray, bubble button', min: AA_TEXT, ink: declared(css, '.lt-bubble-btn', 'color'), on: [declared(css, '.lt-bubble-btn', 'background')] },
    { name: 'tray, bubble main button', min: AA_TEXT, ink: declared(css, '.lt-bubble-btn.primary', 'color'), on: [declared(css, '.lt-bubble-btn.primary', 'background')] },
    { name: 'web application, dark, name', min: AA_TEXT, ink: wa.get('color')!, on: [wa.get('background')!] },
    { name: 'web application, dark, glyphs', min: AA_CONTROL, ink: wa.get('--la-glyph')!, on: [wa.get('background')!] },
    { name: 'web application, light, name', min: AA_TEXT, ink: waLight.get('color')!, on: [waLight.get('background')!] },
    { name: 'web application, light, glyphs', min: AA_CONTROL, ink: waLight.get('--la-glyph')!, on: [waLight.get('background')!] }
  ]
}

describe('the parts of the mini window that keep fixed colours: the table of their contrasts', () => {
  // They follow no setting of contrast and no space: one measure stands for the three settings.
  it('read at 4.5:1, and their glyphs at 3:1', () => {
    const lines = fixedPairs(littleCss).flatMap((pair) => {
      const measured = fixedRatio(pair)
      return measured < pair.min ? [`${pair.name}: ${measured.toFixed(2)}:1, needs ${pair.min}`] : []
    })
    expect(lines).toEqual([])
  })

  it('measures what it says: a status of the tray in the grey of its icons fails', () => {
    const paler = littleCss.replace('.lt-status { color: var(--fixed-969698);', '.lt-status { color: var(--fixed-2e2e32);')
    expect(paler).not.toBe(littleCss)
    const status = fixedPairs(paler).find((pair) => pair.name === 'tray, status')!
    expect(fixedRatio(status)).toBeLessThan(AA_TEXT)
  })
})
