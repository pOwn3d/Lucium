// Where two surfaces sit: the invite (the phrase of an encrypted export) is centred on the page area as the sheets are, and the body of the import
// sheet keeps the side margin of its head and foot.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sheet = (file: string): string => readFileSync(new URL(file, import.meta.url), 'utf8')
const ruleOf = (css: string, selector: string): string => css.split('\n').find((line) => line.startsWith(`${selector} {`)) ?? ''

describe('the placement of the sheets', () => {
  it('centres the invite on what the page card leaves of the window, as the scrim of a sheet does', () => {
    const inset = 'padding: calc(var(--page-t, 0px) + var(--e-5)) var(--page-r, 0px) 0 var(--page-l, 0px);'
    expect(ruleOf(sheet('./ui/ui.css'), '.lu-scrim')).toContain(inset)
    expect(ruleOf(sheet('./ui/ui.css'), '.iv-scrim')).toContain(inset)
  })

  // LockSettings renders its sheet as a direct child of the content pane, whose column is 720 px wide: the scrim must not take that width.
  it('leaves the scrim of a sheet out of the column width of the Settings, so it covers and centres on the whole window', () => {
    const css = sheet('./settings.css')
    expect(ruleOf(css, '.settings-content > *')).toContain('max-width: 720px')
    expect(ruleOf(css, '.settings-content > .dialog-backdrop, .settings-content > .lu-scrim')).toContain('max-width: none;')
  })

  it('hangs a sheet of the Settings under their title bar, as under the toolbar', () => {
    const css = sheet('./settings.css')
    expect(ruleOf(css, '.settings-shell')).toContain('grid-template-rows: 52px')
    expect(ruleOf(css, '.settings-shell')).toContain('--page-t: 52px;')
  })

  it('keeps the body of the import sheet off the edges, by the margin of the head of a sheet', () => {
    expect(ruleOf(sheet('./ui/ui.css'), '.lu-sheet-head')).toContain('var(--e-4)')
    expect(ruleOf(sheet('./import-sheet.css'), '.import')).toContain('padding: 0 var(--e-4);')
  })
})
