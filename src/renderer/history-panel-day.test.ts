// @vitest-environment happy-dom
// The history panel, mounted, under its filter « Aujourd'hui · Tout » (SPEC § 9): no column of days, no « Oublier ce jour » in the foot. A list cut at
// its limit says so.

import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import type { HistoryEntry } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { HistoryPanel } from './ManagePanels'
import { click, mount, settle, type Mounted } from './dom.test-support'

const state = createInitialState({ now: 0, newId: () => 'x' })
const NOW = Date.now()
const page = (name: string, lastVisitAt: number): HistoryEntry => ({ url: `https://${name}.example/`, title: name, visitCount: 1, lastVisitAt })
const TODAY = [page('alpha', NOW), page('beta', NOW)]
const EARLIER = page('gamma', NOW - 3 * 86_400_000)

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

async function panel(found: HistoryEntry[]) {
  const forgetHistory = vi.fn(async () => undefined)
  const searchHistory = vi.fn(async (query: string) => (query === '' ? found : found.filter((entry) => entry.title.includes(query))))
  const bridge: Partial<LuciumApi> = { getSnapshot: async () => ({ state }) as unknown as UiSnapshot, onSnapshot: () => () => undefined, searchHistory, forgetHistory, closeOverlay: () => undefined }
  ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = bridge
  mounted = mount(createElement(HistoryPanel))
  // The first state (the list is drawn once it has arrived), then the search the list starts a moment after it opens.
  await settle()
  await settle(() => wait(200))
  return { container: mounted.container, forgetHistory, searchHistory }
}

const radios = (container: Element): HTMLElement[] => [...container.querySelectorAll<HTMLElement>('.lp-filters [role="radio"]')]
const rowsOf = (container: Element): string => [...container.querySelectorAll('.hist-pages .lp-main')].map((one) => one.textContent ?? '').join(' ')

describe('the filter « Aujourd’hui · Tout »', () => {
  it('replaces the column of days: two segments, « Aujourd’hui » chosen, and no « Oublier ce jour » in the foot', async () => {
    const { container } = await panel([...TODAY, EARLIER])
    expect(radios(container).map((radio) => radio.textContent)).toEqual([t('history-days.aujourd-hui'), t('history-days.tout')])
    expect(radios(container).map((radio) => radio.getAttribute('aria-checked'))).toEqual(['true', 'false'])
    expect(container.querySelector('.hist-days')).toBeNull()
    expect([...container.querySelectorAll('button')].some((one) => one.textContent === 'Oublier ce jour')).toBe(false)
  })

  it('lists the pages of today first, and every page once « Tout » is chosen', async () => {
    const { container } = await panel([...TODAY, EARLIER])
    expect(rowsOf(container)).toContain('alpha')
    expect(rowsOf(container)).not.toContain('gamma')
    await click(radios(container)[1]!)
    expect(rowsOf(container)).toContain('gamma')
    expect(radios(container).map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'true'])
  })

  it('opens on « Tout » when nothing was visited today', async () => {
    const { container } = await panel([EARLIER])
    expect(rowsOf(container)).toContain('gamma')
    expect(radios(container)[1]!.getAttribute('aria-checked')).toBe('true')
  })
})

describe('a history longer than the panel loads', () => {
  const many = (count: number): HistoryEntry[] => Array.from({ length: count }, (_, index) => page(`p${index}`, NOW - index))
  // Read once the panel is drawn: the panel sets the language of the interface.
  const notice = (): string => t('history-days.liste-coupee', { count: 500 })

  it('says that only the newest pages are shown', async () => {
    const { container } = await panel(many(500))
    expect([...container.querySelectorAll('.tk-status')].map((one) => one.textContent)).toContain(notice())
  })

  it('says nothing of the kind when everything is there', async () => {
    const { container } = await panel(many(499))
    expect([...container.querySelectorAll('.tk-status')].map((one) => one.textContent)).not.toContain(notice())
  })
})

// The lines of the sites are drawn among the pages: the keys act on the page of the line, not on the one at the same place in the list found.
describe('the keys on a page of an unfolded site', () => {
  const visit = (url: string, age: number): HistoryEntry => ({ url, title: url, visitCount: 1, lastVisitAt: NOW - age })
  const found = [visit('https://a.example/1', 0), visit('https://b.example/', 1), visit('https://a.example/2', 2)]

  async function unfolded() {
    const view = await panel(found)
    const dispatch = vi.fn(async () => undefined)
    ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium.dispatch = dispatch
    const lines = () => [...view.container.querySelectorAll<HTMLElement>('.hist-pages .lp-main')]
    const addresses = () => lines().map((line) => line.getAttribute('title'))
    await click(lines()[0]!)
    const press = async (address: string, key: string, init: KeyboardEventInit = {}) => {
      const line = lines().find((one) => one.getAttribute('title') === address)!
      await settle(() => void line.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })))
    }
    return { dispatch, addresses, press }
  }

  it('⌘↩ opens that page behind', async () => {
    const { dispatch, press } = await unfolded()
    await press('https://a.example/1', 'Enter', { metaKey: true })
    expect(dispatch.mock.calls).toEqual([[{ type: 'tab/open', url: 'https://a.example/1', background: true }]])
  })

  it('⌫ forgets that page and no other', async () => {
    const { addresses, press } = await unfolded()
    expect(addresses()).toContain('https://a.example/1')
    await press('https://a.example/1', 'Backspace')
    expect(addresses()).not.toContain('https://a.example/1')
    expect(addresses()).toContain('https://a.example/2')
    expect(addresses()).toContain('https://b.example/')
  })
})
