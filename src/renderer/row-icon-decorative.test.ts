// The coloured squares of the rows of Réglages (`RowIcon`, `.pref-icon`) are decoration: each stands beside the name of its row, which says everything, and a
// white pictogram on a tile of the system's green is 2.02:1 (3:1 is asked of a glyph that carries meaning, WCAG 1.4.11), so the tile is kept out of the
// accessibility tree and nothing is read from it. The wiring is read from the source: an icon that becomes a control, or loses `aria-hidden`, fails here.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RowIcon } from './settings-parts'
import partsSource from './settings-parts.tsx?raw'

const sources = import.meta.glob('./*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

describe('the coloured icons of the rows of Réglages', () => {
  it('are hidden from a screen reader, with no name of their own', () => {
    const html = renderToStaticMarkup(createElement(RowIcon, { color: 'green', children: null }))
    expect(html).toContain('class="pref-icon green"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toMatch(/aria-label|role=|tabindex/)
  })

  it('are drawn by RowIcon only: no other component writes the class', () => {
    const writers = Object.entries(sources).filter(([, source]) => source.includes('pref-icon')).map(([name]) => name)
    expect(writers).toEqual(['./settings-parts.tsx'])
    expect(partsSource.split('pref-icon').length - 1).toBe(1)
  })
})
