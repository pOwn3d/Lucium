// @vitest-environment happy-dom
// The search in the text of the pages where it shows: the history panel (mockup Y04), the command bar (Y03), the settings (Y05) and « Nouveautés » (Y06).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t, tp } from '@shared/i18n'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import type { PageMatch } from '@shared/page-index'
import { createInitialState } from '@shared/sidebar'
import type { WhatsNewSheet } from '@shared/whats-new'
import { CommandBar } from './CommandBar'
import { HistoryPanel } from './ManagePanels'
import { indexSummary } from './page-text-summary'
import { PageIndexSettings } from './PageIndexSettings'
import { PAGE_TEXT_NEWS_VERSION, WhatsNewView } from './WhatsNewSheet'
import { button, click, mount, settle, type, type Mounted } from './dom.test-support'

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
const MATCH: PageMatch = { url: 'https://recettes.example/dal', title: 'Dal', snippet: 'les lentilles corail', marks: [[4, 20]], at: 1 }

const initial = createInitialState({ now: 1, newId: () => 'id' })
const shown = (on: boolean, extra: object = {}): UiSnapshot =>
  ({ state: { ...initial, settings: { ...initial.settings, pageContentIndex: on } }, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [], platform: 'darwin', ...extra }) as unknown as UiSnapshot

let mounted: Mounted | null = null
let calls: Record<string, ReturnType<typeof vi.fn>>

function bridge(snapshot: UiSnapshot): void {
  calls = {
    getSnapshot: vi.fn(async () => snapshot),
    searchHistory: vi.fn(async () => []),
    suggest: vi.fn(async () => []),
    searchPageContent: vi.fn(async () => [MATCH]),
    pageIndexStats: vi.fn(async () => ({ pages: 4, bytes: 2_000_000 })),
    clearPageIndex: vi.fn(async () => true),
    forgetHistory: vi.fn(async () => undefined),
    openOverlay: vi.fn(),
    closeOverlay: vi.fn(),
    dispatch: vi.fn(async () => undefined)
  }
  ;(window as unknown as { lucium: unknown }).lucium = new Proxy(calls as Partial<LuciumApi>, { get: (target, name: string) => (target as Record<string, unknown>)[name] ?? (name.startsWith('on') ? () => () => undefined : () => Promise.resolve(undefined)) })
}

beforeEach(() => setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

const drawn = async (ms = 350): Promise<HTMLElement> => {
  await settle()
  await settle(() => wait(ms))
  return mounted!.container
}

describe('the history panel', () => {
  it('offers the choice only while the index is on', async () => {
    bridge(shown(false))
    mounted = mount(createElement(HistoryPanel))
    const container = await drawn()
    expect(container.textContent).not.toContain(t('page-text.texte-des-pages'))
  })

  // The header holds the title and the search field, 220 px wide at least (SPEC § 20.5): the choice does not fit beside them in French or Spanish.
  it('draws the choice under the header (SPEC § 4.6), not beside the search field', async () => {
    bridge(shown(true))
    mounted = mount(createElement(HistoryPanel))
    const container = await drawn()
    const choice = `[aria-label="${t('page-text.chercher-dans')}"]`
    expect(container.querySelector(`.lp-filters ${choice}`)).not.toBeNull()
    expect(container.querySelector(`.lp-head ${choice}`)).toBeNull()
  })

  it('opened on words, searches the text of the pages and says the size of the index, with the way to its settings', async () => {
    bridge(shown(true))
    mounted = mount(createElement(HistoryPanel, { find: 'lentille corail' }))
    // The list of the titles answers first, then the search of the text waits its own delay.
    await drawn()
    const container = await drawn()
    expect(calls['searchPageContent']).toHaveBeenCalledWith('lentille corail', 'default', {})
    expect(container.querySelector('mark')?.textContent).toBe('lentilles corail')
    expect(container.textContent).toContain(t('page-text.pied', { index: indexSummary({ pages: 4, bytes: 2_000_000 }) }))
    await click(button(container, t('page-text.reglages-de-l-index')))
    expect(calls['openOverlay']).toHaveBeenCalledWith({ panel: 'settings', pane: 'protection', anchor: 'pageindex' })
  })
})

describe('the command bar', () => {
  const ask = async (snapshot: UiSnapshot, words: string): Promise<HTMLElement> => {
    bridge(snapshot)
    mounted = mount(createElement(CommandBar, { mode: 'current', initial: '' }))
    await settle()
    type(mounted.container.querySelector<HTMLInputElement>('input[role="combobox"]')!, words)
    return drawn()
  }

  it('lists the pages found by their text, then « Tout l’historique », which opens the panel on the same words', async () => {
    const container = await ask(shown(true), 'lentille')
    expect(container.textContent).toContain(t('page-text.dans-le-texte'))
    expect(container.textContent).toContain(t('page-text.sur-ce-mac'))
    expect(container.querySelector('li[role="option"] mark')?.textContent).toBe('lentilles corail')
    const all = [...container.querySelectorAll<HTMLElement>('li[role="option"]')].find((li) => li.textContent?.includes(t('page-text.tout-l-historique')))!
    all.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
    expect(calls['openOverlay']).toHaveBeenCalledWith({ panel: 'history', find: 'lentille' })
  })

  it('drops a page forgotten with ⇧⌫ from the lines found by their text', async () => {
    const container = await ask(shown(true), 'lentille')
    const input = container.querySelector<HTMLInputElement>('input[role="combobox"]')!
    const lines = [...container.querySelectorAll('li[role="option"]')]
    const down = lines.findIndex((li) => li.querySelector('mark')) - lines.findIndex((li) => li.classList.contains('selected'))
    for (let i = 0; i < down; i++) act(() => void input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })))
    act(() => void input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', shiftKey: true, bubbles: true, cancelable: true })))
    await drawn(20)
    expect(calls['forgetHistory']).toHaveBeenCalledWith(MATCH.url, 'default', true)
    expect(container.querySelector('li[role="option"] mark')).toBeNull()
  })

  it('does not ask with the index off, under three letters, or in a private window', async () => {
    for (const [snapshot, words] of [[shown(false), 'lentille'], [shown(true), 'le'], [shown(true, { private: true }), 'lentille']] as const) {
      await ask(snapshot, words)
      expect(calls['searchPageContent'], words).not.toHaveBeenCalled()
      mounted?.unmount()
      mounted = null
    }
  })
})

