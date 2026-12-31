// @vitest-environment happy-dom
// The foot of « Archive » (SPEC § 9): « Vider l'archive… » on the left, red, asks before it empties; « Annuler » takes its place, so that the second click of a
// double click cannot empty the archive. It is the same action as the menu « Vider l'archive » of the menu bar.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { ArchivedTab } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, dispatched: [] as unknown[] }))
vi.mock('./api', () => ({
  api: () => ({ dispatch: (action: unknown) => (holder.dispatched.push(action), Promise.resolve()), closeOverlay: () => undefined }),
  useSnapshot: () => holder.snapshot
}))

import { ArchivePanel } from './Panels'

const entry = (id: string): ArchivedTab => ({ id, url: `https://exemple.fr/${id}`, title: `Page ${id}`, archivedAt: 1, spaceId: 'home' }) as unknown as ArchivedTab

let mounted: Mounted | null = null
function panel(archive: ArchivedTab[]): HTMLElement {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  holder.snapshot = { state: { ...state, archive }, runtime: { tabs: {} }, extensions: [], platform: 'darwin' }
  mounted = mount(createElement(ArchivePanel))
  return mounted.container
}
const foot = (container: HTMLElement, action: string): HTMLButtonElement | null => container.querySelector<HTMLButtonElement>(`.lp-foot [data-action="${action}"]`)

beforeEach(() => {
  setLanguage('fr')
  holder.dispatched = []
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('« Vider l’archive… » at the foot of Archive', () => {
  it('is there, red, and empties nothing by itself', async () => {
    const container = panel([entry('a'), entry('b')])
    const clear = foot(container, 'clear')!
    expect(clear.textContent).toBe('Vider l’Archive…')
    expect(clear.className).toContain('text-danger')
    await click(clear)
    expect(holder.dispatched).toEqual([])
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('2 onglets archivés seront oubliés')
  })

  it('empties the archive only on the second step, and « Annuler » gives the first back', async () => {
    const container = panel([entry('a')])
    await click(foot(container, 'clear')!)
    await click(foot(container, 'clear-cancel')!)
    expect(holder.dispatched).toEqual([])
    expect(foot(container, 'clear')).not.toBeNull()
    await click(foot(container, 'clear')!)
    await click(foot(container, 'clear-confirm')!)
    expect(holder.dispatched).toEqual([{ type: 'archive/clear' }])
  })

  it('leaves « Vider l’archive… » out when the archive is empty (SPEC § 19.2)', async () => {
    const container = panel([])
    expect(foot(container, 'clear')).toBeNull()
    expect(container.querySelector('[role="alert"]')).toBeNull()
    expect(holder.dispatched).toEqual([])
  })
})

describe('the origin chips of Archive', () => {
  it('are there with pages to sort, and left out while there is none', () => {
    expect(panel([entry('a')]).querySelector('[role="radiogroup"]')).not.toBeNull()
    mounted?.unmount()
    mounted = null
    expect(panel([]).querySelector('[role="radiogroup"]')).toBeNull()
  })
})
