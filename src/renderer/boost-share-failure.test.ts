// @vitest-environment happy-dom
// A sharing of a Tweak that failed is said in the editor, not only in the log (UX-50 of the audit of 27 December 2026), until the next one.

import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { NEUTRAL_TINT } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { button, click, mount, type Mounted } from './dom.test-support'

const share = vi.hoisted(() => vi.fn())
const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({ boostShare: share, dispatch: () => Promise.resolve(), tooltip: () => undefined }), useSnapshot: () => holder.snapshot }))

import { BoostEditor } from './BoostEditor'

let mounted: Mounted | null = null
beforeEach(() => {
  setLanguage('fr')
  const state = createInitialState({ now: 1, newId: () => 'x' })
  const boost = { id: 'a', name: 'Sombre', host: 'exemple.fr', enabled: true, css: '', js: '', zoom: 1, zap: [], tint: NEUTRAL_TINT }
  holder.snapshot = { state: { ...state, boosts: [boost], settings: { ...state.settings, boostSharing: true } } }
  mounted = mount(createElement(BoostEditor, { host: 'exemple.fr', id: 'a' }))
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

it('says in the editor that a sharing failed and why, and takes the words away at the next one', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const alert = () => mounted!.container.querySelector('.bx-warn[role="alert"]')?.textContent
  share.mockRejectedValueOnce(new Error('disque plein')).mockResolvedValueOnce({ ok: true })
  await click(button(mounted!.container, t('boost-editor.exporter')))
  expect(alert()).toContain('disque plein')
  await click(button(mounted!.container, t('boost-editor.exporter')))
  expect(alert()).toBeUndefined()
})
