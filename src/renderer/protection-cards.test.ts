// @vitest-environment happy-dom
// The head of « Vie privée et sécurité »: the three levels of protection as cards that say what each does, one advised, and the card that names the
// protections that are on (no figure).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { PresetControl } from './PresetSettings'
import { SecurityCard } from './SecurityCheck'
import { FoldPassContext } from './settings-context'
import { installBridge, mount, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
beforeEach(() => setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const settings = () => createInitialState({ now: 1, newId: () => 'id' }).settings

describe('the levels of protection', () => {
  it('are three cards that say what each blocks, « Renforcée » advised, with no line under the chosen one', () => {
    mounted = mount(createElement(PresetControl, { preset: 'protection', settings: settings(), update: () => undefined }))
    const cards = [...mounted.container.querySelectorAll('.preset-cards [role="radio"]')]
    expect(cards.map((card) => card.querySelector('b')!.textContent)).toEqual(['Standard', 'Renforcée', 'Stricte'])
    expect(cards.map((card) => card.querySelector('.preset-card-advised') !== null)).toEqual([false, true, false])
    expect(cards.map((card) => card.querySelectorAll('.preset-card-point').length)).toEqual([1, 5, 4])
    expect(cards[1]!.textContent).toContain('ookies tiers')
    expect(cards[1]!.textContent).toContain('Bandeaux de cookies refusés ou masqués')
    expect(mounted.container.querySelector('.preset-effect')!.textContent).toBe('')
  })
})

describe('the card of the security', () => {
  const card = async (blockAds: boolean): Promise<string> => {
    installBridge({ sessionBlockedByKind: async () => ({ ads: 1284, banners: 312 }) })
    const state = createInitialState({ now: 1, newId: () => 'id' })
    const snapshot = { state: { ...state, settings: { ...state.settings, blockAds, blockTrackers: blockAds, blockCookieBanners: blockAds } }, extensions: [], engine: { name: 'Electron', version: '1.0.0' }, platform: 'darwin', updatesByStore: false } as unknown as UiSnapshot
    mounted = mount(createElement(FoldPassContext.Provider, { value: 'page' }, createElement(SecurityCard, { snapshot })))
    await act(async () => {})
    return mounted.container.textContent!
  }

  it('names what is on, with no figure of what was stopped, even when the main process has some', async () => {
    const said = (await card(true)).replace(/\s/g, ' ')
    expect(said).toContain('Protections actives')
    expect(said).toContain('publicités et traqueurs · bannières de cookies')
    expect(said).not.toMatch(/1 ?284|312/)
  })

  it('leaves the blocker out of the names while it is off', async () => {
    const said = await card(false)
    expect(said).not.toContain('publicités et traqueurs')
    expect(said).not.toContain('bannières de cookies')
  })
})
