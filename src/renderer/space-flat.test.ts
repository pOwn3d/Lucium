// The colour of a space is one flat colour, `--espace` (SPEC § 18.3): the window and the drawing of a theme paint it, never the gradient of the
// colours of the theme. The inks of the sidebar are measured on that colour (theme.ts `spaceInks`), so a window that painted anything else would
// show text whose contrast nobody measured.

import { describe, expect, it } from 'vitest'
import { littleWindowVars } from '@shared/little'
import { cleanTheme, defaultTheme, spaceGround, themeFromHue } from '@shared/theme'
import { spaceColorVars } from '@shared/theme-roles'
import littleCss from './little.css?raw'
import sidebarCss from './sidebar.css?raw'
import stylesCss from './styles.css?raw'
import { thumbStyle } from './SidebarThumb'

/** The declarations of the first rule of a sheet whose selector is exactly this one. */
const rule = (css: string, selector: string): string => {
  const start = css.search(new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{`))
  expect(start, selector).toBeGreaterThanOrEqual(0)
  const open = css.indexOf('{', start)
  return css.slice(open + 1, css.indexOf('}', open))
}
const background = (declarations: string): string | undefined => /(?:^|[;\s])background:\s*([^;]+);/.exec(declarations)?.[1]?.trim()

describe('the colour of a space, painted flat (§ 18.3)', () => {
  it('is what the window paints, opaque and translucent, and the window ground until the space gives it', () => {
    expect(background(rule(stylesCss, '.shell'))).toBe('var(--espace, var(--fenetre))')
    expect(background(rule(stylesCss, '.shell.translucent::before'))).toBe('var(--espace, var(--fenetre))')
    expect(stylesCss).not.toContain('--bg-gradient')
  })

  it('is the same colour the window is given as --espace, the first of a theme saved with a gradient', () => {
    const gradient = { ...themeFromHue(200), angle: 40 }
    expect(gradient.baseColors.length).toBeGreaterThan(1)
    for (const appearance of ['light', 'dark'] as const) {
      expect(spaceColorVars(gradient, appearance)['--espace']!.toLowerCase(), appearance).toBe(spaceGround(gradient, appearance))
    }
  })

  it('is what the floating sidebar and the mini window paint, with their own ground until the space gives it', () => {
    expect(background(rule(sidebarCss, '.floating-shell .sidebar'))).toBe('var(--espace, var(--surface-2))')
    expect(background(rule(littleCss, '.la'))).toBe('var(--espace, linear-gradient(155deg, var(--fixed-282150), var(--fixed-28112d)))')
    expect(sidebarCss).not.toContain('--bg-gradient')
    expect(littleCss).not.toContain('--bg-gradient')
  })

  it('is given to the mini window as it is to the main window, the first colour of a theme saved with a gradient', () => {
    const gradient = { ...themeFromHue(200), angle: 40 }
    for (const appearance of ['light', 'dark'] as const) {
      expect(littleWindowVars(gradient, appearance)['--espace']?.toLowerCase(), appearance).toBe(spaceGround(gradient, appearance))
    }
  })

  it('is what the drawing of a theme shows', () => {
    const theme = cleanTheme({ ...defaultTheme(), baseColors: ['#4b6bd6', '#f39c4a'], harmony: 'custom' })
    expect((thumbStyle(theme, true) as Record<string, string>)['--th-bg']).toBe(spaceGround(theme, 'dark'))
    expect((thumbStyle(theme, false) as Record<string, string>)['--th-bg']).toMatch(/^#[0-9a-f]{6}$/)
  })
})
