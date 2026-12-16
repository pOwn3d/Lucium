// The contrast of three surfaces a person sees all day, measured on what the stylesheets declare: the site control center and the downloads popover
// (two dark cards whose fill is computed from the page behind them), and the main button of the first-launch guide; then what is written on the
// background of a space whatever its colour (the sidebar, the empty page, the layout bar of a split view, the mini window), and the address of a
// private window. WCAG 2.2 AA: 4.5:1 for text, 3:1 for glyphs (1.4.3 and 1.4.11). The colours are read from the rules themselves and worked out with the tokens, so a rule that goes back to a
// paler token, to a lighter fill or to a colour written in place fails here. The toolbar tinted by the page is measured in shared/theme.test.ts.

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import commandBarCss from './command-bar.css?raw'
import firstLaunchCss from './first-launch.css?raw'
import littleCss from './little.css?raw'
import notesCss from './notes.css?raw'
import paletteCss from './palette.css?raw'
import popoversCss from './popovers.css?raw'
import settingsCss from './settings.css?raw'
import shortcutHelpCss from './shortcut-help.css?raw'
import sidebarCss from './sidebar.css?raw'
import sitePanelCss from './site-panel.css?raw'
import splitBarCss from './split-bar.css?raw'
import stylesCss from './styles.css?raw'
import themeEditorCss from './theme-editor.css?raw'
import tokensCss from './tokens.css?raw'
import toolbarCss from './toolbar.css?raw'
import uiCss from './ui/ui.css?raw'
import uiTokensCss from './ui/ui-tokens.css?raw'
import { popoverSurface, spacePopoverSurface } from '@shared/command-bar'
import { readyThemeRoleVars, spaceColorVars, spaceInkVars, spaceTokens } from '@shared/theme-roles'
import { AA_CONTROL, AA_TEXT, compositeOver, contrastRatio, parseColor, relativeLuminance, type Rgba } from '@shared/contrast'
import { colorOf, tokenValues, type Preference, type Scheme } from '@shared/design-tokens'
import { privateTheme } from '@shared/private-window'
import { presetTheme } from '@shared/space-creation'
import { cleanTheme, colorAtPadPoint, defaultTheme, hexToHsl, hslToHex, mix, spaceGround, themeHue, themeVars, type SpaceTheme } from '@shared/theme'
import { NAMED_COLORS } from '@shared/theme-colors'

// Every test of this file that sweeps works the tokens out at hundreds of hues, in two appearances and three settings of contrast: up to a second of
// processor each, which a machine with every core taken stretches past the 5 s a test has by default.
vi.setConfig({ testTimeout: 30_000 })

/** What a function of one text gave, kept by that text: the sweeps below ask the same sheets the same thing at hundreds of hues. */
function once<T>(work: (css: string) => T): (css: string) => T {
  const known = new Map<string, T>()
  return (css) => {
    if (!known.has(css)) known.set(css, work(css))
    return known.get(css)!
  }
}

/** What a stylesheet declares, by selector then by property: the last rule wins, as in the cascade of one file. */
const declarationsOf = once((css: string): Map<string, Map<string, string>> => {
  const bySelector = new Map<string, Map<string, string>>()
  for (const [, selectors, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const declarations: Array<[string, string]> = []
    for (const declaration of body!.split(';')) {
      const colon = declaration.indexOf(':')
      if (colon > 0) declarations.push([declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()])
    }
    // The commas that separate the selectors of a rule, not the ones inside `:is(.a, .b)`.
    for (const one of selectors!.split(/,(?![^()]*\))/)) {
      const selector = one.trim()
      const known = bySelector.get(selector) ?? new Map<string, string>()
      for (const [property, value] of declarations) known.set(property, value)
      bySelector.set(selector, known)
    }
  }
  return bySelector
})

/** What a stylesheet declares for a property under exactly this selector; null when it declares none. */
function declaredOrNone(css: string, selector: string, property: string): string | null {
  return declarationsOf(css).get(selector)?.get(property) ?? null
}

/** The same for a declaration that must be there: a rule that was renamed or lost fails the test instead of being skipped. */
function declared(css: string, selector: string, property: string): string {
  const found = declaredOrNone(css, selector, property)
  if (found === null) throw new Error(`no ${property} under ${selector}`)
  return found
}

/** The tokens of a context, worked out once for a sheet of tokens: a sweep and the sweeps that prove it measure the same contexts against several sheets. */
const workedTokens = new Map<string, Map<string, Map<string, string>>>()
function tokensAt(tokens: string, scheme: Scheme, hue: number, contrast: Preference): Map<string, string> {
  const ofSheet = workedTokens.get(tokens) ?? new Map<string, Map<string, string>>()
  workedTokens.set(tokens, ofSheet)
  const key = `${scheme} ${hue} ${contrast}`
  const known = ofSheet.get(key)
  if (known) return known
  const worked = tokenValues(tokens, { scheme, hue, contrast })
  ofSheet.set(key, worked)
  return worked
}

const CONTRASTS: readonly Preference[] = [false, true, 'forced']
const label = (contrast: Preference): string => (contrast ? ` +contrast ${contrast}` : '')

// ---------- the two cards over a page ----------

/** The pages behind a card: white (a page that declares no colour, the lightest card), light greys, brand colours, a dark page. */
const PAGES = ['#ffffff', '#f0f0f0', '#c0c0c0', '#808080', '#ffe600', '#1da1f2', '#ff0000', '#25d366', '#212225', '#000000']
/** Every hue a space can have changes the accent: the ten named colours, and the wheel every 5 degrees. */
const HUES = [...new Set([...NAMED_COLORS.map((color) => Math.round(hexToHsl(color.hex).h)), ...Array.from({ length: 72 }, (_, i) => i * 5)])]

interface CardPart {
  name: string
  /** The stylesheet and the selector whose `color` is measured. */
  css: string
  selector: string
  /** An opacity declared by another rule, laid on the colour. */
  opacity?: { selector: string }
  min: number
  /** What the part sits on: the card, or a tile of the tokens laid over the card (a row under the pointer, a disc). */
  grounds: ReadonlyArray<'card' | '--tile' | '--tile-active'>
}

