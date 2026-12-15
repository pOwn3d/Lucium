// @vitest-environment happy-dom
// « Modifier l’onglet », mounted (design handoff § 9): the four bubbles it once opened (name the window, QR code, translate, live folder) are gone from it. The
// editor keeps the name, the icon and the address, and opens no other sheet: each of the four has its own entry elsewhere (the menu of the window, the web tools,
// the translation popover, the live folders). The rest of the editor is in tab-editor.test.ts.

import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { LuciumApi, OverlayRequest, UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import { TabEditor } from './ManagePanels'
import { button, click, mount, settle, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

async function editor() {
  const ctx = { now: 1, newId: ((n = 0) => () => `id${++n}`)() }
  const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://a.example.org/page' } as Action, ctx)
  const tabId = state.tabs[0]!.id
  const openOverlay = vi.fn<(request: OverlayRequest) => void>()
  const bridge = { getSnapshot: async () => ({ state, runtime: { tabs: {} } }) as unknown as UiSnapshot, onSnapshot: () => () => undefined, dispatch: vi.fn(async (_action: Action) => undefined), setTabAddress: vi.fn(), openOverlay, closeOverlay: vi.fn() }
  ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = bridge as unknown as Partial<LuciumApi>
  mounted = mount(createElement(TabEditor, { tabId }))
  await settle()
  return { container: mounted.container, openOverlay }
}

describe('the four bubbles of « Modifier l’onglet »', () => {
  it('are no buttons of the editor any more: it shows the name, the address and the icon only', async () => {
    const e = await editor()
    const labels = [...e.container.querySelectorAll('button')].map((one) => one.textContent)
    for (const gone of ['window-name.nommer-la-fenetre', 'qr-panel.code-qr', 'translate.translate', 'ctx.bloc-dossier-en-direct'] as const) expect(labels, gone).not.toContain(t(gone))
    expect(e.container.querySelector('.tab-editor-bubbles')).toBeNull()
    expect(e.container.querySelectorAll('input.tk-field')).toHaveLength(2)
  })

  it('leave « Enregistrer » to open no other sheet', async () => {
    const e = await editor()
    await click(button(e.container, t('templates.enregistrer')))
    expect(e.openOverlay).not.toHaveBeenCalled()
  })
})
