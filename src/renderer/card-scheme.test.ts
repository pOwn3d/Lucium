// The command bar, the site panel and the downloads popover are drawn on a fill computed from the page behind them (cardSurface, popoverSurface). The
// fill and the tokens read on it must be of the same scheme: the component sets both, and no stylesheet forces one.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import commandBar from './command-bar.css?raw'
import popovers from './popovers.css?raw'
import sitePanel from './site-panel.css?raw'
import { useCardScheme } from './card-scheme'

afterEach(() => vi.unstubAllGlobals())

const schemeOf = (dark: boolean, search = ''): string => {
  vi.stubGlobal('window', { location: { search }, matchMedia: () => ({ matches: dark }) })
  return renderToStaticMarkup(createElement(() => createElement('i', null, useCardScheme())))
}

describe('the scheme of the cards drawn over a page', () => {
  it('follows the appearance of Lucium', () => {
    expect(schemeOf(false)).toBe('<i>light</i>')
    expect(schemeOf(true)).toBe('<i>dark</i>')
  })

  it('stays dark in a private window, whatever the system says', () => {
    expect(schemeOf(false, '?private')).toBe('<i>dark</i>')
    // A guest window is private underneath but must not look like one.
    expect(schemeOf(false, '?private&guest')).toBe('<i>light</i>')
  })

  // Since the redesign the command bar is opaque, on the surface of the tokens (SPEC § 7): it computes no fill from the page any more, and still
  // says its scheme to the tokens it is drawn with. The glass of the Onglets mode (TabSearch) still comes from the page.
  it('CommandBar.tsx draws on the surface of the tokens, in the scheme it says to them', () => {
    const source = readFileSync(new URL('./CommandBar.tsx', import.meta.url), 'utf8')
    expect(source).toContain('const scheme = useCardScheme()')
    expect(source).toContain('colorScheme: scheme, ')
    expect(source).not.toMatch(/'--cb-fill'/)
    expect(commandBar).toMatch(/body:is\(\.overlay, \.little\) \.palette:not\(\.cb-little\) \{[^}]*background: var\(--cb-fill, var\(--surface\)\)/)
  })

  it.each([
    ['TabSearch.tsx', 'cardSurface'],
    ['SitePanel.tsx', 'popoverSurface'],
    ['Panels.tsx', 'popoverSurface']
  ])('%s asks for the fill of the scheme and says the same scheme to the tokens', (file, surface) => {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8')
    expect(source).toContain('const scheme = useCardScheme()')
    expect(source).toMatch(new RegExp(`${surface}\\(pageColorBehind\\(.*, scheme\\)$`, 'm'))
    expect(source).toContain('colorScheme: scheme, ')
  })

  it.each([
    ['site-panel.css', sitePanel, /body\.overlay \.scc \{[^}]*box-shadow: 0 0 0 1px light-dark\(var\(--line-strong\), transparent\)/],
    ['popovers.css', popovers, /\.popover-left \.dlpop \{[^}]*box-shadow: 0 0 0 1px light-dark\(var\(--line-strong\), transparent\)/]
  ])('%s draws an edge around the light card, which would be lost on a white page, and none around the dark one', (_file, source, rule) => {
    expect(source).toMatch(rule)
  })

  it.each([
    ['command-bar.css', commandBar],
    ['site-panel.css', sitePanel],
    ['popovers.css', popovers]
  ])('%s forces no scheme of its own', (_file, source) => {
    expect(source.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/(?<![-\w])color-scheme\s*:/)
  })
})