const scc = (selector: string): string => `body.overlay ${selector}`
const CARD_PARTS: readonly CardPart[] = [
  { name: 'state of a setting', css: sitePanelCss, selector: scc('.scc-setting-text span'), min: AA_TEXT, grounds: ['card'] },
  { name: 'name of a setting', css: sitePanelCss, selector: scc('.scc-setting-text strong'), min: AA_TEXT, grounds: ['card'] },
  { name: 'summary of a section', css: sitePanelCss, selector: scc('.scc-section-sum'), min: AA_TEXT, grounds: ['card', '--tile'] },
  { name: 'title of a section', css: sitePanelCss, selector: scc('.scc-section-head'), min: AA_TEXT, grounds: ['card', '--tile'] },
  { name: 'chevron of a section', css: sitePanelCss, selector: scc('.scc-section-chevron'), min: AA_CONTROL, grounds: ['card', '--tile'] },
  { name: 'buttons of a Tweak at rest', css: sitePanelCss, selector: scc('.scc-boost-action'), min: AA_CONTROL, grounds: ['card'] },
  { name: 'button of a Tweak under the pointer', css: sitePanelCss, selector: scc('.scc-boost-action:hover'), min: AA_CONTROL, grounds: ['--tile'] },
  { name: 'bin of a Tweak under the pointer or the focus', css: sitePanelCss, selector: scc('.scc-boost-action.scc-delete:hover'), min: AA_CONTROL, grounds: ['card', '--tile'] },
  { name: 'glyph of a setting that is off', css: sitePanelCss, selector: scc('.scc-badge'), min: AA_CONTROL, grounds: ['--tile-active'] },
  { name: 'link that forgets a permission', css: sitePanelCss, selector: scc('.scc-perm-forget'), min: AA_TEXT, grounds: ['card'] },
  { name: 'connection', css: sitePanelCss, selector: scc('.scc-secure'), min: AA_TEXT, grounds: ['--tile'] },
  { name: 'status of a download', css: popoversCss, selector: '.dlpop .dlpop-status', min: AA_TEXT, grounds: ['card', '--tile'] },
  { name: 'no download', css: popoversCss, selector: '.dlpop .dlpop-empty', min: AA_TEXT, grounds: ['card'] },
  { name: 'name of a cancelled download', css: popoversCss, selector: '.dlpop .dlpop-row.cancelled .dlpop-name', min: AA_TEXT, grounds: ['card', '--tile'] },
  { name: 'icon of a download', css: popoversCss, selector: '.dlpop .dlpop-icon', min: AA_CONTROL, grounds: ['card', '--tile'] },
  { name: 'button of a download', css: popoversCss, selector: '.dlpop .dlpop-button', min: AA_CONTROL, grounds: ['card', '--tile'] }
]

/** The parts of the two cards under their minimum, for a stylesheet of tokens and a fill of the card, in one appearance. */
function cardFailures(parts: readonly CardPart[], fillOf: (page: string) => string, scheme: Scheme = 'dark', hues: readonly number[] = HUES): string[] {
  const lines: string[] = []
  for (const contrast of CONTRASTS) {
    for (const hue of hues) {
      const values = tokensAt(tokensCss, scheme, hue, contrast)
      // The hue only moves the accent: the other pages are measured at one hue.
      for (const page of hue === 250 ? PAGES : ['#ffffff']) {
        const card = parseColor(fillOf(page))!
        for (const part of parts) {
          const ink = colorOf(values, declared(part.css, part.selector, 'color'), scheme)
          const opacity = part.opacity ? Number(declared(part.css, part.opacity.selector, 'opacity')) : 1
          for (const ground of part.grounds) {
            const under = ground === 'card' ? card : compositeOver(colorOf(values, `var(${ground})`, scheme), card)
            const ratio = contrastRatio({ ...ink, a: ink.a * opacity }, under)
            if (ratio < part.min) lines.push(`${part.name} on ${ground} over a ${page} page, hue ${hue}${label(contrast)}: ${ratio.toFixed(2)}:1, needs ${part.min}`)
          }
        }
      }
    }
  }
  return lines
}

