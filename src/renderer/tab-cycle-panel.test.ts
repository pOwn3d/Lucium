// The panel of ⌃Tab, drawn to markup with the real component: what a person reads on it, and that the stylesheet carries the sizes the shell lays the layer out with
// (CYCLE_PANEL): if the two drift apart the cards are cut off or float in an empty panel.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { CYCLE_PANEL, type CycleCard } from '@shared/tab-cycle'
import css from './tab-cycle.css?raw'

vi.mock('./api', () => ({ api: () => ({ onCycleIndex: () => () => undefined }), useSnapshot: () => ({ platform: 'darwin', state: { activeSpaceId: 's', spaces: [{ id: 's', name: 'Maison' }] } }) }))

import { TabCycle } from './TabCycle'

const member = (id: string, title: string, host: string) => ({ id, title, host, thumb: null })
const cards: CycleCard[] = [
  { id: 'a', members: [member('a', 'Tableau de bord', 'tableau.exemple.fr')] },
  { id: 'b', members: [member('b', 'Documentation du projet', 'docs.exemple.fr'), member('c', 'Notes de réunion', 'docs.exemple.fr')], orientation: 'horizontal' },
  { id: 'd', members: [member('d', 'Galerie photo', 'galerie.exemple.fr')] }
]

describe('the panel of ⌃Tab', () => {
  it('draws a preview per tab, the title, site and space of the selected one, and the keys', () => {
    setLanguage('fr')
    const html = renderToStaticMarkup(createElement(TabCycle, { cards, index: 0 }))
    expect(html).toContain('<b>Tableau de bord</b><span>tableau.exemple.fr · Maison</span>')
    expect(html).toContain('⌃⇥')
    expect(html).toContain('⌃⇧⇥')
    expect(html).toContain('relâchez ⌃ pour ouvrir')
    // Each option is named for a screen reader, the selected one or not; a split view says both titles and « Vue scindée ».
    expect(html).toContain('aria-label="Galerie photo · galerie.exemple.fr · Maison"')
    expect(html).toContain('aria-label="Documentation du projet · Notes de réunion · Vue scindée · Maison"')
    expect(html.match(/role="option"/g)).toHaveLength(3)
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1)
  })

  it('names each card under its preview, and shows the icon of the site where there is no picture', () => {
    setLanguage('fr')
    const html = renderToStaticMarkup(createElement(TabCycle, { cards: [{ id: 'a', members: [{ ...member('a', 'Tableau de bord', 'tableau.exemple.fr'), icon: '📊' }] }, cards[2]!], index: 0 }))
    expect(html).toContain('<span>Tableau de bord</span></div><div class="tc-host" aria-hidden="true">tableau.exemple.fr</div>')
    expect(html).toContain('<span>Galerie photo</span></div><div class="tc-host" aria-hidden="true">galerie.exemple.fr</div>')
    expect(html).toContain('<span class="tc-big tc-big-emoji">📊</span>')
  })

  it('writes the reminder of the keys for the first three openings, and no more after them', () => {
    setLanguage('fr')
    const kept = (uses: string | null): string => {
      vi.stubGlobal('window', { localStorage: { getItem: () => uses, setItem: () => {} } })
      const html = renderToStaticMarkup(createElement(TabCycle, { cards, index: 0 }))
      vi.unstubAllGlobals()
      return html
    }
    for (const uses of [null, '2']) expect(kept(uses), String(uses)).toContain('class="tc-bar"')
    expect(kept('3')).not.toContain('class="tc-bar"')
  })

  it('has a stylesheet that adds up to the size the shell gives the layer', () => {
    const { head, foot, padding, gap, card, height } = CYCLE_PANEL
    expect(css).toContain(`grid-template-rows: ${head}px minmax(0, 1fr) 40px ${foot - 40}px`)
    expect(css).toContain(`.tc-card { flex: none; width: ${card.width}px; height: ${card.height}px;`)
    expect(css).toContain(`gap: ${gap}px; padding: ${padding}px; overflow-x: auto`)
    expect(head + card.height + padding * 2 + foot).toBe(height)
  })
})
