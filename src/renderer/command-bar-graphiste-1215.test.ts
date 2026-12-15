// What the design handoff asks of the command bar and of its settings (SPEC § 19.8): the private button on, the keys of a command, the cell of the value of the width,
// and the place kept for « Rétablir ». The rules are read from the style sheets as written; the components are drawn with no window.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import commandBarCss from './command-bar.css?raw'
import settingsCss from './settings.css?raw'
import { keyParts } from '@shared/command-bar'
import { PrivateModeButton } from './CommandBarPrivate'

const rule = (css: string, selector: string): string => {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`no rule "${selector}"`)
  return css.slice(start, css.indexOf('}', start))
}

describe('the « Privé » button of the bar, on', () => {
  const on = rule(commandBarCss, "body:is(.overlay, .little) .palette .cb-private[aria-pressed='true']")

  it('is the inverse of the window, with no accent', () => {
    expect(on).toContain('background: var(--inverse)')
    expect(on).toContain('color: var(--texte-inverse)')
    expect(on).not.toMatch(/--accent|--on-accent/)
  })
})

describe('the « Privé » button of the bar is never drawn empty', () => {
  const html = renderToStaticMarkup(createElement(PrivateModeButton, { on: false, onToggle: () => undefined }))

  it('draws the glasses and names the button with the word', () => {
    expect(html).toContain('<svg')
    expect(html).toContain('>Privé<')
  })

  it('hides only its label on a narrow card: the glasses are drawn inside spans, a rule on every span left an empty square', () => {
    const hiding = [...commandBarCss.matchAll(/([^{}]*\.cb-private[^{}]*)\{[^}]*(?:clip-path|width: 1px)[^}]*\}/g)].map((m) => m[1]!.trim())
    expect(hiding.length).toBeGreaterThan(0)
    for (const selector of hiding) expect(selector).toMatch(/\.cb-private-label$/)
    expect(html).toContain('class="cb-private-label"')
  })
})

describe('the keys of a command at the right of its line', () => {
  it('are one key each: three on macOS for « ⇧⌘2 », the words away from it', () => {
    expect(keyParts('⌘F')).toEqual(['⌘', 'F'])
    expect(keyParts('⇧⌘2')).toEqual(['⇧', '⌘', '2'])
    expect(keyParts('Ctrl+Maj+2')).toEqual(['Ctrl', 'Maj', '2'])
  })

  it('are pushed to the right of the line, before the hint of the highlighted one', () => {
    expect(rule(commandBarCss, 'body:is(.overlay, .little) .palette:not(.cb-little) .results .row-keys')).toContain('margin-left: auto')
  })
})

describe('the width slider of the settings', () => {
  it('has a value cell of 56 px, whatever it says (« Auto », « 70 % »)', () => {
    const cell = rule(settingsCss, '.ui-scale-value.bar-width-value')
    expect(cell).toContain('width: 56px')
    expect(cell).toContain('min-width: 56px')
  })

  it('keeps a place for « Rétablir » beside the label, wide enough that nothing moves when it appears', () => {
    const slot = rule(settingsCss, '.pref-reset-slot')
    expect(slot).toMatch(/min-width:\s*64px/)
  })
})

describe('the row of the width', () => {
  vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }) })

  it('draws « Rétablir » in the slot beside the label when the value changed, and not before the control', async () => {
    const { Row } = await import('./settings-parts')
    const markup = renderToStaticMarkup(createElement(Row, { resetBeside: true, label: 'Largeur', settingKey: 'commandBarWidthPercent' }, createElement('input', { type: 'range' })))
    expect(markup).toContain('pref-reset-slot')
    expect(markup.indexOf('pref-reset-slot')).toBeLessThan(markup.indexOf('pref-control'))
  })
})