describe('the site control center and the downloads popover, over any page', () => {
  const fill = (page: string): string => popoverSurface(page).fill

  it('read their text at 4.5:1 and their glyphs at 3:1, on the card and on a row under the pointer, at every hue, with "Increase contrast" on or off', () => {
    expect(cardFailures(CARD_PARTS, fill).slice(0, 8)).toEqual([])
  })

  it('read the same in the light appearance, on the light card', () => {
    expect(cardFailures(CARD_PARTS, (page) => popoverSurface(page, 'light').fill, 'light').slice(0, 8)).toEqual([])
  })

  // The control center leans toward the colour of the active space: every ink keeps its contrast on that card, for every colour a space can have,
  // in both appearances. The sweep covers the wheel every 15 degrees at full and at pale saturation, and white and black.
  const SPACE_COLORS = [...Array.from({ length: 24 }, (_, i) => hslToHex({ h: i * 15, s: 1, l: 0.5 })), ...Array.from({ length: 24 }, (_, i) => hslToHex({ h: i * 15, s: 0.5, l: 0.85 })), '#ffffff', '#000000']
  const spaceFailures = (scheme: Scheme, share?: number): string[] => {
    const lines: string[] = []
    for (const color of SPACE_COLORS) {
      const fillOf = (page: string): string => {
        const base = popoverSurface(page, scheme)
        return share === undefined ? spacePopoverSurface(base, color, scheme).fill : mix(base.fill, color, share)
      }
      for (const line of cardFailures(CARD_PARTS, fillOf, scheme, [250])) lines.push(`space ${color}: ${line}`)
    }
    return lines
  }

  it.each(['dark', 'light'] as const)('read the same on the card tinted by the colour of the space, for every colour (%s)', (scheme) => {
    expect(spaceFailures(scheme).slice(0, 8)).toEqual([])
  })

  it.each(['dark', 'light'] as const)('measure the tint: a card that takes half of the colour of the space fails (%s)', (scheme) => {
    expect(spaceFailures(scheme, 0.6).length).toBeGreaterThan(0)
  })

  it.each(['dark', 'light'] as const)('read the glyph of a setting that is on at 3:1 on the solid colour of the space, for every colour (%s)', (scheme) => {
    for (const color of SPACE_COLORS) {
      const tokens = spaceTokens(color, scheme)
      expect(contrastRatio(parseColor(tokens['sur-espace-plein'])!, parseColor(tokens['espace-plein'])!), color).toBeGreaterThanOrEqual(AA_CONTROL)
    }
    expect(declared(sitePanelCss, scc('.scc-badge.on'), 'background')).toBe('var(--espace-plein, var(--accent))')
    expect(declared(sitePanelCss, scc('.scc-badge.on'), 'color')).toBe('var(--sur-espace-plein, var(--on-accent))')
  })

  // The choice of a permission is the drop-down of ui/Select.tsx: the sheet draws no ink or ground of its own for it, and the ink of the shared one
  // is measured on its own ground, in both appearances, at every hue and contrast.
  const dropDownFailures = (css: string): string[] => {
    const lines: string[] = []
    for (const scheme of ['light', 'dark'] as const) {
      for (const contrast of CONTRASTS) {
        for (const hue of HUES) {
          const values = tokensAt(`${tokensCss}\n${uiTokensCss}`, scheme, hue, contrast)
          const ratio = contrastRatio(colorOf(values, declared(css, '.lu-select-btn', 'color'), scheme), colorOf(values, declared(css, '.lu-select-btn', 'background'), scheme))
          if (ratio < AA_TEXT) lines.push(`drop-down, ${scheme} hue ${hue}${label(contrast)}: ${ratio.toFixed(2)}:1`)
        }
      }
    }
    return lines
  }

  it('draws the choice of a permission with the shared drop-down, whose text reads at 4.5:1 on its own ground', () => {
    expect(sitePanelCss).not.toMatch(/\.scc-perm-choice\s*\{[^}]*\b(color|background)\s*:/)
    expect(dropDownFailures(uiCss).slice(0, 8)).toEqual([])
  })

  it('measures what it says: the text of the drop-down in the ink of a border is seen', () => {
    const faint = uiCss.replace(/(\.lu-select-btn \{[^}]*\bcolor:\s*)var\(--texte\)/, '$1var(--ligne)')
    expect(faint).not.toBe(uiCss)
    expect(dropDownFailures(faint).length).toBeGreaterThan(0)
  })

  it.each(['light', 'dark'] as const)('read the main text at 4.5:1 on the buttons of the top row (%s)', (scheme) => {
    const text = colorOf(tokenValues(tokensCss, { scheme, hue: 250 }), declared(sitePanelCss, scc('.scc-tile'), 'color'), scheme)
    for (const page of PAGES) expect(contrastRatio(text, popoverSurface(page, scheme).tile), page).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('measure what they say: the lighter card, the help grey for a status and the fainter buttons each fail', () => {
    // The card as it was: black at 64 % over the page, #5c5c5c over a white one (secondary text at 3.5:1).
    const lighter = cardFailures(CARD_PARTS, () => '#5c5c5c').join('\n')
    expect(lighter).toContain('state of a setting on card over a #ffffff page')
    expect(lighter).toContain('link that forgets a permission on card')
    // The status of a download in the grey of the help text, as it was.
    const status = popoversCss.replace(/(\.dlpop \.dlpop-status \{[^}]*color:\s*)var\(--text-2\)/, '$1var(--text-3)')
    expect(status).not.toBe(popoversCss)
    const paler = cardFailures(CARD_PARTS.map((part) => (part.css === popoversCss ? { ...part, css: status } : part)), fill)
    expect(paler.length).toBeGreaterThan(0)
    for (const line of paler) expect(line).toMatch(/^status of a download/)
    // The buttons of a Tweak in the ink of a border.
    const faint = sitePanelCss.replace(/(\.scc-boost-action \{[^}]*color:\s*)var\(--text-2\)/, '$1var(--line-strong)')
    expect(faint).not.toBe(sitePanelCss)
    const fainter = cardFailures(CARD_PARTS.map((part) => (part.css === sitePanelCss ? { ...part, css: faint } : part)), fill)
    expect(fainter.length).toBeGreaterThan(0)
    for (const line of fainter) expect(line).toMatch(/^buttons of a Tweak at rest/)
  })
})

// ---------- the main button of the first-launch guide ----------

// The guide's main button is the shared one of ui/ (§ 4.1, `.lu-btn.primary`: the ink of the accent on the accent): its contrast is measured with every
// role in shared/ui-tokens.test.ts. What this sheet must not do any more is draw a button of its own, whose ink and fade nobody would measure.
describe('the main button of the first-launch guide', () => {
  const chips = ['persimmon', 'bluegreen', 'deepviolet', 'sunburst'].map((name) => declared(firstLaunchCss, `.color-chip[data-color="${name}"]`, 'background'))

  it('offers four colours and knows the ten named ones', () => {
    expect(chips).toHaveLength(4)
    expect(NAMED_COLORS).toHaveLength(10)
  })

  it('is the shared button: the sheet writes no button rule of its own, and the shared one is the ink of the accent on the accent', () => {
    expect(firstLaunchCss).not.toMatch(/\.btn\b|\.first-launch-nav/)
    expect(uiCss).toMatch(/\.lu-btn\.primary \{[^}]*background: var\(--accent\)[^}]*color: var\(--sur-accent\)/)
  })

  it('measures what it says: a button of its own written in the sheet is seen', () => {
    expect(`${firstLaunchCss}\n.first-launch-nav .btn.primary { color: white; }`).toMatch(/\.btn\b|\.first-launch-nav/)
    expect(uiCss.replace('color: var(--sur-accent)', 'color: white')).not.toMatch(/\.lu-btn\.primary \{[^}]*color: var\(--sur-accent\)/)
  })
})

// ---------- what is written on the background of a space ----------

/** The declarations of a stylesheet that are `!important`, alone, in their rules: they answer over what the window sets on the shell itself. */
const importantOnly = once((css: string): string =>
  css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{([^{}]*)\}/g, (_whole, body: string) => `{${body.split(';').filter((one) => one.includes('!important')).map((one) => one.replace('!important', '')).join(';')}}`))
const unflagged = once((css: string): string => css.replace(/\s*!important/g, ''))
/** A stylesheet without its `@media` blocks: what it declares when no preference of the system is on. */
const outsideMedia = once((css: string): string => {
  let out = ''
  let from = 0
  for (;;) {
    const start = css.indexOf('@media', from)
    if (start < 0) return out + css.slice(from)
    let depth = 0
    let end = css.indexOf('{', start)
    do depth += css[end] === '{' ? 1 : css[end] === '}' ? -1 : 0
    while (++end < css.length && depth > 0)
    out += css.slice(from, start)
    from = end
  }
})

/**
 * The custom properties of a window that draws a space, as the cascade leaves them on its shell: the tokens and the fixed palette, what the
 * sheets declare for `.shell` and `.la`, then what the window sets itself from the theme (shared/theme.ts), then what a sheet declares `!important`.
 */
