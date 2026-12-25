// The contour of a field and the track of a switch that is off are what make the control recognisable: WCAG 1.4.11 asks 3 : 1 for them, SPEC § 4.2 and § 4.4
// name `--ligne-forte` (3.53 : 1 in light, 3.59 : 1 in dark on `--surface`, measured in shared/ui-tokens.test.ts). `--line-strong` is 18 to 20 % of ink (1.5 : 1)
// and `--tile-active` 16 to 20 %: they stay for what only decorates. Read on the sheets, without a window.

import { describe, expect, it } from 'vitest'
import boosts from './boosts-editor.css?raw'
import siteData from './site-data.css?raw'
import settings from './settings.css?raw'
import styles from './styles.css?raw'
import primitives from './templates/primitives.css?raw'
import translate from './translate.css?raw'

const code = (sheet: string): string => sheet.replace(/\/\*[\s\S]*?\*\//g, '')

/** The declarations of the rule whose selector is exactly `selector` (the first such rule that has a body), or '' when there is none. */
function body(sheet: string, selector: string): string {
  for (const rule of code(sheet).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (rule[1]!.trim().replace(/\s+/g, ' ') === selector) return rule[2]!
  }
  return ''
}

/** The value of one property in a body (`border`, `background`…), '' when it is not there. */
const value = (declarations: string, property: string): string => new RegExp(`(?:^|[;\\s])${property}\\s*:\\s*([^;]+)`).exec(declarations)?.[1]?.trim() ?? ''

const CONTROL_LINE = /var\(--ligne-forte(?:,\s*var\(--text-3\))?\)/

describe('the contour of a field', () => {
  const fields: Array<[string, string, string]> = [
    ['the template field (.tk-field)', primitives, '.tk-field'],
    ['the field of the older panels (.field)', styles, '.field'],
    ['the field of the Settings (input.field)', settings, '.settings-window input.field'],
    ['the filter of the task manager', settings, '.task-filter']
  ]

  it.each(fields)('%s is drawn in --ligne-forte (3:1), and falls back on --text-3 where ui.css is not loaded', (_name, sheet, selector) => {
    const border = value(body(sheet, selector), 'border')
    expect(border, selector).toMatch(CONTROL_LINE)
    expect(border, selector).not.toContain('--line-strong')
    expect(border, selector).not.toMatch(/--s-line|--line\b/)
  })

  // § 4.2: a field is filled with --surface, where --ligne-forte reads 3.53 : 1 in light. The field of the Settings was on --surface-2 (#EFEEF4), where the
  // same contour is 3.06 : 1, too close to the 3 : 1 of WCAG 1.4.11 to spare.
  it('fills the field of the Settings with --surface, where its contour reads 3:1, not with --surface-2', () => {
    expect(value(body(settings, '.settings-window input.field'), 'background')).toBe('var(--surface)')
  })

  it('has no field of these sheets left with the decorative line (a new one of the family would be caught here)', () => {
    for (const [name, sheet] of [['primitives.css', primitives], ['styles.css', styles]] as const) {
      const fieldRules = [...code(sheet).matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((rule) => /(^|,)\s*\.(tk-)?field\s*$/.test(rule[1]!.trim()))
      expect(fieldRules.length, name).toBeGreaterThan(0)
      for (const rule of fieldRules) expect(rule[2], `${name} ${rule[1]!.trim()}`).not.toMatch(/border[^;]*--line(-strong)?\b/)
    }
  })
})

describe('the track of a switch that is off', () => {
  const tracks: Array<[string, string, string]> = [
    ['Settings', settings, ".settings-window input[type='checkbox'][role='switch']"],
    ['the translation popover', translate, ".translate-pop input[type='checkbox'][role='switch']"],
    ['the site data sheet', siteData, '.sd-sheet input.sd-toggle'],
    ['the Tweak editor', boosts, '.bx-switch input']
  ]

  it.each(tracks)('%s: the track is --ligne-forte, not the 16 % wash of --tile-active', (_name, sheet, selector) => {
    const background = value(body(sheet, selector), 'background')
    expect(background, selector).toMatch(CONTROL_LINE)
    expect(background, selector).not.toContain('--tile-active')
  })

  it('keeps a thumb that reads on that track: the surface (or white), not the text-3 grey of the old toggle', () => {
    expect(value(body(siteData, '.sd-sheet input.sd-toggle::before'), 'background')).toBe('var(--surface)')
    expect(value(body(translate, ".translate-pop input[type='checkbox'][role='switch']::after"), 'background')).toBe('var(--surface)')
    expect(value(body(boosts, '.bx-switch input::after'), 'background')).toBe('var(--surface)')
  })
})
