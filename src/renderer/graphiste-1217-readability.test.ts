// What the graphiste found in the 1.1.22 export (17 December 2026, card 1853, sections 1.1 to 1.8): eight places where the interface was hard to read.
// The rules are read from the style sheets as written, the contrasts are measured with the design tokens (both schemes), and the geometry of the annotation bar
// is worked out by the shared functions. What needs a real window (the picture under the sidebar foot, the bubble above the buttons) stays in the engine checks.

import { describe, expect, it } from 'vitest'
import { AA_TEXT, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues, type Scheme } from '@shared/design-tokens'
import { linkBubbleText } from '@shared/link-bubble'
import { barBounds, BAR_INSET } from '@shared/annotate-bar'
import { pageAreaOnScreen } from '@shared/page-annotate'
import annotationSource from '../main/shell/browser-annotation.ts?raw'
import boostsCss from './boosts-editor.css?raw'
import iconPickerCss from './icon-picker.css?raw'
import popoversCss from './popovers.css?raw'
import rolesCss from './roles.css?raw'
import settingsCss from './settings.css?raw'
import sidebarCss from './sidebar.css?raw'
import themeEditorCss from './theme-editor.css?raw'
import themeEditorSource from './ThemeEditor.tsx?raw'
import tokensCss from './tokens.css?raw'
import uiCss from './ui/ui.css?raw'
import uiTokensCss from './ui/ui-tokens.css?raw'

const SCHEMES: readonly Scheme[] = ['light', 'dark']
const sheets = [tokensCss, uiTokensCss, rolesCss]

/** The declarations of the rule written exactly with this selector (comments and imports left out). */
const rule = (css: string, selector: string): string =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;{}]*;/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, selectors]) => selectors!.trim() === selector)?.[2]?.trim() ?? ''

/** The ratio of a token on a token, in a scheme. */
function ratio(scheme: Scheme, fg: string, bg: string): number {
  const values = tokenValues(sheets, { scheme, hue: 250 })
  return contrastRatio(colorOf(values, `var(--${fg})`, scheme), colorOf(values, `var(--${bg})`, scheme), colorOf(values, 'var(--surface)', scheme))
}

describe('1.1 the foot of the sidebar over a picture or a video', () => {
  it('has the picture and its veil under the foot too, so the inks chosen for the picture stand on it', () => {
    const body = rule(sidebarCss, '.sidebar .sidebar-background')
    expect(body).toContain('inset: 0;')
    expect(body).not.toMatch(/inset: 0 0 \d+px/)
  })
})

