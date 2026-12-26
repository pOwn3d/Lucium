// @vitest-environment happy-dom
// The head of « Vie privée et sécurité »: the three levels of protection as cards that say what each does, one advised, and the card that counts what the
// blocker stopped since Lucium opened (nothing is recorded: the counters are those the main process keeps in memory).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { frenchSpaces } from '@shared/french-typography'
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
    expect(cards.map((card) => card.querySelectorAll('.preset-card-point').length)).toEqual([1, 4, 4])
    expect(cards[1]!.textContent).toContain('Bandeaux de cookies refusés ou masqués')
    expect(mounted.container.querySelector('.preset-effect')!.textContent).toBe('')
  })
})

describe('the card of the security', () => {
  const card = async (blockAds: boolean): Promise<string> => {
    installBridge({ sessionBlockedByKind: async () => ({ ads: 1284, banners: 312 }) })
    const state = createInitialState({ now: 1, newId: () => 'id' })
    const snapshot = { state: { ...state, settings: { ...state.settings, blockAds, blockTrackers: blockAds, blockCookieBanners: blockAds } }, extensions: [], engine: {}, platform: 'darwin', updatesByStore: false } as unknown as UiSnapshot
    mounted = mount(createElement(FoldPassContext.Provider, { value: 'page' }, createElement(SecurityCard, { snapshot })))
    await act(async () => {})
    return mounted.container.textContent!
  }

  it('says what was stopped since Lucium opened', async () => {
    const said = await card(true)
    expect(said).toContain(frenchSpaces('Depuis l’ouverture sur ce Mac'))
    expect(said.replace(/\s/g, ' ')).toContain('publicités et traqueurs 1 284, bandeaux de cookies 312')
  })

  it('counts nothing while the blocker is off', async () => {
    const said = await card(false)
    expect(said).not.toContain('Depuis l’ouverture')
    expect(said).toContain('Vérification de sécurité')
  })
})