function shellValues(theme: SpaceTheme, scheme: Scheme, contrast: Preference, sheets: readonly string[], inline: Record<string, string> = themeVars(theme, scheme)): Map<string, string> {
  const inlined = `.shell { ${Object.entries(inline).filter(([name]) => name !== '--bg-gradient' && name !== '--grain-image').map(([name, value]) => `${name}: ${value}`).join('; ')} }`
  // Each sheet is whole, and read once: only the few lines the window sets change from one theme to the next.
  return tokenValues([tokensCss, paletteCss, ...sheets.map(unflagged), inlined, ...sheets.map(importantOnly)], { scheme, hue: themeHue(theme), contrast })
}

/** The same for an element of the sidebar: what the shell has, then what `.sidebar` declares over it (a child's own declaration wins over an inherited one). */
function sidebarValues(theme: SpaceTheme, scheme: Scheme, contrast: Preference, sidebar: string, inline: Record<string, string>): Map<string, string> {
  const inlined = `.shell { ${Object.entries(inline).filter(([name]) => name !== '--bg-gradient' && name !== '--grain-image').map(([name, value]) => `${name}: ${value}`).join('; ')} }`
  const scopes = ['.sidebar', ...(contrast === 'forced' ? [":root[data-contrast='more'] .sidebar"] : [])]
  return tokenValues([tokensCss, paletteCss, uiTokensCss, inlined, unflagged(sidebar)], { scheme, hue: themeHue(theme), contrast, scopes })
}

/** What the window sets on its shell for a theme (App.tsx). */
const windowVars = (theme: SpaceTheme, scheme: Scheme): Record<string, string> => ({ ...themeVars(theme, scheme), ...readyThemeRoleVars(theme, scheme), ...spaceColorVars(theme, scheme), ...spaceInkVars(theme, scheme) })

interface SpacePart {
  name: string
  /** Written in the sidebar: read with what `.sidebar` declares. */
  side?: true
  /** The CSS expression of the ink, read from the sheet. */
  ink: (scheme: Scheme) => string
  min: number
  /** What lies between the ink and the background of the space: nothing, or a wash read from the sheet. */
  wash?: (scheme: Scheme) => string
}

const color = (css: string, selector: string): string => declared(css, selector, 'color')
interface SpaceSheets {
  sidebar: string
  styles: string
  splitBar: string
  little: string
}

const spaceParts = (s: SpaceSheets): readonly SpacePart[] => [
  // A sleeping tab has the title of any tab (spec § 5.2: its moon says it sleeps): the colour of the row, no rule of its own.
  { side: true, name: 'title of a tab, asleep or not', ink: () => color(s.sidebar, '.sidebar .tab'), min: AA_TEXT },
  { side: true, name: 'title of a tab under the pointer', ink: () => color(s.sidebar, '.sidebar .tab'), min: AA_TEXT, wash: () => declared(s.sidebar, '.sidebar .tab:hover', 'background') },
  { side: true, name: '« Aujourd’hui »', ink: () => color(s.sidebar, '.sidebar .today-head'), min: AA_TEXT },
  { side: true, name: 'title of a group of Today (« Onglets privés »)', ink: () => color(s.sidebar, '.sidebar .today-group'), min: AA_TEXT },
  { side: true, name: '« Nouvel onglet »', ink: () => color(s.sidebar, '.sidebar .new-tab'), min: AA_TEXT },
  { side: true, name: 'name of a favourite on its tile', ink: () => color(s.sidebar, '.sidebar .favorites.named .favorite-name'), min: AA_TEXT, wash: () => declared(s.sidebar, '.sidebar .favorite', 'background') },
  { side: true, name: 'number of links of a closed folder', ink: () => color(s.sidebar, '.sidebar .folder-count'), min: AA_TEXT },
  { side: true, name: 'number of links of a folder under the pointer', ink: () => color(s.sidebar, '.sidebar .folder-count'), min: AA_TEXT, wash: () => declared(s.sidebar, '.sidebar .folder-title:hover', 'background') },
  { side: true, name: 'note of a private window', ink: () => color(s.sidebar, '.sidebar .private-note'), min: AA_TEXT, wash: () => declared(s.sidebar, '.sidebar .private-note', 'background') },
  { name: 'text of the empty page', ink: () => color(s.styles, '.empty'), min: AA_TEXT },
  { name: 'layout bar of a split view', ink: () => color(s.splitBar, '.split-bar'), min: AA_TEXT, wash: (scheme) => (scheme === 'light' ? declared(s.splitBar, '.shell.light .split-bar', 'background') : declared(s.splitBar, '.split-bar', 'background')) },
  { name: 'button of the layout bar', ink: () => color(s.splitBar, '.sb-btn'), min: AA_TEXT, wash: (scheme) => (scheme === 'light' ? declared(s.splitBar, '.shell.light .split-bar', 'background') : declared(s.splitBar, '.split-bar', 'background')) },
  // The mini window is measured as it is with no preference of the system on (its variant for « Increase contrast » only makes the inks stronger).
  { name: 'address of the mini window', ink: () => declared(outsideMedia(s.little), '.la.themed', '--la-host'), min: AA_TEXT, wash: (scheme) => declared(s.little, scheme === 'light' ? '.la.light' : '.la', '--la-field') },
  { name: 'glyphs of the mini window', ink: () => declared(outsideMedia(s.little), '.la.themed', '--la-glyph'), min: AA_CONTROL, wash: (scheme) => declared(s.little, scheme === 'light' ? '.la.light' : '.la', '--la-field') },
  { name: 'title of the mini window', ink: () => declared(outsideMedia(s.little), '.la.themed', '--la-fg'), min: AA_TEXT, wash: (scheme) => declared(s.little, scheme === 'light' ? '.la.light' : '.la', '--la-field') }
]

/** The colours a person gives a space: the ten named ones as the sheet « Nouvel espace » makes them, each alone, the ends of the pad, and the default. */
const SPACE_THEMES: ReadonlyArray<{ id: string; theme: SpaceTheme }> = [
  { id: 'default', theme: defaultTheme() },
  ...NAMED_COLORS.map((named) => ({ id: named.id, theme: presetTheme(named.hex) })),
  ...[...NAMED_COLORS.map((named) => named.hex), '#000000', '#ffffff', ...[0, 60, 120, 180, 240, 300].flatMap((hue) => [colorAtPadPoint(hue / 360, 0, 1), colorAtPadPoint(hue / 360, 1, 1)])].map((hex) => ({ id: `${hex} alone`, theme: cleanTheme({ ...defaultTheme(), baseColors: [hex], harmony: 'custom' }) }))
]

