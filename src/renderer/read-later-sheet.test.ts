// @vitest-environment happy-dom
// « Lire plus tard » as a sheet of the new interface (design handoff § 9, 4.6, 4.12, 4.13): one dialog with its header, a foot of « Tout effacer… » and « Fermer », the
// actions on the chosen row alone, and an empty state that says where a page comes from.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, closed: 0 }))
vi.mock('./api', () => ({
  api: () => ({ dispatch: () => Promise.resolve(), closeOverlay: () => void holder.closed++ }),
  useSnapshot: () => holder.snapshot
}))

import { ReadLater } from './ReadLater'

let mounted: Mounted | null = null
function panel(change: (state: SidebarState) => SidebarState): HTMLElement {
  holder.snapshot = { state: change(createInitialState({ now: 1, newId: () => 'id' })), runtime: { tabs: {} }, extensions: [], platform: 'darwin' }
  mounted = mount(createElement(ReadLater))
  return mounted.container
}
const two = (state: SidebarState): SidebarState => ({ ...state, readLater: ['a', 'b'].map((id) => ({ id, url: `https://exemple.fr/${id}`, title: `Page ${id}`, savedAt: 1 })) })

beforeEach(() => {
  setLanguage('fr')
  holder.closed = 0
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('« Liste de lecture » as a sheet', () => {
  it('is one named dialog: the title, the count as plain text, « Fermer » as the one button of the right of the foot', () => {
    const container = panel(two)
    const dialog = container.querySelector('[role="dialog"]')!
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.querySelector('h2')?.textContent).toBe('Liste de lecture')
    expect(dialog.querySelector('.lu-counter')?.textContent).toBe('2')
    const foot = [...container.querySelectorAll('.lu-sheet-foot > button')]
    expect(foot.map((node) => node.textContent)).toEqual(['Fermer'])
    expect(container.querySelector('.lu-foot-start')?.textContent).toBe('Tout effacer…Tout marquer comme lu')
  })

  it('closes with « Fermer »', async () => {
    const container = panel(two)
    await click(container.querySelector('.lu-sheet-foot > button')!)
    expect(holder.closed).toBe(1)
  })

  it('has « Lire » and « ⋯ » on every row, the other commands in the card of « ⋯ »', async () => {
    const container = panel(two)
    for (const id of ['a', 'b']) {
      const row = container.querySelector(`[data-id="${id}"]`)!
      expect(row.querySelector('[data-action="open"]')!.textContent).toBe('Lire')
      expect(row.querySelector('.lu-more-card [data-action="remove"]')).not.toBeNull()
      expect(row.querySelector('.lu-more-card')!.hasAttribute('hidden')).toBe(true)
    }
    await click(container.querySelector('[data-id="a"] [data-action="more"]')!)
    expect(container.querySelector('[data-id="a"] .lu-more-card')!.hasAttribute('hidden')).toBe(false)
    expect(container.querySelector('[data-id="b"] .lu-more-card')!.hasAttribute('hidden')).toBe(true)
  })

  it('says what an empty list is for, and keeps « Tout effacer… » off', () => {
    const container = panel((state) => ({ ...state, readLater: [] }))
    expect(container.querySelector('.lu-empty h3')?.textContent).toBe('Aucune page à lire plus tard')
    expect(container.querySelector('.lu-empty p')?.textContent).toBe('Menu d’un onglet › Plus › Lire plus tard.')
    expect(container.querySelector('[data-action="clear"]')).toBeNull()
    expect(container.querySelector('input[type="search"]')).toBeNull()
  })
})
