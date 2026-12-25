// @vitest-environment happy-dom
// The list of the work views mounted as its panel (planche A12): the views of the space on screen, and what each button runs.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { createInitialState, reduce } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { plusGroups } from '@shared/plus-menu'
import { button, click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ calls: [] as unknown[][], snapshot: null as unknown }))
vi.mock('./api', () => {
  const note = (name: string) => (...args: unknown[]) => (holder.calls.push([name, ...args]), Promise.resolve())
  return { api: () => ({ dispatch: note('dispatch'), openOverlay: note('open'), closeOverlay: note('close'), showMenu: note('menu') }), useSnapshot: () => holder.snapshot }
})

import { WorkViewListPanel } from './WorkViewListPanel'

let ids = 0
const ctx = { now: 1, newId: () => `id-${++ids}` }
const run = (state: SidebarState, action: Parameters<typeof reduce>[1]) => reduce(state, action, ctx)
function withSplit(): SidebarState {
  let state = run(createInitialState(ctx), { type: 'settings/update', patch: { workViewsEnabled: true } })
  state = run(state, { type: 'tab/open', url: 'https://a.example/' })
  state = run(state, { type: 'tab/open', url: 'https://b.example/' })
  return run(state, { type: 'split/create', tabId: state.tabs.at(-1)!.id, withTabId: state.tabs.at(-2)!.id })
}
let mounted: Mounted | null = null
const show = (state: SidebarState): HTMLElement => {
  holder.snapshot = { state }
  mounted = mount(createElement(WorkViewListPanel))
  return mounted.container
}
beforeEach(() => {
  setLanguage('fr')
  holder.calls.length = 0
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the panel of the list of work views', () => {
  it('keeps the layout on screen through the sheet, which asks the name', async () => {
    const state = withSplit()
    const box = show(state)
    await click(button(box, t('work-view.enregistrer-la-disposition')))
    expect(holder.calls).toEqual([['open', { panel: 'workview', splitId: state.splits[0]!.id }]])
  })

  it('has nothing to keep without a split view on screen', () => {
    const box = show(run(createInitialState(ctx), { type: 'settings/update', patch: { workViewsEnabled: true } }))
    expect(button(box, t('work-view.enregistrer-la-disposition')).disabled).toBe(true)
    expect(box.textContent).toContain(t('work-view.ouvrir-pour-enregistrer'))
  })

  it('lists the views, opens one in the space shown and asks for its menu', async () => {
    const split = withSplit()
    const state = run(split, { type: 'view/save', splitId: split.splits[0]!.id, name: 'Matin' })
    const view = state.workViews[0]!
    const box = show(state)
    expect(box.querySelectorAll('.wv-line').length).toBe(1)
    await click(box.querySelector(`[aria-label="${t('work-view.actions-de-la-vue', { name: 'Matin' })}"]`)!)
    await click(box.querySelector(`[aria-label="${t('work-view.ouvrir-la-vue', { name: 'Matin' })}"]`)!)
    expect(holder.calls[0]).toMatchObject(['menu', { kind: 'workview', id: view.id }])
    expect(holder.calls.slice(1)).toEqual([['dispatch', { type: 'view/open', id: view.id, spaceId: state.activeSpaceId }], ['close']])
  })

  it('has its row in the « + » only while the work views are on', () => {
    const ids = (workViews: boolean) => plusGroups({ workViews }).flat().map((entry) => entry.id)
    expect(ids(true)).toContain('workviews')
    expect(ids(false)).not.toContain('workviews')
  })
})
