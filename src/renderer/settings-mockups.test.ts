// @vitest-environment happy-dom
// What the mock-ups Q07 to Q12 of the Settings decide about behaviour (not only about looks): a row that says its state, a shortcut drawn as keys, several
// keywords for one search, a section of its own, a legend that filters.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { button, click, installBridge, mount, settle, type, type Mounted } from './dom.test-support'
import { SettingsView } from './SettingsWindow'

let mounted: Mounted | null = null

async function openPage(hash: string, settings: Partial<Settings> = {}): Promise<{ page: HTMLElement; dispatch: ReturnType<typeof vi.fn> }> {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const snapshot = { state: { ...state, settings: { ...state.settings, ...settings } }, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
  const dispatch = vi.fn(async () => undefined)
  installBridge({ dispatch, aboutVersion: async () => '1.1.29' })
  location.hash = hash
  await new Promise((resolve) => setTimeout(resolve, 0))
  mounted = mount(createElement(SettingsView, { snapshot, initialQuery: '' }))
  await settle()
  return { page: mounted.container.querySelector('main') as HTMLElement, dispatch }
}

const row = (page: Element, key: string): Element => page.querySelector(`[data-setting="${key}"]`)!
const hintOf = (page: Element, key: string): string => row(page, key).querySelector('.pref-hint')?.textContent ?? ''
/** The text with the spaces of French typography as plain spaces. */
const plain = (text: string | null | undefined): string => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')

beforeEach(() => void setLanguage('fr'))
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

describe('Navigation (Q07)', () => {
  it('says what a middle click does now, following its switch', async () => {
    const { page } = await openPage('#navigation', { modifiedClickBackground: true })
    expect(hintOf(page, 'modifiedClickBackground')).toBe(t('settings.active-nouvel-onglet-arriere-plan'))
    mounted!.unmount()
    const off = await openPage('#navigation', { modifiedClickBackground: false })
    expect(hintOf(off.page, 'modifiedClickBackground')).toBe(t('settings.desactive-l-onglet-s-ouvre-au-premier-plan'))
  })

  it('counts the searches, not their keywords, and adds several keywords typed with commas', async () => {
    const siteSearches = [
      { keyword: 'w', name: 'Wikipedia', url: 'https://w.example/?q=%s' },
      { keyword: 'wiki', name: 'Wikipedia', url: 'https://w.example/?q=%s' }
    ]
    const { page } = await openPage('#navigation', { siteSearches })
    expect(page.querySelector('[data-subpage-entry="sitesearches"] .subpage-state')?.textContent).toBe('1 recherche')
    mounted!.unmount()
    const sub = await openPage('#navigation/sitesearches', { siteSearches })
    expect([...sub.page.querySelectorAll('.keyword-chip')].map((chip) => chip.textContent)).toEqual(['w', 'wiki'])
    const [keyword, name, url] = [...sub.page.querySelectorAll<HTMLInputElement>('.pref-form input')]
    type(keyword!, 'yt, you')
    type(name!, 'Vidéos')
    type(url!, 'https://v.example/?q=%s')
    await settle()
    await click(button(sub.page, t('settings.ajouter')))
    expect(sub.dispatch).toHaveBeenLastCalledWith({ type: 'settings/update', patch: { siteSearches: [...siteSearches, { keyword: 'yt', name: 'Vidéos', url: 'https://v.example/?q=%s' }, { keyword: 'you', name: 'Vidéos', url: 'https://v.example/?q=%s' }] } })
  })
})

describe('Téléchargements (Q08)', () => {
  it('gives the list of recent files a section of its own, with its guarantee whole in the row', async () => {
    const { page } = await openPage('#files')
    const section = row(page, 'offerRecentFiles').closest('.pref-section')!
    expect(plain(section.querySelector('.pref-title')?.textContent)).toBe('Quand un site demande un fichier')
    expect(section.querySelectorAll('input[role="switch"]')).toHaveLength(1)
    expect(hintOf(page, 'offerRecentFiles')).toBe(t('download-settings.une-liste-de-vos-derniers-telechargements'))
    // « Nouveau », while the version it came with runs.
    expect(section.querySelector('.pref-new')).not.toBeNull()
  })
})

describe('Clavier et souris (Q10)', () => {
  it('draws the shortcut as keys that a screen reader says in words, and describes the switch with them', async () => {
    const { page } = await openPage('#keyboard')
    const caps = row(page, 'annotateGlobalShortcut').querySelector('.pref-keys')!
    expect([...caps.querySelectorAll('kbd')].map((key) => key.textContent)).toEqual(['⌥', '⌘', 'M'])
    expect(caps.getAttribute('aria-label')).toBe('Option Commande M')
    expect(row(page, 'annotateGlobalShortcut').querySelector('input')!.getAttribute('aria-describedby')!.split(' ')).toContain(caps.id)
    expect([...row(page, 'tabCycleRecent').querySelectorAll('kbd')].map((key) => key.textContent)).toEqual(['⌃', '⇥'])
  })

  it('says in the row of the gestures what the right button does, off and on', async () => {
    const { page } = await openPage('#keyboard', { mouseGestures: false })
    expect(hintOf(page, 'mouseGestures')).toContain(t('web-tools-settings.desactive-le-clic-droit-ouvre-toujours-le'))
    mounted!.unmount()
    const on = await openPage('#keyboard', { mouseGestures: true })
    expect(hintOf(on.page, 'mouseGestures')).toContain(t('web-tools-settings.maintenez-le-bouton-droit-tracez-le-geste'))
    expect(hintOf(on.page, 'mouseGestures')).not.toContain(t('web-tools-settings.desactive-le-clic-droit-ouvre-toujours-le'))
  })
})

describe('Profils (Q11)', () => {
  it('leads from the proxy of a profile to its setting while the proxy is off', async () => {
    const { page } = await openPage('#profiles', { proxyEnabled: false })
    await click(button(page, t('settings-profiles.proxy-reglage-general')))
    expect(location.hash).toContain('protection/network')
  })
})

describe('Fonctions en option (Q12)', () => {
  it('filters by cost, in a group that says so, apart from any sentence', async () => {
    const { page } = await openPage('#features')
    const legend = page.querySelector('.features-costs')!
    expect(legend.getAttribute('role')).toBe('group')
    expect(legend.getAttribute('aria-label')).toBe('Filtrer par coût')
    // Nothing but the name of the group and the filters.
    expect(legend.textContent).toBe(`Filtrer par coût${[...legend.querySelectorAll('button')].map((tag) => tag.textContent).join('')}`)
    const all = page.querySelectorAll('.pref-feature').length
    const timer = [...legend.querySelectorAll('button')].find((tag) => tag.textContent === t('settings.fonctions-cout-timer'))!
    await click(timer)
    expect(timer.getAttribute('aria-pressed')).toBe('true')
    const kept = page.querySelectorAll('.pref-feature').length
    expect(kept).toBeGreaterThan(0)
    expect(kept).toBeLessThan(all)
  })

  it('heads the folded families with « Autres familles » and reads them as « 1 sur 6 »', async () => {
    const { page } = await openPage('#features')
    expect(page.querySelector('.features-others')?.textContent).toBe(t('settings.section-autres-familles'))
    const [first, second] = [...page.querySelectorAll('.feature-fold-count')]
    expect(first!.textContent).toMatch(/activées? sur \d+/)
    expect(second!.textContent).toMatch(/^\d+ sur \d+$/)
  })
})
