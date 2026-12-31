// The popover of « Traduction de la page » (TranslatePopover.tsx; the button that hung it left the bar for the site panel), and the lists of Réglages › Traduction
// locale (TranslateSettings.tsx `AutoTranslateLists`): the states the button shows (offered, under way, translated), what the popover offers and asks the
// main process, where nothing is written (a private window or tab), and how an entry of a list is removed. Drawn without a window.

import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import type { Settings, SidebarState, TabRuntime } from '@shared/model'
import { elementsOf, type Element } from './render.test-support'

const calls = vi.hoisted(() => ({ translate: [] as unknown[], overlay: [] as unknown[], answer: null as unknown, snapshot: null as unknown }))
vi.mock('./api', () => ({
  api: () => ({
    translate: (request: unknown) => (calls.translate.push(request), calls.answer instanceof Error ? Promise.reject(calls.answer) : Promise.resolve(calls.answer)),
    openOverlay: (request: unknown) => void calls.overlay.push(request)
  }),
  useSnapshot: () => calls.snapshot
}))

const { TranslatePopover, popoverModel } = await import('./TranslatePopover')
const { AutoTranslateLists } = await import('./TranslateSettings')

beforeEach(() => {
  setLanguage('fr')
  calls.translate = []
  calls.overlay = []
  calls.answer = { state: 'translated', message: '' }
})
afterEach(() => {
  setLanguage('fr')
  vi.restoreAllMocks()
})

const ENTRY: TabRuntime = { loading: false, audible: false, muted: false, awake: true }

/** The snapshot of a window whose tab on screen is at `url`, with this runtime and these settings. */
function snapshotWith(over: { url?: string; runtime?: Partial<TabRuntime>; settings?: Partial<Settings>; privateWindow?: boolean; privateTab?: boolean } = {}): UiSnapshot {
  const base = createInitialState({ now: 1, newId: ((n) => () => `id${++n}`)(0) })
  const space = base.spaces[0]!.id
  const tab = { id: 't1', spaceId: space, url: over.url ?? 'https://www.news.example/story', title: 'Story', pinned: false, createdAt: 1, lastActiveAt: 1, ...(over.privateTab ? { private: true } : {}) }
  const state: SidebarState = { ...base, tabs: [tab], activeTabBySpace: { [space]: tab.id }, settings: { ...base.settings, translateLocal: true, ...over.settings } }
  return { state, runtime: { tabs: { t1: { ...ENTRY, pageLanguage: 'en', ...over.runtime } }, canGoBack: false, canGoForward: false }, ...(over.privateWindow ? { private: true } : {}) } as unknown as UiSnapshot
}

const markup = (element: ReactElement): string => renderToStaticMarkup(element)

describe('what the popover offers', () => {
  it('for a page in another language: « Page en anglais », « Traduire », the two switches as the settings say, the other languages', () => {
    const model = popoverModel(snapshotWith({ settings: { translateAlways: ['en'], translateNeverSites: [] } }))
    expect(model.sentence).toBe('Page en anglais')
    expect(model.primary).toEqual({ label: 'Traduire', request: { action: 'quick' } })
    expect(model.always).toEqual({ label: 'Toujours traduire l’anglais', checked: true })
    expect(model.never).toEqual({ checked: false, host: 'news.example' })
    expect(model.others).not.toContain('en')
    expect(model.others).toContain('fr')
    expect(popoverModel(snapshotWith({ settings: { translateNeverSites: ['news.example'] } })).never?.checked).toBe(true)
  })

  it('for a translated page: « Traduit de l’anglais vers le français », « Afficher l’original », and other languages than those two', () => {
    const model = popoverModel(snapshotWith({ runtime: { translation: { state: 'translated', from: 'en', to: 'fr' } } }))
    expect(model.sentence).toBe('Traduit de l’anglais vers le français')
    expect(model.primary).toEqual({ label: 'Voir l’original', request: { action: 'restore' } })
    expect(model.others).not.toContain('en')
    expect(model.others).not.toContain('fr')
    expect(popoverModel(snapshotWith({ runtime: { translation: { state: 'working', from: 'en', to: 'fr' } } })).primary).toEqual({ label: 'Arrêter', request: { action: 'restore' } })
  })

  it('heads a translated page with its state: « Traduit en français », from which language and where', () => {
    const translated = popoverModel(snapshotWith({ runtime: { translation: { state: 'translated', from: 'en', to: 'fr' } } }))
    expect(translated.heading).toEqual({ title: 'Traduit en français', detail: 'depuis l’anglais · sur ce Mac' })
    expect(translated.primary?.label).toBe('Voir l’original')
    expect(popoverModel(snapshotWith()).heading).toBeUndefined()
  })

  it('has no switch in a private window, nor on a private tab: nothing of them is written down', () => {
    for (const where of [{ privateWindow: true }, { privateTab: true }]) {
      const model = popoverModel(snapshotWith(where))
      expect(model.primary?.label, JSON.stringify(where)).toBe('Traduire')
      expect(model.always, JSON.stringify(where)).toBeUndefined()
      expect(model.never, JSON.stringify(where)).toBeUndefined()
    }
  })

  it('says so when nothing is offered, and not when a page has an offer', () => {
    const text = 'Aucune traduction proposée pour cette page.'
    calls.snapshot = snapshotWith({ runtime: { pageLanguage: 'fr' } })
    expect(markup(createElement(TranslatePopover, { anchor: { x: 0, y: 0, width: 1, height: 1 } }))).toContain(text)
    calls.snapshot = snapshotWith()
    expect(markup(createElement(TranslatePopover, { anchor: { x: 0, y: 0, width: 1, height: 1 } }))).not.toContain(text)
  })

  it('offers nothing for a page in the target language, a PDF, or with the function off', () => {
    for (const over of [{ runtime: { pageLanguage: 'fr' } }, { url: 'https://www.news.example/report.pdf' }, { settings: { translateLocal: false } }]) {
      expect(popoverModel(snapshotWith(over)), JSON.stringify(over)).toMatchObject({ offer: null, primary: null, others: [] })
    }
  })
})