/** The parts under their minimum, for the sheets given and what the window sets on the shell. */
function spaceFailures(sheets: SpaceSheets, inlineOf: (theme: SpaceTheme, scheme: Scheme) => Record<string, string> = windowVars): string[] {
  const lines: string[] = []
  const parts = spaceParts(sheets)
  for (const { id, theme } of SPACE_THEMES) {
    for (const scheme of ['light', 'dark'] as const) {
      for (const contrast of CONTRASTS) {
        const inline = inlineOf(theme, scheme)
        const shell = shellValues(theme, scheme, contrast, [sheets.sidebar, sheets.little], inline)
        const side = sidebarValues(theme, scheme, contrast, sheets.sidebar, inline)
        const ground = spaceGround(theme, scheme)
        const bare = parseColor(ground)!
        for (const part of parts) {
          const values = part.side ? side : shell
          const under = part.wash ? compositeOver(colorOf(values, part.wash(scheme), scheme), bare) : bare
          const ratio = contrastRatio(colorOf(values, part.ink(scheme), scheme), under)
          if (ratio < part.min) lines.push(`${part.name} on ${ground} (${id}, ${scheme}${label(contrast)}): ${ratio.toFixed(2)}:1, needs ${part.min}`)
        }
      }
    }
  }
  return lines
}

