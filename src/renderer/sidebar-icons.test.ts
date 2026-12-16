import { createElement, Fragment, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { ICONS } from './command-icons'
import { CloseGlyph, ChevronGlyph, DeveloperBadge, PlusGlyph } from './sidebar-icons'

const html = (element: ReactElement) => renderToStaticMarkup(element)

describe('the glyphs of the sidebar and of the command bar', () => {
  it('are drawn by the icon family, at the size of the row, with the stroke of the family', () => {
    const markup = html(createElement(CloseGlyph))
    expect(markup).toContain('--glyph-size:12px')
    expect(markup).toContain('stroke-width="1.5"')
    expect(markup).toContain('data-size="16"')
    expect(html(createElement(PlusGlyph, { size: 18 }))).toContain('--glyph-size:18px')
  })

  it('turn the open branch of the tab tree and leave the folded one', () => {
    expect(html(createElement(ChevronGlyph, { folded: false }))).toContain('rotate(90deg)')
    expect(html(createElement(ChevronGlyph, { folded: true }))).not.toContain('rotate')
  })

  it('give every kind of answer of the command bar an icon of the family, except the two drawn as emoji', () => {
    const drawn = Object.entries(ICONS).filter(([, icon]) => icon !== null)
    expect(drawn.length).toBeGreaterThan(15)
    for (const [, icon] of drawn) expect(html(createElement(Fragment, null, icon))).toMatch(/class="lu-icon" data-size="16"/)
  })
})

describe('the badge of the Developer mode', () => {
  it.each([
    ['fr', 'Mode développeur activé pour ce site'],
    ['en', 'Developer mode is on for this site'],
    ['es', 'Modo desarrollador activado para este sitio']
  ] as const)('says in %s, on the pointer and to a screen reader, that the mode is on for the site', (language, text) => {
    setLanguage(language)
    try {
      const markup = html(createElement(DeveloperBadge))
      expect(markup).toContain(`title="${text}"`)
      expect(markup).toContain(`aria-label="${text}"`)
    } finally {
      setLanguage('fr')
    }
  })
})