describe('the settings', () => {
  it('asks before erasing, with the number of pages, « Annuler » holding the focus', async () => {
    const snapshot = shown(true)
    bridge(snapshot)
    mounted = mount(createElement(PageIndexSettings, { snapshot, update: vi.fn() }))
    const container = await drawn(10)
    await click(button(container, t('page-text.effacer-l-index')))
    expect(container.textContent).toContain(tp('page-text.confirmer-effacement', 4))
    expect(document.activeElement?.textContent).toBe(t('cmd.annuler'))
    expect(calls['clearPageIndex']).not.toHaveBeenCalled()
    await click(button(container, t('page-text.effacer')))
    expect(calls['clearPageIndex']).toHaveBeenCalled()
  })

  it('takes the question back with Escape, which does not reach the window, and erases nothing', async () => {
    const snapshot = shown(true)
    bridge(snapshot)
    mounted = mount(createElement(PageIndexSettings, { snapshot, update: vi.fn() }))
    const container = await drawn(10)
    await click(button(container, t('page-text.effacer-l-index')))
    const outside = vi.fn()
    document.addEventListener('keydown', outside)
    act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    document.removeEventListener('keydown', outside)
    expect(container.textContent).not.toContain(tp('page-text.confirmer-effacement', 4))
    expect(calls['clearPageIndex']).not.toHaveBeenCalled()
    expect(outside).not.toHaveBeenCalled()
  })

  it('cannot erase an empty index', async () => {
    const snapshot = shown(false)
    bridge(snapshot)
    calls['pageIndexStats']!.mockResolvedValue({ pages: 0, bytes: 0 })
    mounted = mount(createElement(PageIndexSettings, { snapshot, update: vi.fn() }))
    const container = await drawn(10)
    expect(button(container, t('page-text.effacer-l-index')).disabled).toBe(true)
  })
})

describe('« Nouveautés » of the version that brings it', () => {
  const sheet = (version: string, fromUpdate = true): WhatsNewSheet => ({ version, fromUpdate, sections: [] }) as unknown as WhatsNewSheet
  const offered = async (one: WhatsNewSheet): Promise<boolean> => {
    bridge(shown(false))
    mounted?.unmount()
    mounted = mount(createElement(WhatsNewView, { sheet: one, onClose: vi.fn(), onNever: vi.fn(), pageText: { on: false, set: vi.fn() } }))
    return (await drawn(10)).querySelector('.news-offer') !== null
  }

  it('offers the switch to who updated to it, and to nobody else', async () => {
    expect(await offered(sheet(PAGE_TEXT_NEWS_VERSION))).toBe(true)
    expect(await offered(sheet(PAGE_TEXT_NEWS_VERSION, false))).toBe(false)
    expect(await offered(sheet('1.1.23'))).toBe(false)
  })
})