describe('what is written on the background of a space, whatever colour the space was given', () => {
  const sheets: SpaceSheets = { sidebar: sidebarCss, styles: stylesCss, splitBar: splitBarCss, little: littleCss }

  it('reads at 4.5:1 (3:1 for a glyph): the secondary text of the sidebar, bare and on a tile, the empty page, the layout bar of a split view and the header of the mini window', () => {
    expect(SPACE_THEMES.length).toBeGreaterThan(30)
    expect(spaceFailures(sheets).slice(0, 8)).toEqual([])
  })

  it('measures what it says: with the inks of the old window, the empty page fails in the light appearance and a tile on white chosen in dark', () => {
    // What the window gave before it measured its theme: no ink of its own for the space, and the --muted of the old themeVars.
    const before = (theme: SpaceTheme, scheme: Scheme): Record<string, string> => {
      const { '--text-on-space': _text, '--text-on-space-2': _secondary, '--text-on-tile-2': _tile, '--glyph-on-space': _glyph, ...rest } = themeVars(theme, scheme)
      return { ...rest, '--muted': scheme === 'dark' ? 'rgb(241 241 245 / 0.6)' : 'rgb(28 28 34 / 0.62)' }
    }
    const lines = spaceFailures(sheets, before).join('\n')
    // On the flat colour of the space (§ 18.3) the old --muted of the light appearance is under 4.5:1 on most tints, and a tile laid on white chosen in dark asks more than the tokens.
    expect(lines).toMatch(/text of the empty page on #[0-9a-f]{6} \(night, light\)/)
    expect(lines).toMatch(/text of the empty page on #[0-9a-f]{6} \(default, light\)/)
  })

  it('measures what it says: without the repaired inks, the second text of the tokens fails under the pointer on black chosen for a space', () => {
    const bareTokens = (theme: SpaceTheme, scheme: Scheme): Record<string, string> => {
      const { '--space-texte': _text, '--space-texte-2': _secondary, ...rest } = windowVars(theme, scheme)
      return rest
    }
    expect(spaceFailures(sheets, bareTokens).join('\n')).toMatch(/number of links of a folder under the pointer on #[0-9a-f]{6} \(#000000 alone, light\)/)
  })

  it('measures what it says: a sheet that goes back to the grey of a help text, to the bare ink on a tile or to the fixed greys of the mini window fails', () => {
    const swap = (css: string, from: string, to: string): string => {
      const changed = css.replace(from, to)
      expect(changed, from).not.toBe(css)
      return changed
    }
    const group = spaceFailures({ ...sheets, sidebar: swap(sidebarCss, 'letter-spacing: 0.02em; color: var(--sb-dim); }', 'letter-spacing: 0.02em; color: var(--texte-3); }') })
    expect(group.length).toBeGreaterThan(0)
    for (const line of group) expect(line).toMatch(/^title of a group of Today/)

    const favourite = spaceFailures({ ...sheets, sidebar: swap(sidebarCss, '--sb-tile: var(--surface-2);', '--sb-tile: var(--sb-text);') })
    expect(favourite.length).toBeGreaterThan(0)
    for (const line of favourite) expect(line).toMatch(/^(name of a favourite on its tile|note of a private window)/)

    const bar = spaceFailures({ ...sheets, splitBar: swap(splitBarCss, 'border: 1px solid var(--fixed-ffffff-14); color: var(--text-on-tile-2);', 'border: 1px solid var(--fixed-ffffff-14); color: var(--muted);') })
    expect(bar.length).toBeGreaterThan(0)
    for (const line of bar) expect(line).toMatch(/^layout bar of a split view/)

    const mini = spaceFailures({ ...sheets, little: swap(littleCss, '--la-host: var(--text-on-tile-2); }', '--la-host: var(--fixed-9a98a4); }') })
    expect(mini.length).toBeGreaterThan(0)
    for (const line of mini) expect(line).toMatch(/^address of the mini window/)
  })

  it('follows the text a person chose for a picture or a video behind the tabs: the inks of the sidebar are that text', () => {
    // The sidebar sets its inks on itself for such a background (Sidebar.tsx), and the sheet does for a tone it works out.
    const source = readFileSync(new URL('./Sidebar.tsx', import.meta.url), 'utf8')
    for (const [name, index] of [['--sb-text', 0], ['--sb-dim', 1], ['--sb-glyph', 1]] as const) expect(source, name).toContain(`'${name}': ink[${index}]`)
    for (const tone of ['light', 'dark']) {
      const other = tone === 'light' ? 'dark' : 'light'
      expect(sidebarCss, tone).toContain(`.sidebar:has(.sidebar-background.text-${tone}, .space-background.text-${tone}) { --sb-text: var(--tone-on-${other}); --sb-dim: var(--tone-on-${other}-2); --sb-glyph: var(--tone-on-${other}-2); }`)
    }
    // Over it the tiles let the picture through.
    expect(declared(sidebarCss, '.sidebar.custom-text', '--sb-tile')).toBe('color-mix(in srgb, var(--sb-text) 9%, transparent)')
  })

  it('marks the mini window that draws the gradient of a space, in the window itself', () => {
    // The class says it, on the root of the window; the style beside it carries the inks of the space (and, since the redesign, the colour scheme).
    expect(readFileSync(new URL('./littlearc.tsx', import.meta.url), 'utf8')).toMatch(/<div className=\{\['la', appearance === 'light' && 'light', full && 'themed'\]\.filter\(Boolean\)\.join\(' '\)\} style=\{\{? ?(\.\.\.)?vars\b/)
  })

  it('gives the mini window the inks of the space only when it draws the gradient of one', () => {
    expect(littleCss).toMatch(/\.la \{[^}]*--la-host: var\(--fixed-a8a6b2\)/)
    expect(declared(outsideMedia(littleCss), '.la.themed', '--la-host')).toBe('var(--text-on-tile-2)')
    // With « Increase contrast » the address and the glyphs are the text of the space itself.
    expect(declared(littleCss, '.la.themed', '--la-host')).toBe('var(--text-on-space)')
  })
})

// ---------- the address of a private window ----------

describe('the toolbar of a private window, on its own ground (#24203F)', () => {
  /** The inks of the bar under their minimum, for a toolbar sheet: on the ground and on its darker stripe. */
  function barFailures(css: string): string[] {
    const lines: string[] = []
    const scheme: Scheme = 'dark'
    for (const contrast of CONTRASTS) {
      const base = shellValues(privateTheme(), scheme, contrast, [css])
      // What `html.private .shell` declares over the bar of every window.
      const ink = (name: string): Rgba => colorOf(base, declaredOrNone(css, 'html.private .shell', name) ?? `var(${name})`, scheme)
      const bar = colorOf(base, declared(css, 'html.private .shell', '--toolbar-bg'), scheme)
      const stripe = compositeOver(parseColor(/rgb\([^)]*\)/.exec(declared(css, 'html.private .shell', '--toolbar-texture'))![0])!, bar)
      for (const [ground, under] of [['the ground', bar], ['its stripe', stripe]] as const) {
        for (const [name, min] of [['--tb-text', AA_TEXT], ['--tb-rest', AA_TEXT], ['--tb-icon', AA_CONTROL]] as const) {
          const ratio = contrastRatio(ink(name), under)
          if (ratio < min) lines.push(`${name} on ${ground}${label(contrast)}: ${ratio.toFixed(2)}:1, needs ${min}`)
        }
      }
    }
    return lines
  }

  it('is always dark: the theme of a private window does not follow the system', () => {
    expect(privateTheme().appearance).toBe('dark')
  })

  it('reads the host and the rest of the address at 4.5:1 and the glyphs at 3:1', () => {
    expect(barFailures(toolbarCss)).toEqual([])
  })

  it('measures what it says: with faint opacities the host and the rest of the address fail', () => {
    // The ground of the private window (#24203F) is dark enough for the opacities of the grey bar, so the check is made with fainter ones.
    const grey = toolbarCss.replace(
      /\n\s*--tb-text: color-mix\(in srgb, var\(--text-on-space\) 90%, transparent\);\n\s*--tb-rest: color-mix\(in srgb, var\(--text-on-space\) 82%, transparent\);/,
      '\n  --tb-text: color-mix(in srgb, var(--text-on-space) 30%, transparent);\n  --tb-rest: color-mix(in srgb, var(--text-on-space) 25%, transparent);'
    )
    expect(grey).not.toBe(toolbarCss)
    const lines = barFailures(grey)
    expect(lines.some((line) => line.startsWith('--tb-text on the ground'))).toBe(true)
    expect(lines.some((line) => line.startsWith('--tb-rest on the ground'))).toBe(true)
    expect(lines.some((line) => line.startsWith('--tb-icon'))).toBe(false)
  })
})

// ---------- small texts on a tint of the accent, on a tile, on a sunken field ----------

// The grey of a help text (--text-3) is measured on the plain surfaces. Written on a tint of the accent (the chosen row of the command bar, a
// callout of the Settings, the chosen theme) or on a tile (a key that is off, a row under the pointer), it goes under 4.5:1 at
// most hues or in the dark appearance: those texts take the secondary text.
interface RaisedPart {
  name: string
  css: string
  selector: string
  /** What the text is written on, as a CSS expression: opaque, or a wash laid over each of the surfaces below. */
  ground: string
}

const bar = (selector: string): string => `body:is(.overlay, .little) .palette:not(.cb-little) ${selector}`
const RAISED_PARTS: readonly RaisedPart[] = [
  { name: 'place of the chosen result of the command bar', css: commandBarCss, selector: bar('.results li.selected .where'), ground: 'var(--accent-soft)' },
  { name: 'detail of the chosen result of the command bar', css: commandBarCss, selector: bar('.results li.selected .detail'), ground: 'var(--accent-soft)' },
  { name: 'hint of a callout of the Settings', css: settingsCss, selector: '.pref-callout .pref-hint', ground: 'var(--accent-soft)' },
  { name: 'small word of the chosen theme', css: themeEditorCss, selector: ".theme-pop .tp-theme[aria-pressed='true'] small", ground: 'var(--accent-soft)' },
  { name: 'small word of a theme under the pointer', css: themeEditorCss, selector: '.theme-pop .tp-theme:hover small', ground: 'var(--tile)' },
  { name: 'key of a shortcut that is off', css: settingsCss, selector: '.shortcut-key.off', ground: 'var(--tile-hover)' },
  { name: 'line of « Plus de réglages » under the pointer', css: settingsCss, selector: '.more-settings-what', ground: 'var(--tile)' },
  { name: 'small line of a shortcut under the pointer', css: shortcutHelpCss, selector: '.sk-row:hover .sk-label small', ground: 'var(--tile)' },
  { name: 'language of a block of code in a note', css: notesCss, selector: '.nm-codeblock[data-lang]::before', ground: 'var(--surface-3)' }
]

/** The tokens these texts are drawn with: tokens.css, then the tokens of the new interface (ui/ui-tokens.css, loaded by ui.css in every window that has
 * them), whose `--texte-2` and `--texte-3` the redesigned sheets write. Only their `:root` blocks count: the six names they take inside `.lu` do not move here. */
const RAISED_TOKENS = `${tokensCss}\n${uiTokensCss}`

/** The parts under 4.5:1, at every hue (every 5 degrees and the named colours), in both appearances, with « Increase contrast » on or off. */
function raisedFailures(parts: readonly RaisedPart[]): string[] {
  const lines: string[] = []
  for (const scheme of ['light', 'dark'] as const) {
    for (const contrast of CONTRASTS) {
      for (const hue of HUES) {
        const values = tokensAt(RAISED_TOKENS, scheme, hue, contrast)
        for (const part of parts) {
          const ink = colorOf(values, declared(part.css, part.selector, 'color'), scheme)
          for (const surface of ['--surface', '--surface-2']) {
            const under = compositeOver(colorOf(values, part.ground, scheme), colorOf(values, `var(${surface})`, scheme))
            const ratio = contrastRatio(ink, under)
            if (ratio < AA_TEXT) lines.push(`${part.name} over ${surface}, ${scheme} hue ${hue}${label(contrast)}: ${ratio.toFixed(2)}:1`)
          }
        }
      }
    }
  }
  return lines
}

describe('the small texts written on a tint of the accent, on a tile or in a sunken field', () => {
  it('read at 4.5:1 at every hue, in both appearances', () => {
    expect(raisedFailures(RAISED_PARTS).slice(0, 8)).toEqual([])
  })

  it('measure what they say: each of them fails in the grey of a help text', () => {
    // The help grey of the handoff (--texte-3: #A9A7B7 in dark) now reads on a tile or a sunken field at every hue: these four texts no longer need the secondary text, so the grey no longer fails them.
    const READS_IN_THE_NEW_GREY = new Set(['language of a block of code in a note', 'small word of a theme under the pointer', 'line of « Plus de réglages » under the pointer', 'small line of a shortcut under the pointer'])
    for (const part of RAISED_PARTS.filter((entry) => !READS_IN_THE_NEW_GREY.has(entry.name))) {
      // The same rule with the help grey for colour, in the names it was written with (`--text-2` becomes `--text-3`, `--texte-2` becomes `--texte-3`):
      // found by its selector, whatever else the rule declares.
      const escaped = part.selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const grey = part.css.replace(new RegExp(`((?:^|[},])\\s*${escaped}\\s*(?:,[^{]*)?\\{[^}]*?color:\\s*)var\\(--(texte?)-2\\)`, 'm'), '$1var(--$2-3)')
      expect(grey, part.name).not.toBe(part.css)
      const lines = raisedFailures([{ ...part, css: grey }])
      expect(lines.length, part.name).toBeGreaterThan(0)
    }
  })
})

// ---------- the sidebar of the Settings ----------

// The page shown in the sidebar is written in the accent as text on a tint of the accent: it reads at 4.5:1 at every hue, in both appearances, with
// « Increase contrast » on or off. The count of « Réglages modifiés » is plain text (SPEC § 8.1), in the colour of the other quiet texts.
describe('the sidebar of the Settings', () => {
  const PAIRS = [
    { name: 'page shown', selector: ".settings-cat[aria-current='page']", ground: ".settings-cat[aria-current='page']" },
    { name: '« Réglages modifiés » shown', selector: ".settings-changed-link[aria-current='page']", ground: ".settings-changed-link[aria-current='page']" },
    { name: 'tag « Modifié »', selector: '.settings-window .pref-changed .lu-tag.accent', ground: '.settings-window .pref-changed .lu-tag.accent' }
  ] as const

  it('reads at 4.5:1 at every hue, in both appearances', () => {
    const lines: string[] = []
    for (const scheme of ['light', 'dark'] as const) {
      for (const contrast of CONTRASTS) {
        for (const hue of HUES) {
          const values = tokensAt(tokensCss, scheme, hue, contrast)
          for (const pair of PAIRS) {
            const ink = colorOf(values, declared(settingsCss, pair.selector, 'color'), scheme)
            for (const surface of ['--surface', '--surface-2']) {
              const under = compositeOver(colorOf(values, declared(settingsCss, pair.ground, 'background'), scheme), colorOf(values, `var(${surface})`, scheme))
              const ratio = contrastRatio(ink, under)
              if (ratio < AA_TEXT) lines.push(`${pair.name} over ${surface}, ${scheme} hue ${hue}${label(contrast)}: ${ratio.toFixed(2)}:1`)
            }
          }
        }
      }
    }
    expect(lines.slice(0, 8)).toEqual([])
  })

  it('writes them in the dark appearance with the value the designer set', () => {
    expect(colorOf(tokensAt(tokensCss, 'dark', 250, false), 'var(--accent-text-settings)', 'dark')).toEqual(colorOf(tokensAt(tokensCss, 'dark', 250, false), '#B3A8FA', 'dark'))
  })
})

// ---------- the bar of the page annotation ----------

// The bar reads the roles of tokens.css, like the rest of the interface: it is light in light and dark in dark. Its texts (the letter of a shortcut
// under a tool, 9.5 px; the note of the state, 10 px; the names of the actions) and its marks (the dots of the grip, the Position button) are measured
// on every ground they can have (the bar, a button under the pointer, the chosen tool, the strip of the handle, the hint), in both appearances and
// with "Increase contrast" on or off. The bar sets no hue: the accent is the one of the tokens.
describe('the texts of the annotation bar', () => {
  const page = readFileSync(new URL('./page-annotate-command.html', import.meta.url), 'utf8')
  const sheet = /<style>([\s\S]*?)<\/style>/.exec(page)![1]!
  const SCHEMES: readonly Scheme[] = ['light', 'dark']
  const HOVER = '.page-annotate-bar button:hover:not(:disabled)'
  const CHOSEN = ".page-annotate-tool[aria-pressed='true']"

  /** The texts and the marks of the bar under their minimum, each on the grounds it can sit on, for a sheet of the bar and a sheet of tokens. */
  function barFailures(css: string, tokens = tokensCss): string[] {
    const lines: string[] = []
    for (const scheme of SCHEMES) {
      for (const contrast of CONTRASTS) {
        const values = tokensAt(tokens, scheme, 250, contrast)
        const of = (selector: string, property: string): Rgba => colorOf(values, declared(css, selector, property), scheme)
        const bar = of('.page-annotate-bar', 'background')
        // A ground of the bar is laid over the bar: the tile under the pointer is translucent.
        const on = (selector: string): Rgba => compositeOver(of(selector, 'background'), bar)
        const theBar: [string, Rgba] = ['the bar', bar]
        const pointed: [string, Rgba] = ['a button under the pointer', on(HOVER)]
        const chosen: Array<[string, Rgba]> = [['the chosen tool', on(CHOSEN)], ['the chosen tool under the pointer', on(`${CHOSEN}:hover:not(:disabled)`)]]
        const parts: Array<[name: string, selector: string, min: number, grounds: Array<[string, Rgba]>]> = [
          // The letter of a shortcut is inside a tool button: every ground. The note of the state and the name of a style are written on the bar itself.
          ['letter of a shortcut', '.page-annotate-letter', AA_TEXT, [theBar, pointed, ...chosen]],
          ['note of the state', '.page-annotate-bar p', AA_TEXT, [theBar]],
          ['name of a style', '.page-annotate-style-name', AA_TEXT, [theBar]],
          ['text of the bar', '.page-annotate-bar', AA_TEXT, [theBar, pointed]],
          ['action that erases', '.page-annotate-danger', AA_TEXT, [theBar, pointed]],
          ['glyph of the chosen tool', CHOSEN, AA_CONTROL, chosen],
          ['name of the chosen mode', ".page-annotate-key[aria-pressed='true']", AA_TEXT, [['the chosen mode', on(".page-annotate-key[aria-pressed='true']")]]],
          ['dots of the grip', '.page-annotate-grip', AA_CONTROL, [['their strip', on('.page-annotate-grip')]]],
          ['dots of the grip under the pointer', '.page-annotate-bar .page-annotate-grip:hover', AA_CONTROL, [['their strip', on('.page-annotate-bar .page-annotate-grip:hover')]]],
          ['dots of the grip while it is dragged', '.page-annotate-dragging .page-annotate-grip', AA_CONTROL, [['their strip', on('.page-annotate-dragging .page-annotate-grip')]]],
          ['glyph of the Position button', '.page-annotate-position', AA_CONTROL, [['its strip', on('.page-annotate-position')]]],
          ['glyph of the Position button under the pointer', '.page-annotate-bar .page-annotate-position:hover', AA_CONTROL, [['its strip', on('.page-annotate-bar .page-annotate-position:hover')]]],
          ['text of the hint', '.page-annotate-bubble', AA_TEXT, [['the hint', on('.page-annotate-bubble')]]],
          ['« OK » of the hint', '.page-annotate-hint-ok', AA_TEXT, [['its button', on('.page-annotate-hint-ok')], ['its button under the pointer', on('.page-annotate-bar .page-annotate-hint-ok:hover:not(:disabled)')]]]
        ]
        for (const [name, selector, min, grounds] of parts) {
          for (const [ground, colour] of grounds) {
            const ratio = contrastRatio(of(selector, 'color'), colour)
            if (ratio < min) lines.push(`${name} on ${ground}, ${scheme}${label(contrast)}: ${ratio.toFixed(2)}:1`)
          }
        }
      }
    }
    return lines
  }

  /** The colours written in the rules of the bar, comments left out: there must be none. */
  const written = (css: string): string[] => css.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-f]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/gi) ?? []

  it('writes no colour of its own: its page loads the tokens and the fixed palette, and every colour is one of theirs', () => {
    expect(page).toContain('<link rel="stylesheet" href="./tokens.css" />')
    expect(page).toContain('<link rel="stylesheet" href="./palette.css" />')
    expect(written(sheet)).toEqual([])
    const known = new Set([...`${tokensCss}\n${paletteCss}\n${sheet}`.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]!))
    const used = [...new Set([...sheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/var\((--[a-z0-9-]+)/g)].map((match) => match[1]!))]
    expect(used.filter((name) => !known.has(name))).toEqual([])
    // The fixed colours are the picture of a laser's look, and nothing else of the bar.
    const fixed = [...sheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*var\(--fixed-[^{}]*)\}/g)].map((rule) => rule[1]!.trim())
    expect(fixed).toEqual(['.page-annotate-dot-net', '.page-annotate-dot-discret', '.page-annotate-dot-lumiere'])
  })

  it('measures what it says: a colour written in a rule is found', () => {
    expect(written(sheet.replace('background: var(--surface);', 'background: #ffffff;'))).toEqual(['#ffffff'])
    expect(written(sheet.replace('box-shadow: var(--shadow);', 'box-shadow: 0 1px 3px rgba(20, 24, 40, 0.08);'))).toEqual(['rgba(20, 24, 40, 0.08)'])
  })

  it('is light in light and dark in dark: the ground and the text of the bar follow the appearance', () => {
    const light = tokensAt(tokensCss, 'light', 250, false)
    const dark = tokensAt(tokensCss, 'dark', 250, false)
    const ground = declared(sheet, '.page-annotate-bar', 'background')
    const text = declared(sheet, '.page-annotate-bar', 'color')
    // The page round the bar is the same ground: the window of the bar is opaque, and its corners would show another colour.
    expect(declared(sheet, 'body', 'background')).toBe(ground)
    expect(relativeLuminance(colorOf(light, ground, 'light'))).toBeGreaterThan(0.8)
    expect(relativeLuminance(colorOf(dark, ground, 'dark'))).toBeLessThan(0.05)
    expect(relativeLuminance(colorOf(light, text, 'light'))).toBeLessThan(0.05)
    expect(relativeLuminance(colorOf(dark, text, 'dark'))).toBeGreaterThan(0.8)
  })

  it('read at 4.5:1, and the marks at 3:1, on every ground of the bar, in light and in dark, with "Increase contrast" on or off', () => {
    expect(barFailures(sheet)).toEqual([])
  })

  it('measure what they say: the white panel the bar was fails in dark, and a paler role for the small texts fails on the chosen tool', () => {
    // The bar as it was: a white ground under texts that now follow the appearance.
    const white = barFailures(sheet.replace(/(\.page-annotate-bar \{[^}]*background: )var\(--surface\)/, '$1white'))
    expect(white).not.toEqual([])
    expect(white.every((line) => line.includes(', dark'))).toBe(true)
    expect(white).toContain('text of the bar on the bar, dark: 1.12:1')
    // The letter of a shortcut in the role of the help texts.
    const letter = sheet.replace(/(\.page-annotate-letter \{[^}]*color: )var\(--text-2\)/, '$1var(--text-3)')
    expect(letter).not.toBe(sheet)
    expect(barFailures(letter).filter((line) => line.startsWith('letter of a shortcut')).length).toBeGreaterThan(0)
    expect(barFailures(letter).every((line) => line.startsWith('letter of a shortcut'))).toBe(true)
  })
})

// The bar of a pane of a split view (pane-bar.css) is drawn on the roles of the new interface: --texte-2 on --fenetre and on --surface, measured in
// src/shared/ui-tokens.test.ts; pane-bar.test.ts keeps the sheet on those pairs.
