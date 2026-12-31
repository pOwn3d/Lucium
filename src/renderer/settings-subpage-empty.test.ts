// @vitest-environment happy-dom
// A subpage whose function is off used to show its title and nothing else: every one of them now says what is missing and offers the way to start.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { createInitialState, type Action } from '@shared/sidebar'
import { click, installBridge, mount, type Mounted } from './dom.test-support'
import { SettingsView } from './SettingsWindow'
import uiCss from './ui/ui.css?raw'

let mounted: Mounted | null = null
let dispatch: ReturnType<typeof vi.fn<(action: Action) => Promise<void>>>

const OFF: Partial<Settings> = { tabContainers: false, containers: [], focusMode: false, pageWatch: false, userScripts: false, mouseGestures: false, vimKeys: false, lockEnabled: false }

async function open(hash: string, patch: Partial<Settings> = {}, query = ''): Promise<HTMLElement> {
  location.hash = hash
  await new Promise((resolve) => setTimeout(resolve, 0))
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const snapshot = { state: { ...state, settings: { ...state.settings, ...OFF, ...patch } }, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
  mounted = mount(createElement(SettingsView, { snapshot, initialQuery: query }))
  return mounted.container
}

const empty = (window: HTMLElement) => window.querySelector<HTMLElement>('main .subpage-content .lu-empty')
const actions = (window: HTMLElement) => [...empty(window)!.querySelectorAll('button')]

beforeEach(() => {
  setLanguage('fr')
  dispatch = vi.fn(async () => undefined)
  installBridge({ dispatch })
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
})

vi.setConfig({ testTimeout: 30_000 })

describe('a subpage whose function is off', () => {
  it.each([
    ['#features/containers', { tabContainers: true }],
    ['#features/focus', { focusMode: true }],
    ['#features/pagewatches', { pageWatch: true }],
    ['#features/userscripts', { userScripts: true }],
    ['#keyboard/gestureshapes', { mouseGestures: true }]
  ] as const)('%s says so and turns it on', async (hash, patch) => {
    const window = await open(hash)
    expect(empty(window)?.querySelector('h3')?.textContent).toBeTruthy()
    expect(actions(window)).toHaveLength(1)
    await click(actions(window)[0]!)
    expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch })
  })

  it('offers both functions the excluded sites serve', async () => {
    const window = await open('#keyboard/siteexclusions')
    expect(actions(window).map((b) => b.textContent)).toEqual([t('settings.empty-gestures-action'), t('settings.empty-siteexclusions-vim')])
    await click(actions(window)[1]!)
    expect(dispatch).toHaveBeenCalledWith({ type: 'settings/update', patch: { vimKeys: true } })
  })

  it('draws the two ways to start as wide as each other', async () => {
    const window = await open('#keyboard/siteexclusions')
    const box = window.querySelector('main .lu-empty .lu-empty-actions')
    expect([...(box?.children ?? [])]).toEqual(actions(window))
    // The items of a grid of one column stretch to its width, which is the one of the widest.
    expect(uiCss).toMatch(/\.lu-empty-actions \{ display: grid; gap: [^;]+; \}/)
  })

  const sites = (window: HTMLElement) => [...window.querySelectorAll<HTMLElement>('main .subpage-content .lu-empty')]

  it.each([
    ['mouseGestures', 'settings.no-site-gestures-text'],
    ['vimKeys', 'settings.no-site-vim-text']
  ] as const)('draws the board’s empty list under the field when %s is on with no site', async (feature, text) => {
    const window = await open('#keyboard/siteexclusions', { [feature]: true })
    expect(sites(window).map((one) => [one.querySelector('h3')!.textContent, one.querySelector('p')!.textContent])).toEqual([[t('settings.no-site-title'), t(text)]])
    const field = window.querySelector<HTMLInputElement>('main .subpage-content input.field')!
    expect(field.placeholder).toBe(t('settings.site-or-subdomains'))
    expect(field.compareDocumentPosition(sites(window)[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(window.querySelector('main .subpage-content')!.textContent).not.toContain(t('settings.aucun-site'))
  })

  it('draws no empty list once a site is in it', async () => {
    const window = await open('#keyboard/siteexclusions', { mouseGestures: true, vimKeys: true, mouseGestureExcludedHosts: ['exemple.org'], vimKeysExcludedHosts: ['exemple.org'] })
    expect(sites(window)).toEqual([])
  })

  it('leads from the options of the lock to the row that chooses its phrase', async () => {
    const window = await open('#protection/lockoptions')
    expect(actions(window).map((b) => b.textContent)).toEqual([t('lock-settings.choisir-une-phrase')])
    await act(async () => void actions(window)[0]!.click())
    expect(location.hash).toBe('#protection/lock')
  })

  it('draws nothing of the kind once the function is on, nor in a search', async () => {
    expect(empty(await open('#features/focus', { focusMode: true }))).toBeNull()
    mounted!.unmount()
    const window = await open('#features', {}, 'concentration')
    expect(window.querySelector('.lu-empty')).toBeNull()
  })
})

describe('what the pages of the Settings leave behind « i », and what stands first', () => {
  it('keeps the syntax of the filters behind « i » of the custom lists, never as a line of the page', async () => {
    const window = await open('#protection/filterlists', { customFilterListsEnabled: true })
    const syntax = [...window.querySelectorAll('main *')].filter((node) => node.children.length === 0 && node.textContent?.includes('##+js(…)'))
    expect(syntax).toHaveLength(1)
    expect(syntax[0]!.closest('.pref-more-text')?.hasAttribute('hidden')).toBe(true)
  })

  it('titles the sites kept awake the same whatever the switch says, with the switch above the list', async () => {
    for (const sleepExcludedKeepAll of [false, true]) {
      const window = await open('#tabs/awake', { sleepExcludedKeepAll, sleepExcludedHosts: ['exemple.org'] })
      const group = window.querySelector('main [data-setting="sleepExcludedKeepAll"]')!.closest('.pref-section')!
      expect(window.querySelector('#pane-heading')?.textContent).toBe(t('settings.sub-awake'))
      expect(group.querySelector('h3')).toBeNull()
      expect(group.textContent).toContain(t('settings.sites-gardes-eveilles-note'))
      const all = [...group.querySelectorAll('*')]
      expect(all.indexOf(group.querySelector('[data-setting="sleepExcludedKeepAll"]')!)).toBeLessThan(all.indexOf(group.querySelector('code')!))
      expect(group.querySelector('.pref-note')).toBeNull()
      mounted!.unmount()
      mounted = null
    }
  })

  it('says in one plain phrase what « every site » clears', async () => {
    expect(t('site-privacy-settings.les-cookies-et-le-stockage-de-tous-les-sites')).not.toContain('même listés')
  })
})

describe('a subpage with nothing in it', () => {
  it('says once that no permission is remembered, and keeps the field that adds an autoplay', async () => {
    const window = await open('#protection/permissions')
    expect(window.querySelectorAll('main .lu-empty')).toHaveLength(1)
    expect(window.textContent).toContain(t('settings.aucune-autorisation-titre'))
    // The empty list has its title, and the field stands in the card of autoplay, under the choice for every site.
    const titled = (title: string) => [...window.querySelectorAll('main .pref-section')].find((section) => section.querySelector('h3 .pref-title')?.textContent === title)
    expect(titled(t('settings.sub-permissions'))?.querySelector('.lu-empty')).toBeTruthy()
    const autoplay = titled(t('site-privacy-settings.lecture-automatique'))
    expect(autoplay?.textContent).toContain(t('site-privacy-settings.ajouter-lecture-automatique'))
    expect(autoplay?.querySelector(`input[aria-label="${t('site-privacy-settings.site-a-regler')}"]`)).toBeTruthy()
    expect(window.querySelectorAll(`main input[aria-label="${t('site-privacy-settings.site-a-regler')}"]`)).toHaveLength(1)
    expect(window.textContent).not.toContain(t('site-privacy-settings.aucun-site-au-son-coupe'))
  })

  it('keeps the three lists as soon as one holds a site', async () => {
    const window = await open('#protection/permissions', { siteMuted: ['exemple.org'] })
    expect(window.querySelector('main .lu-empty')).toBeNull()
    expect(window.textContent).toContain('exemple.org')
    expect(window.textContent).toContain(t('site-privacy-settings.aucun-site-n-a-de-reglage-propre'))
    expect(window.querySelectorAll(`main input[aria-label="${t('site-privacy-settings.site-a-regler')}"]`)).toHaveLength(1)
  })

  it('shows the watching of pages, on with no page, as a whole empty page', async () => {
    const window = await open('#features/pagewatches', { pageWatch: true })
    expect(window.querySelector('main .lu-empty')!.textContent).toContain(t('settings.aucune-page-surveillee-titre'))
  })
})
