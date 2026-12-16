// @vitest-environment happy-dom
// The menu of a row of « Gérer les espaces » (planche A09): each entry opens the sheet on its part, or duplicates.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import { click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ overlays: [] as unknown[], actions: [] as unknown[], snapshot: null as unknown }))
vi.mock('./api', () => ({
  api: () => ({ openOverlay: (request: unknown) => holder.overlays.push(request), dispatch: (action: unknown) => (holder.actions.push(action), Promise.resolve()), closeOverlay: () => undefined }),
  useSnapshot: () => holder.snapshot
}))

import { SpacesPanel } from './ManagePanels'

let mounted: Mounted | null = null
let n = 0
const state = createInitialState({ now: 1, newId: () => `id${++n}` })
const id = state.spaces[0]!.id

beforeEach(() => {
  setLanguage('fr')
  holder.overlays.length = 0
  holder.actions.length = 0
  holder.snapshot = { state, platform: 'darwin', runtime: { tabs: {} } }
  mounted = mount(createElement(SpacesPanel))
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const choose = async (label: string) => {
  await click(mounted!.container.querySelector('.sm-more button, button.sm-more')!)
  const item = [...document.querySelectorAll('[role="menuitem"]')].find((each) => each.textContent?.startsWith(label))
  if (!item) throw new Error(`no entry ${label}`)
  await act(async () => void (item as HTMLElement).click())
}

describe('the menu of a space', () => {
  it('ends at the right edge of its button, inside the panel that cuts what overflows', async () => {
    // A button with room for the menu on its right: only `end` sends the menu back to the left of it.
    const rect = (left: number, width: number) => ({ left, right: left + width, top: 100, bottom: 128, width, height: 28, x: left, y: 100 }) as DOMRect
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('lu-menu') ? rect(0, 0) : rect(500, 40)
    })
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200)
    await click(mounted!.container.querySelector('.sm-more button, button.sm-more')!)
    expect(mounted!.container.querySelector<HTMLElement>('.sm-more .lu-menu')!.style.left).toBe('340px')
    vi.restoreAllMocks()
  })

  it('opens the sheet on the name, the icon, the colours or the profiles, and duplicates', async () => {
    for (const key of ['menu-renommer', 'menu-changer-l-icone', 'menu-couleur-et-theme', 'menu-profil'] as const) await choose(t(`space-manage.${key}`))
    expect(holder.overlays).toEqual(['name', 'icon', 'color', 'profiles'].map((focus) => ({ panel: 'space', spaceId: id, focus })))
    await choose(t('space-manage.menu-dupliquer'))
    expect(holder.actions).toEqual([{ type: 'space/duplicate', id }])
  })
})