describe('1.2 the foot of the Settings', () => {
  it('writes « Aucun réglage modifié » at full strength, not under the fade of a disabled button', () => {
    const body = rule(settingsCss, '.settings-changed-link:disabled')
    expect(body).toContain('opacity: 1')
    expect(body).toContain('color: var(--text-2)')
  })

  it.each(SCHEMES)('reads at 4.5:1 or more in %s, on the rail and on the window', (scheme) => {
    for (const ground of ['surface-2', 'fenetre', 'surface']) expect(ratio(scheme, 'text-2', ground), ground).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('has the line « Rien n’a été modifié dans cette catégorie » in the secondary text', () => {
    expect(rule(settingsCss, '.reset-bar')).toContain('color: var(--text-2)')
  })
})

describe('1.3 the bubbles of the buttons of the foot', () => {
  it('stand above the row of the name of the space (6 px above it), and never on it', () => {
    const row = Number(/height: (\d+)px/.exec(rule(sidebarCss, '.sidebar .footer-space'))![1])
    const gap = Number(/gap: (\d+)px/.exec(rule(sidebarCss, '.sidebar .footer'))![1])
    expect(rule(sidebarCss, '.sidebar .footer')).toContain('--tip-lift: ' + (row + gap + 6) + 'px')
    expect(rule(sidebarCss, '.sidebar .footer:not(:has(.footer-space))')).toContain('--tip-lift: 6px')
    expect(rule(sidebarCss, '.sidebar .footer [data-tip]::after')).toContain('bottom: calc(100% + var(--tip-lift))')
  })

  it('are no wider than the sidebar less 8 px on each side', () => {
    expect(rule(sidebarCss, '.sidebar .footer [data-tip]::after')).toContain('max-width: calc(var(--sidebar-width, 280px) - 16px)')
  })
})

describe('1.4 the address bubble of a link', () => {
  it.each(['lucium-error:retry?n=3', 'lucium:settings', 'LUCIUM-ERROR:retry', 'lucium-ui://x', ' lucium-error:retry'])('is not drawn for the internal address %s', (url) => {
    expect(linkBubbleText(url)).toBeNull()
  })

  it('is still drawn for a web address, even one that mentions the word', () => {
    expect(linkBubbleText('https://exemple.fr/lucium-error:retry')).toBe('https://exemple.fr/lucium-error:retry')
    expect(linkBubbleText('https://lucium.example/')).toBe('https://lucium.example/')
  })
})

describe('1.5 the segmented controls', () => {
  const families: Array<[string, string, string, string]> = [
    ['lu-segmented', uiCss, '.lu-segmented', ".lu-segmented button[aria-checked='true']"],
    ['segmented', themeEditorCss, '.segmented', '.segmented button.current'],
    ['bx-seg', boostsCss, '.bx-tabs, .bx-seg', '.bx-tabs button.on, .bx-seg button.on'],
    ['ip-seg', iconPickerCss, '.ip-seg', ".ip-seg button[aria-pressed='true']"],
    ['panel-seg', settingsCss, '.panel-seg', ".panel-seg-item[aria-pressed='true']"]
  ]

  it.each(families)('%s: the chosen segment is the lifted one (--surface-2, edge, main text, semi-bold) and the others have no fill', (_name, css, track, chosen) => {
    expect(rule(css, track)).toContain('background: transparent')
    const body = rule(css, chosen)
    expect(body).toContain('background: var(--surface-2)')
    expect(body).toMatch(/inset 0 0 0 1px var\(--lig?ne?\)/)
    expect(body).toMatch(/color: var\(--(text|texte)\)/)
    expect(body).toMatch(/font-weight: var\(--(w-semibold|g-fort)\)/)
  })

  it.each(SCHEMES)('reads the right way round in %s: the chosen segment is lighter than the window it stands in, and its text reads at 4.5:1', (scheme) => {
    const values = tokenValues(sheets, { scheme, hue: 250 })
    const luminance = (token: string): number => contrastRatio(colorOf(values, `var(--${token})`, scheme), '#000000')
    if (scheme === 'dark') for (const ground of ['surface', 'fenetre']) expect(luminance('surface-2'), ground).toBeGreaterThan(luminance(ground))
    expect(ratio(scheme, 'text', 'surface-2')).toBeGreaterThanOrEqual(AA_TEXT)
    expect(ratio(scheme, 'text-2', 'surface')).toBeGreaterThanOrEqual(AA_TEXT)
  })
})

describe('1.6 the header of the Downloads panel', () => {
  // Mock-up O02 (22/12) replaces « one line at any width »: the card is 400 px, and a narrow one puts the links under the title rather than cut them.
  it('is 400 px wide, and wraps the links rather than cut the title or a link', () => {
    expect(rule(popoversCss, '.backdrop.popover.popover-left .dlpop')).toMatch(/width: 400px/)
    expect(rule(popoversCss, '.dlpop .dlpop-head')).toContain('flex-wrap: wrap')
    expect(rule(popoversCss, '.dlpop .dlpop-links')).toContain('flex-wrap: wrap')
    expect(rule(popoversCss, '.dlpop .dlpop-head .link-button')).toContain('white-space: nowrap')
    expect(rule(popoversCss, '.dlpop .dlpop-head h2')).toMatch(/flex: 0 0 auto/)
  })

})

describe('1.7 the « Thème de l’espace » panel', () => {
  it('cuts a theme name between words, on two lines at most, with « … » after, and gives the whole name as a tooltip', () => {
    const body = rule(themeEditorCss, '.theme-pop .tp-pills .tp-theme span')
    expect(body).not.toContain('anywhere')
    expect(body).toContain('-webkit-line-clamp: 2')
    expect(body).toContain('font-size: var(--t-xs)')
    // The tooltip sits on the name, only for a name long enough to be cut: tooltip-repeats.test.ts refuses one that repeats a label written whole.
    expect(themeEditorSource).toContain('title={choice.name.length > THEME_NAME_TIP_MIN ? choice.name : undefined}')
    expect(rule(tokensCss, ':root')).toContain('--t-xs: 11px')
  })

  it('leaves room for the longest word: columns of 60 px at least, not seven squeezed ones', () => {
    expect(rule(themeEditorCss, '.theme-pop .tp-pills')).toContain('repeat(auto-fill, minmax(60px, 1fr))')
  })

  it.each(SCHEMES)('writes « Teinte » and « Texture » in the secondary text, 4.5:1 in %s', (scheme) => {
    expect(rule(themeEditorCss, '.theme-pop .tp-sliders :is(label, .tp-field)')).toContain('color: var(--text-2)')
    expect(ratio(scheme, 'text-2', 'surface')).toBeGreaterThanOrEqual(AA_TEXT)
  })
})

describe('1.8 the annotation bar', () => {
  // A window at (100, 50), 1400 x 900, whose page area starts 280 px in (a docked sidebar at the left) and ends 20 px before the right edge.
  const content = { x: 100, y: 80, width: 1400, height: 870 }
  const stage = { x: 280, y: 0, width: 1100, height: 870 }
  const window = { x: 100, y: 50, width: 1400, height: 900 }
  const area = { x: 0, y: 0, width: 1920, height: 1080 }
  const size = { buttons: 8, minutes: false } as unknown as Parameters<typeof barBounds>[1]

  it('takes the page area on the screen as its reference', () => {
    expect(pageAreaOnScreen(content, stage)).toEqual({ x: 380, y: 80, width: 1100, height: 870 })
  })

  it('stands 12 px from the left edge of the page, not of the window, so it never covers a sidebar at the left', () => {
    const bar = barBounds({ kind: 'edge', edge: 'left' }, size, pageAreaOnScreen(content, stage), area)
    expect(bar.x).toBe(380 + BAR_INSET)
    expect(bar.x).toBeGreaterThan(window.x + stage.x)
  })

  it('stands 12 px from the right edge of the page when the setting says so (a sidebar at the right is not covered)', () => {
    const reference = pageAreaOnScreen(content, { x: 0, y: 0, width: 1100, height: 870 })
    const bar = barBounds({ kind: 'edge', edge: 'right' }, size, reference, area)
    expect(bar.x + bar.width).toBe(reference.x + reference.width - BAR_INSET)
  })

  it('is given that reference by the window when the page is not in a split view', () => {
    expect(annotationSource).toContain('let reference = pageAreaOnScreen(content, stage)')
  })
})
