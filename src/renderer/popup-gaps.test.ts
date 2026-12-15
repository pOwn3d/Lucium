// The gaps found on the board of the popups (cards 1736 and 1743): each is held by a test that reads the real sheets.

import { describe, expect, it } from 'vitest'
import deadTabsCss from './dead-tabs.css?raw'
import sitePanelCss from './site-panel.css?raw'
import uiCss from './ui/ui.css?raw'
import shareHtml from './window-share-command.html?raw'

const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '')
/** The declarations of the rule whose selector list contains exactly `selector`. */
const rule = (css: string, selector: string): string | undefined =>
  [...strip(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1]!.split(',').some((part) => part.trim() === selector))?.[2]
const styleOf = (html: string): string => html.slice(html.indexOf('<style>'), html.indexOf('</style>'))

describe('the help line of the dead-tabs sheet', () => {
  // `.lu p { margin: 0 }` (ui.css) weighs 0,1,1: a lone class (0,1,0) lost to it and the help lost its margin.
  it('is read through `.lu`, so the reset of ui.css cannot win over its margin', () => {
    expect(uiCss).toMatch(/\.lu h2, \.lu h3, \.lu p \{ margin: 0; \}/)
    expect(rule(deadTabsCss, '.lu .dt-help')).toMatch(/margin:\s*0 var\(--e-4\) var\(--e-2\)/)
    expect(rule(deadTabsCss, '.lu .dt-running')).toMatch(/color:/)
    expect(rule(deadTabsCss, '.dt-help')).toBeUndefined()
  })
})

describe('the confirmation and the rename of a boost row in the site panel', () => {
  it('have a rule for the small button, its danger form and the rename field', () => {
    expect(rule(sitePanelCss, 'body.overlay .scc-mini')).toMatch(/min-height:\s*var\(--target\)/)
    expect(rule(sitePanelCss, 'body.overlay .scc-mini.danger')).toMatch(/var\(--danger\)/)
    expect(rule(sitePanelCss, 'body.overlay .scc-rename-field')).toMatch(/flex:\s*1/)
  })
})

describe('the buttons of the share palette (280 px)', () => {
  it('wrap and may shrink, so « Changer de fenêtre » and « Arrêter le partage » never push out of the window', () => {
    const css = styleOf(shareHtml)
    expect(rule(css, '.ws-row-actions')).toMatch(/flex-wrap:\s*wrap/)
    const button = rule(css, '.ws-row-actions > .ws-button') ?? ''
    expect(button).toMatch(/min-width:\s*0/)
    expect(button).toMatch(/max-width:\s*100%/)
    expect(button).toMatch(/white-space:\s*normal/)
  })
})
