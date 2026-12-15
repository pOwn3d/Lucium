// @vitest-environment happy-dom
// « Modifier l’onglet », mounted (design handoff § 9): the icon (24 emoji, then « Tous les émojis… » and « Choisir une image… ») and « Enregistrer », the only
// button that sends the address. The four bubbles it once held are checked in tab-editor-bubbles.test.ts.

import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { LuciumApi, OverlayRequest, UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { TAB_EMOJIS, TabEditor } from './ManagePanels'
import { button, click, mount, settle, type, type Mounted } from './dom.test-support'

const PAGE = 'https://a.example.org/page'
const ELSEWHERE = 'https://elsewhere.example/'

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

async function editor() {
  const ctx = { now: 1, newId: ((n = 0) => () => `id${++n}`)() }
  const state = reduce(createInitialState(ctx), { type: 'tab/open', url: PAGE } as Action, ctx)
  const tabId = state.tabs[0]!.id
  const dispatch = vi.fn(async (_action: Action) => undefined)
  const setTabAddress = vi.fn<(id: string, input: string) => void>()
  const openOverlay = vi.fn<(request: OverlayRequest) => void>()
  const closeOverlay = vi.fn<() => void>()
  const bridge = { getSnapshot: async () => ({ state, runtime: { tabs: {} } }) as unknown as UiSnapshot, onSnapshot: () => () => undefined, dispatch, setTabAddress, openOverlay, closeOverlay }
  ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = bridge as unknown as Partial<LuciumApi>
  mounted = mount(createElement(TabEditor, { tabId }))
  await settle()
  const [name, address] = [...mounted.container.querySelectorAll<HTMLInputElement>('input.tk-field')]
  return { container: mounted.container, tabId, name: name!, address: address!, dispatch, setTabAddress, closeOverlay }
}

describe('the icon of « Modifier l’onglet »', () => {
  it('proposes 24 emoji, then « Tous les émojis… », which gives the whole catalogue with its search', async () => {
    expect(TAB_EMOJIS).toHaveLength(24)
    const e = await editor()
    expect(e.container.querySelectorAll('.emoji-grid [role="radio"]')).toHaveLength(24)
    expect(e.container.querySelector('input[type="search"]')).toBeNull()
    await click(button(e.container, t('space-create.tous-les-emojis')))
    expect(e.container.querySelectorAll('.emoji-grid [role="radio"]')).toHaveLength(0)
    expect(e.container.querySelector('input[type="search"]')).not.toBeNull()
  })

  it('keeps the emoji clicked for « Enregistrer »', async () => {
    const e = await editor()
    await click(e.container.querySelectorAll<HTMLElement>('.emoji-grid [role="radio"]')[3]!)
    await click(button(e.container, t('templates.enregistrer')))
    expect(e.dispatch).toHaveBeenCalledWith({ type: 'tab/icon', id: e.tabId, icon: TAB_EMOJIS[3] })
  })
})

describe('« Enregistrer »', () => {
  it('sends the address typed, with the name, and closes the editor', async () => {
    const e = await editor()
    type(e.name, 'Mon onglet')
    type(e.address, ELSEWHERE)
    await click(button(e.container, t('templates.enregistrer')))
    expect(e.setTabAddress).toHaveBeenCalledWith(e.tabId, ELSEWHERE)
    expect(e.dispatch).toHaveBeenCalledWith({ type: 'tab/rename', id: e.tabId, title: 'Mon onglet' })
    expect(e.closeOverlay).toHaveBeenCalledTimes(1)
  })
})
