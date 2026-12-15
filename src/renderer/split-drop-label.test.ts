// What the box of the drop veil says while a tab is dragged over a side or a corner of the page (design handoff § 13), and how it is drawn.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { DropZone } from '@shared/split-drop'
import dropCss from './split-drop.css?raw'

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => null }))
import { SplitDrop, dropLabel } from './SplitDrop'

beforeEach(() => setLanguage('fr'))
afterEach(() => setLanguage('fr'))

describe('the word in the box of the drop veil', () => {
  it('says where the tab would go for a side, and the grid it would make for a corner', () => {
    expect(dropLabel('right')).toBe('Scinder à droite')
    expect(dropLabel('left')).toBe('Scinder à gauche')
    expect(dropLabel('bottom')).toBe('Scinder en bas')
    expect(dropLabel('top')).toBe('Scinder en haut')
    for (const corner of ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const) expect(dropLabel(corner), corner).toBe('Passer en grille')
  })

  it('says nothing in the middle of the page, or while no zone is aimed at', () => {
    for (const zone of ['ring', 'none'] as DropZone[]) expect(dropLabel(zone), zone).toBeNull()
  })

  it('is said in English and in Spanish', () => {
    setLanguage('en')
    expect([dropLabel('right'), dropLabel('left'), dropLabel('bottom'), dropLabel('top-left')]).toEqual(['Split right', 'Split left', 'Split below', 'Make a grid'])
    setLanguage('es')
    expect(dropLabel('right')).toBe('Dividir a la derecha')
  })

  it('is not drawn before the pointer is on a side: the veil starts with a closed box and no word', () => {
    const markup = renderToStaticMarkup(createElement(SplitDrop, { size: { width: 800, height: 600 }, snapshot: null }))
    expect(markup).toContain('class="lu split-drop"')
    expect(markup).not.toContain('sd-label')
    expect(markup).not.toContain('sd-box open')
  })
})

describe('the box of the drop veil', () => {
  it('is the accent at 8 % with a 2 px contour of the accent, not a colour of its own', () => {
    expect(dropCss).toMatch(/\.sd-box \{[^}]*background: color-mix\(in srgb, var\(--accent\) 8%, transparent\); border: 2px solid var\(--accent\); border-radius: 8px/)
    expect(dropCss).toMatch(/\.sd-ring \{[^}]*border: 2px solid var\(--accent\)/)
  })

  it('stops moving when animations are reduced, whatever duration the veil sets in its own style', () => {
    expect(dropCss).toMatch(/prefers-reduced-motion: reduce\)/)
    expect(dropCss).toMatch(/\.split-drop \.sd-page, \.split-drop \.sd-box \{ transition-duration: 0s !important/)
    expect(dropCss).toMatch(/:root\[data-motion='reduce'\] \.split-drop \.sd-page/)
  })
})