describe('the popover’s actions', () => {
  const ANCHOR = { x: 900, y: 8, width: 32, height: 24 }
  const drawn = (snapshot: UiSnapshot): Element[] => {
    calls.snapshot = snapshot
    return elementsOf(createElement(TranslatePopover, { anchor: ANCHOR }))
  }
  const byClass = (elements: Element[], name: string) => elements.find((element) => String(element.props['className'] ?? '').split(' ').includes(name))!

  it('is a dialog named by its sentence, its main button first to take the focus', () => {
    const html = (() => {
      calls.snapshot = snapshotWith()
      return markup(createElement(TranslatePopover, { anchor: ANCHOR }))
    })()
    expect(html).toMatch(/role="dialog" aria-modal="true" aria-labelledby="([^"]+)"[\s\S]*<h2 id="\1">Page en anglais<\/h2>/)
    expect(html).toMatch(/class="tk-btn primary tp-main" data-autofocus="true"/)
    expect(html).toContain('Plus d’options…')
  })

  it('asks the main process: one click, the original, the two switches, another language; and opens the full panel', async () => {
    const elements = drawn(snapshotWith())
    ;(byClass(elements, 'tp-main').props['onClick'] as () => void)()
    const switches = elements.filter((element) => element.props['role'] === 'switch')
    ;(switches[0]!.props['onChange'] as (event: unknown) => void)({ target: { checked: true } })
    ;(switches[1]!.props['onChange'] as (event: unknown) => void)({ target: { checked: true } })
    const other = byClass(elements, 'tp-other')
    expect((other.props['entries'] as Array<{ id: string }>).map((entry) => entry.id)).toContain('de')
    ;(other.props['onChoose'] as (id: string) => void)('de')
    ;(byClass(elements, 'tp-more').props['onClick'] as () => void)()
    expect(calls.translate).toEqual([{ action: 'quick' }, { action: 'always', language: 'en', on: true }, { action: 'never-site', on: true }, { action: 'quick', to: 'de' }])
    expect(calls.overlay).toEqual([{ panel: 'translate' }])
    const translated = drawn(snapshotWith({ runtime: { translation: { state: 'translated', from: 'en', to: 'fr' } } }))
    ;(byClass(translated, 'tp-main').props['onClick'] as () => void)()
    expect(calls.translate.at(-1)).toEqual({ action: 'restore' })
  })

  it('says a request that failed, and logs it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    calls.answer = new Error('channel closed')
    const elements = drawn(snapshotWith())
    ;(byClass(elements, 'tp-main').props['onClick'] as () => void)()
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith('[translate] a request of the popover failed:', 'channel closed'))
  })
})

describe('the lists of Réglages › Traduction locale', () => {
  it('are two groups, each saying when it is empty', () => {
    const groups = (translateAlways: string[], translateNeverSites: string[]): string[] =>
      markup(createElement(AutoTranslateLists, { settings: { translateAlways, translateNeverSites }, update: () => undefined })).split('<section').slice(1)
    const [languages, sites] = groups([], [])
    expect(languages).toContain('Langues toujours traduites')
    expect(languages).toContain('Aucune langue.')
    expect(sites).toContain('Sites jamais traduits')
    expect(sites).toContain('Aucun site.')
    // One list filled leaves the other to say that it is empty.
    expect(groups(['en'], [])[0]).not.toContain('Aucune langue.')
    expect(groups(['en'], [])[1]).toContain('Aucun site.')
    expect(groups([], ['news.example'])[0]).toContain('Aucune langue.')
    expect(groups([], ['news.example'])[1]).not.toContain('Aucun site.')
  })

  it('list each language and each site with « Retirer », which takes that one out', () => {
    const patches: unknown[] = []
    const elements = elementsOf(createElement(AutoTranslateLists, { settings: { translateAlways: ['en', 'de'], translateNeverSites: ['news.example', 'other.example'] }, update: (patch) => void patches.push(patch) }))
    const removers = elements.filter((element) => element.props['className'] === 'link-button remove')
    expect(removers.map((element) => element.props['aria-label'])).toEqual(['Retirer Toujours traduire l’anglais', 'Retirer Toujours traduire l’allemand', 'Retirer news.example', 'Retirer other.example'])
    ;(removers[0]!.props['onClick'] as () => void)()
    ;(removers[3]!.props['onClick'] as () => void)()
    expect(patches).toEqual([{ translateAlways: ['de'] }, { translateNeverSites: ['news.example'] }])
    const html = markup(createElement(AutoTranslateLists, { settings: { translateAlways: ['en'], translateNeverSites: ['news.example'] }, update: () => undefined }))
    expect(html).toContain('Toujours traduire l’anglais')
    expect(html).toContain('Ne jamais traduire news.example')
  })
})
