// @vitest-environment happy-dom
// A failed update of the filter lists is one banner with one way to try again, not the same red sentence under every list.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FILTER_LISTS, type FilterListState } from '@shared/filter-lists'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { click, installBridge, mount, type Mounted } from './dom.test-support'
import { FilterListsSettings } from './BlockingSettings'

let mounted: Mounted | null = null
let updateFilterLists: ReturnType<typeof vi.fn<() => Promise<void>>>

const at = Date.UTC(2026, 11, 24, 13, 44)
const state = (id: string, message: string | null, installed = false): FilterListState => ({ id, installed, updatedAt: installed ? at - 1000 : null, rules: installed ? 10 : null, error: message === null ? null : { message, at }, updating: false })

function draw(lists: FilterListState[], engineReady = false, settings: Partial<Settings> = {}): HTMLElement {
  const initial = createInitialState({ now: 1, newId: () => 'id' })
  const snapshot = { state: { ...initial, settings: { ...initial.settings, blockAds: true, blockCookieBanners: true, disabledFilterLists: [], ...settings } }, blocking: { lists, engineReady, updating: false }, platform: 'darwin' } as unknown as UiSnapshot
  mounted = mount(createElement(FilterListsSettings, { snapshot, update: () => undefined }))
  return mounted.container
}

beforeEach(() => {
  setLanguage('fr')
  updateFilterLists = vi.fn(async () => undefined)
  installBridge({ updateFilterLists })
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const banners = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[role="alert"]')]

describe('the failure of the filter lists', () => {
  it('is said once, with the date, the cause and what protects meanwhile', () => {
    const root = draw(FILTER_LISTS.map((list) => state(list.id, 'Délai dépassé.')))
    expect(banners(root)).toHaveLength(1)
    const text = banners(root)[0]!.textContent!
    expect(text.split('Délai dépassé.')).toHaveLength(2)
    expect(text).toContain('2026')
    expect(text).toContain(t('filter-lists.update-failed-builtin'))
    expect(root.textContent).not.toContain(t('blocking-settings.en-attendant-les-listes-une-courte-liste'))
  })

  it('tries again from the banner', async () => {
    const root = draw(FILTER_LISTS.map((list) => state(list.id, 'Délai dépassé.')))
    await click(banners(root)[0]!.querySelector('button')!)
    expect(updateFilterLists).toHaveBeenCalledOnce()
  })

  it('names the lists of each cause when the causes differ, and says the copy in use', () => {
    const [first, second] = FILTER_LISTS
    const root = draw([state(first!.id, 'Délai dépassé.', true), state(second!.id, 'Réponse du serveur : 500.', true)], true)
    const text = banners(root)[0]!.textContent!
    expect(text).toContain(`${first!.title}\u00a0: Délai dépassé.`)
    expect(text).toContain(`${second!.title}\u00a0: Réponse du serveur : 500.`)
    expect(text).toContain(t('filter-lists.la-copie-precedente-reste-utilisee'))
  })

  it('does not promise a previous copy when there is none', () => {
    const root = draw([state(FILTER_LISTS[0]!.id, 'Délai dépassé.', false)], true)
    expect(banners(root)).toHaveLength(1)
    expect(root.textContent).toContain('Délai dépassé.')
    expect(root.textContent).not.toContain(t('filter-lists.la-copie-precedente-reste-utilisee'))
  })

  it('says nothing of the failure of a list that is switched off', () => {
    const off = FILTER_LISTS[0]!
    const root = draw([state(off.id, 'Délai dépassé.')], false, { disabledFilterLists: [off.id] })
    expect(banners(root)).toEqual([])
  })

  it('says nothing of the failure of a list whose kind of blocking is off', () => {
    const cookies = FILTER_LISTS.filter((list) => list.category !== 'ads')
    expect(cookies.length).toBeGreaterThan(0)
    const root = draw(cookies.map((list) => state(list.id, 'Délai dépassé.')), false, { blockCookieBanners: false })
    expect(banners(root)).toEqual([])
  })

  it('draws no banner when nothing failed', () => {
    expect(banners(draw(FILTER_LISTS.map((list) => state(list.id, null, true)), true))).toEqual([])
  })
})
