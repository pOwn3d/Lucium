// The drawing of the list of work views (refonte A12): a line per view, what it says, and what each button asks.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { WorkView } from '@shared/model'

vi.mock('./templates', () => ({
  Sheet: ({ children, footStart, context }: { children: unknown; footStart: unknown; context: string }) => createElement('section', null, context, children as never, footStart as never),
  useSpaceHue: () => 250
}))

const { WorkViewList } = await import('./WorkViewList')

const view = { id: 'v', name: 'Rédaction', panes: [{ url: 'https://a.fr/' }, { url: 'https://b.fr/' }], orientation: 'horizontal' } as unknown as WorkView

describe('the list of the work views', () => {
  it('shows each view with its layout, « Ouvrir », its menu, what a view keeps, and « Enregistrer » dimmed with no layout to keep', () => {
    setLanguage('fr')
    const html = renderToStaticMarkup(createElement(WorkViewList, { views: [view], spaces: [], onOpen: () => {}, onMenu: () => {}, onNew: () => undefined, onClose: () => {} }))
    for (const text of ['Rédaction', '2 onglets côte à côte', 'Ouvrir', 'Enregistrer la disposition actuelle', 'Une vue garde les sites']) expect(html).toContain(text)
    expect(html).toContain('disabled=""')
  })
})
