// @vitest-environment happy-dom
// « Fonctions en option » as sections that fold (design handoff § 8.4 and § 18.10), in the window mounted in a document: only the first section is open at
// first, what a person opens or closes is kept, a text typed in « Filtrer les fonctions » or a cost tag keeps the lines that answer it and opens the
// sections that have one, and every line says its cost with tags.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { costTagsOf, FEATURES_FOLD_KEY } from '@shared/features-sections'
import { featureById, isFeatureShownOn } from '@shared/features'
import { setLanguage, t, tp } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { defaultSettings, type Settings } from '@shared/model'
import { CATALOGUE_FEATURES, FEATURE_THEMES } from '@shared/settings-catalog'
import { createInitialState } from '@shared/sidebar'
import { click, installBridge, mount, settle, type, type Mounted } from './dom.test-support'
import { SettingsView } from './SettingsWindow'

let mounted: Mounted | null = null

const ON: Partial<Settings> = { notes: true, tabTree: true, qrCode: true }

const snapshotWith = (patch: Partial<Settings>): UiSnapshot => {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  return { state: { ...state, settings: { ...state.settings, ...patch } }, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
}

async function open(hash = '#features', query = ''): Promise<HTMLElement> {
  location.hash = hash
  await new Promise((resolve) => setTimeout(resolve, 0))
  mounted = mount(createElement(SettingsView, { snapshot: snapshotWith(ON), initialQuery: query }))
  await settle()
  return mounted.container
}

const sections = (window: HTMLElement) => [...window.querySelectorAll<HTMLDetailsElement>('main details.feature-fold')]
const isOpen = (window: HTMLElement) => sections(window).map((section) => section.open)
const headOf = (section: HTMLElement) => section.querySelector<HTMLElement>('summary')!
const field = (window: HTMLElement) => window.querySelector<HTMLInputElement>('main .features-tools input[type="search"]')!
const chip = (window: HTMLElement, label: string) => [...window.querySelectorAll<HTMLButtonElement>('main .features-cost')].find((one) => one.textContent === label)!
/** The features whose line a section draws, from the markers of its rows. */
const keysIn = (section: HTMLElement) => [...section.querySelectorAll<HTMLElement>('.pref-row[data-setting]')].map((row) => row.dataset['setting']!)

/** The first theme that is not the first one drawn and has a feature that is off: a section closed at first. */
const later = FEATURE_THEMES[1]!
const laterFeature = featureById(later.features.find((id) => CATALOGUE_FEATURES.includes(id))!)

beforeEach(() => {
  setLanguage('fr')
  installBridge({})
  window.localStorage.clear()
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
})

// Each of these walks the whole tree or mounts the whole window: past the default 5 s on a loaded macOS runner.
vi.setConfig({ testTimeout: 30_000 })

describe('the sections of « Fonctions en option »', () => {
  it('leave only the first one open at first, each saying how many of its features are on', async () => {
    const window = await open()
    const drawn = sections(window)
    expect(drawn.length).toBeGreaterThan(2)
    expect(isOpen(window)).toEqual(drawn.map((_, index) => index === 0))
    for (const section of drawn) {
      const theme = FEATURE_THEMES.find((one) => one.id === section.dataset['theme'])!
      const listed = theme.features.filter((id) => CATALOGUE_FEATURES.includes(id))
      const on = listed.filter((id) => isFeatureShownOn({ ...defaultSettings(), ...ON } as Settings, id)).length
      // An open section says « 4 allumées sur 8 », a folded one is a row with « 1 sur 6 » (mock-up Q12).
      const count = section === drawn[0] ? tp('settings.fonctions-section-allumees', on, { all: listed.length }) : t('settings.fonctions-section-sur', { count: on, all: listed.length })
      expect(section.querySelector('.feature-fold-count')?.textContent, theme.id).toBe(count)
      expect(section.querySelector('summary h3')?.textContent, theme.id).toBe(t(theme.title))
    }
  })

  it('open and close at a click on their header, and keep what was done for the next time', async () => {
    const window = await open()
    await click(headOf(sections(window)[1]!))
    await click(headOf(sections(window)[0]!))
    expect(isOpen(window).slice(0, 2)).toEqual([false, true])
    expect(JSON.parse(window.ownerDocument.defaultView!.localStorage.getItem(FEATURES_FOLD_KEY)!)).toEqual({ [FEATURE_THEMES[0]!.id]: false, [FEATURE_THEMES[1]!.id]: true })
    // The window opened again reads it.
    mounted!.unmount()
    const again = await open()
    expect(isOpen(again).slice(0, 2)).toEqual([false, true])
  })

  it('start again at their default when what was kept is not readable', async () => {
    window.localStorage.setItem(FEATURES_FOLD_KEY, '{nope')
    const drawn = await open()
    expect(isOpen(drawn)).toEqual(sections(drawn).map((_, index) => index === 0))
  })

  it('say the cost of every line with tags, and say once that a feature that is off costs nothing', async () => {
    const drawn = await open()
    // The sentence is under the title of the page, once (SPEC § 19.12): no second note, no repeat in a line.
    expect(drawn.querySelector('main .features-off-note')).toBeNull()
    expect(drawn.textContent!.split(t('settings.fonctions-coupee-ne-coute-rien')).length - 1).toBe(1)
    expect(drawn.querySelectorAll('main .pref-cost').length).toBe(CATALOGUE_FEATURES.length)
    const row = drawn.querySelector(`main .pref-row[data-setting~="${laterFeature.key}"]`)!
    expect([...row.querySelectorAll('.pref-cost li')].map((tag) => tag.textContent)).toEqual(costTagsOf(laterFeature).map((tag) => t(`settings.fonctions-cout-${tag}`)))
    expect(drawn.textContent).not.toContain('Coupée : rien.')
  })
})

describe('« Filtrer les fonctions »', () => {
  it('keeps the lines that hold the words typed, opens the sections that have one and leaves out the others', async () => {
    const window = await open()
    expect(isOpen(window)[1]).toBe(false)
    type(field(window), laterFeature.label)
    await settle()
    const drawn = sections(window)
    // The section of the line is open though it was closed, and the line is there.
    expect(drawn.map((section) => section.dataset['theme'])).toContain(later.id)
    expect(drawn.every((section) => section.open)).toBe(true)
    expect(drawn.flatMap(keysIn)).toContain(laterFeature.key)
    // Every section that is drawn has a line left.
    expect(drawn.every((section) => keysIn(section).length > 0)).toBe(true)
    expect(drawn.length).toBeLessThan(FEATURE_THEMES.length)
  })

  it('does not fold a section while the lines are filtered, nor keep it as opened', async () => {
    const window = await open()
    type(field(window), laterFeature.label)
    await settle()
    const section = sections(window).find((one) => one.dataset['theme'] === later.id)!
    // A browser folds the section only once the click has passed every listener and none refused it (the activation of the summary). The test DOM
    // folds it as the click bubbles through the section, before React's listener on the root can refuse it: what is read is the refusal itself.
    const press = new MouseEvent('click', { bubbles: true, cancelable: true })
    await act(async () => void headOf(section).dispatchEvent(press))
    expect(press.defaultPrevented).toBe(true)
    expect(window.ownerDocument.defaultView!.localStorage.getItem(FEATURES_FOLD_KEY)).toBeNull()
    // Cleared, the sections are as they were: only the first is open.
    type(field(window), '')
    await settle()
    expect(isOpen(window)).toEqual(sections(window).map((_, index) => index === 0))
  })

  it('says that nothing matches, and gives the lines back when the text is cleared', async () => {
    const window = await open()
    type(field(window), 'zzzzqqqq')
    await settle()
    expect(sections(window)).toEqual([])
    expect(window.querySelector('main .features-none')?.textContent).toBe(t('settings.fonctions-aucune'))
    type(field(window), '')
    await settle()
    expect(window.querySelector('main .features-none')).toBeNull()
    expect(sections(window).length).toBeGreaterThan(2)
  })

  it('is not drawn in a search, which finds every row', async () => {
    const window = await open('#features', 'notes')
    expect(window.querySelector('main .features-tools')).toBeNull()
    expect(window.querySelector('main .features-costs')).toBeNull()
  })
})

describe('the cost tags that filter', () => {
  it('keep the lines that carry the tag pressed, and give them all back when it is pressed again', async () => {
    const window = await open()
    const network = chip(window, t('settings.fonctions-cout-network'))
    expect(network.getAttribute('aria-pressed')).toBe('false')
    await click(network)
    expect(network.getAttribute('aria-pressed')).toBe('true')
    const keys = sections(window).flatMap(keysIn)
    const expected = CATALOGUE_FEATURES.filter((id) => costTagsOf(featureById(id)).includes('network')).map((id) => featureById(id).key)
    expect(expected.length).toBeGreaterThan(0)
    expect(keys.filter((key) => CATALOGUE_FEATURES.some((id) => featureById(id).key === key)).sort()).toEqual([...expected].sort())
    expect(sections(window).every((section) => section.open)).toBe(true)
    await click(network)
    expect(network.getAttribute('aria-pressed')).toBe('false')
    expect(sections(window).flatMap(keysIn).length).toBeGreaterThan(expected.length)
  })

  it('go back with the filter when the window goes to another page and back', async () => {
    const window = await open()
    await click(chip(window, t('settings.fonctions-cout-network')))
    location.hash = '#tabs'
    await settle(() => void globalThis.dispatchEvent(new HashChangeEvent('hashchange')))
    location.hash = '#features'
    await settle(() => void globalThis.dispatchEvent(new HashChangeEvent('hashchange')))
    expect(chip(window, t('settings.fonctions-cout-network')).getAttribute('aria-pressed')).toBe('false')
    expect(field(window).value).toBe('')
  })
})
