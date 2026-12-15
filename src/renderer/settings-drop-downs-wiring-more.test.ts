// @vitest-environment happy-dom
// The drop-downs of ui/Select.tsx (§ 8.3) that took the place of the native menus in the second half of the panes of the Settings (the privacy and the
// network, the search, the sites, the tabs, the translation, the gestures, the pages watched): what each one offers, and what it writes when an entry is
// chosen. The native menu handed the writer a string; the drop-down hands it the typed value, so a number must still reach the settings as a number, and
// the entries that are no setting of their own (« Personnalisé », « Par défaut ») must still act as they did.

import { createElement, type ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTOPLAY_LABELS } from '@shared/autoplay'
import { DOH_CUSTOM, DOH_MODES, DOH_MODE_LABELS, DOH_PROVIDERS, DOH_SYSTEM } from '@shared/dns'
import { GESTURES, GESTURE_ACTIONS, gestureChoiceLabel, gestureShapeLabel } from '@shared/gestures'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { SEARCH_ENGINES, type PageWatch, type Settings } from '@shared/model'
import { createInitialState, type Action } from '@shared/sidebar'
import { NetworkSettings } from './PrivacyExtraSettings'
import { CommandBarSettings, SearchSettings } from './SearchSettings'
import { AutoplaySettings, SiteAutoplayList } from './SitePrivacySettings'
import { SleepSettings, TabsSettings } from './TabsSettings'
import { TranslateSettings } from './TranslateSettings'
import { MouseGesturesSettings, PageWatchesSettings } from './WebToolsSettings'
import { button, choose, click, dropDownIn, installBridge, mount, type, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
let dispatch: ReturnType<typeof vi.fn<(action: Action) => Promise<void>>>
let update: ReturnType<typeof vi.fn<(patch: Partial<Settings>) => void>>

const snapshotWith = (settings: Partial<Settings> = {}): UiSnapshot => {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  return { state: { ...state, settings: { ...state.settings, ...settings } }, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
}

/** Draws a pane and answers its container. */
function draw(element: ReactElement): HTMLElement {
  mounted = mount(element)
  return mounted.container
}

/** What a drop-down offers, as « value:label », its chosen entry marked with a star. */
function offered(container: Element, label: string): string[] {
  const control = dropDownIn(container, label)
  const list = container.ownerDocument.getElementById(control.getAttribute('aria-controls') ?? '')!
  return [...list.querySelectorAll<HTMLElement>('[role="option"]')].map((option) => `${option.dataset['value']}:${option.querySelector('.lu-menu-label')?.textContent}${option.getAttribute('aria-selected') === 'true' ? '*' : ''}`)
}

beforeEach(() => {
  setLanguage('fr')
  dispatch = vi.fn(async () => undefined)
  update = vi.fn()
  installBridge({ dispatch })
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

describe('the encrypted DNS', () => {
  const pane = (patch: Partial<Settings> = {}): HTMLElement => draw(createElement(NetworkSettings, { snapshot: snapshotWith({ dohCustom: true, ...patch }), update }))

  it('offers the modes in the order of the list, and writes the one chosen as its word', async () => {
    const label = t('privacy-extra-settings.mode-du-dns-chiffre')
    const container = pane({ dohMode: 'automatic' })
    expect(offered(container, label)).toEqual(DOH_MODES.map((mode) => `${mode}:${DOH_MODE_LABELS[mode]}${mode === 'automatic' ? '*' : ''}`))
    await choose(container, label, 'secure')
    expect(update).toHaveBeenLastCalledWith({ dohMode: 'secure' })
  })

  it('offers the network’s own server first, the providers, then « Autre adresse », and writes the id of the one chosen', async () => {
    const label = t('privacy-extra-settings.serveur-dns-chiffre')
    const container = pane({ dohMode: 'secure', dohProvider: DOH_SYSTEM })
    const entries = offered(container, label)
    expect(entries[0]).toBe(`${DOH_SYSTEM}:${t('privacy-extra-settings.celui-du-reseau-aucun')}*`)
    expect(entries.slice(1, -1)).toEqual(DOH_PROVIDERS.map((provider) => `${provider.id}:${provider.name}`))
    expect(entries.at(-1)).toBe(`${DOH_CUSTOM}:${t('privacy-extra-settings.autre-adresse')}`)
    await choose(container, label, DOH_PROVIDERS[0]!.id)
    expect(update).toHaveBeenLastCalledWith({ dohProvider: DOH_PROVIDERS[0]!.id })
    await choose(container, label, DOH_CUSTOM)
    expect(update).toHaveBeenLastCalledWith({ dohProvider: DOH_CUSTOM })
  })
})

describe('the search engine of the private windows', () => {
  const label = t('settings-profiles.moteur-des-fenetres-privees')
  const pane = (patch: Partial<Settings> = {}): HTMLElement => draw(createElement(SearchSettings, { snapshot: snapshotWith(patch), update }))

  it('is the engine of the other windows by default, then lists the engines by their names, and writes the address of the one chosen', async () => {
    const container = pane()
    expect(offered(container, label)).toEqual([`:${t('settings-profiles.comme-les-autres-fenetres')}*`, ...SEARCH_ENGINES.map((engine) => `${engine.name}:${engine.name}`)])
    await choose(container, label, SEARCH_ENGINES[1]!.name)
    expect(update).toHaveBeenLastCalledWith({ privateSearchUrlTemplate: SEARCH_ENGINES[1]!.url })
  })

  it('gives the engine of the other windows back with an empty address', async () => {
    const container = pane({ privateSearchUrlTemplate: SEARCH_ENGINES[0]!.url })
    expect(offered(container, label).filter((entry) => entry.endsWith('*'))).toEqual([`${SEARCH_ENGINES[0]!.name}:${SEARCH_ENGINES[0]!.name}*`])
    await choose(container, label, '')
    expect(update).toHaveBeenLastCalledWith({ privateSearchUrlTemplate: '' })
  })

  it('keeps an address typed in the settings file, shown as « Personnalisé », and writes nothing when that entry is picked again', async () => {
    const container = pane({ privateSearchUrlTemplate: 'https://moteur.example/?q=%s' })
    expect(offered(container, label).at(-1)).toBe(`__other__:${t('menu.personnalise')}*`)
    await choose(container, label, '__other__')
    expect(update).not.toHaveBeenCalled()
  })
})

describe('the size and the shape of the command bar', () => {
  it('write the word of the model for the entry chosen', async () => {
    const container = draw(createElement(CommandBarSettings, { snapshot: snapshotWith(), update }))
    // The sizes are a row of letters (SPEC § 19.8): the segment of « XL » is pressed, and a screen reader hears « Très grande (XL) ».
    const group = container.querySelector(`[role="radiogroup"][aria-label="${t('search-settings.taille-de-la-barre-de-commandes')}"]`)!
    const segment = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((button) => button.textContent === 'XL')!
    expect(segment.getAttribute('aria-label')).toBe(t('search-settings.tres-grande-xl'))
    segment.click()
    expect(update).toHaveBeenLastCalledWith({ commandBarSize: 'xl' })
    await choose(container, t('search-settings.forme-de-la-barre-de-commandes'), 'tall')
    expect(update).toHaveBeenLastCalledWith({ commandBarShape: 'tall' })
  })
})

describe('the autoplay', () => {
  it('writes the policy for every site as its word', async () => {
    const label = t('site-privacy-settings.lecture-automatique-pour-tous-les-sites')
    const container = draw(createElement(AutoplaySettings, { snapshot: snapshotWith({ autoplayPolicy: 'block' }), update }))
    expect(offered(container, label)).toEqual([`block:${AUTOPLAY_LABELS.block.name}*`, `allow:${AUTOPLAY_LABELS.allow.name}`])
    await choose(container, label, 'allow')
    expect(update).toHaveBeenLastCalledWith({ autoplayPolicy: 'allow' })
  })

  it('lists the sites with their own choice, « Par défaut » last, and gives a site back to the general choice with no mode at all', async () => {
    const label = t('site-privacy-settings.lecture-automatique-sur-host', { host: 'exemple.fr' })
    const container = draw(createElement(SiteAutoplayList, { snapshot: snapshotWith({ siteAutoplay: { 'exemple.fr': 'allow' } }) }))
    expect(offered(container, label)).toEqual([`block:${AUTOPLAY_LABELS.block.name}`, `allow:${AUTOPLAY_LABELS.allow.name}*`, `default:${t('site-privacy-settings.par-defaut-reglage-general')}`])
    await choose(container, label, 'block')
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'autoplay/site', site: 'exemple.fr', mode: 'block' })
    await choose(container, label, 'default')
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'autoplay/site', site: 'exemple.fr', mode: null })
  })

  it('adds a site with the mode picked beside its field, « allow » until another is', async () => {
    const container = draw(createElement(SiteAutoplayList, { snapshot: snapshotWith({ siteAutoplay: {} }) }))
    const label = t('site-privacy-settings.reglage-du-nouveau-site')
    expect(offered(container, label).filter((entry) => entry.endsWith('*'))).toEqual([`allow:${AUTOPLAY_LABELS.allow.name}*`])
    type(container.querySelector<HTMLInputElement>(`input[aria-label="${t('site-privacy-settings.site-a-regler')}"]`)!, 'exemple.org')
    await choose(container, label, 'block')
    await click(button(container, t('settings.ajouter')))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'autoplay/site', site: 'exemple.org', mode: 'block' })
  })
})

describe('the tabs', () => {
  it('write the way a tab sleeps as its word', async () => {
    const label = t('settings.mode-de-veille')
    const container = draw(createElement(SleepSettings, { snapshot: snapshotWith({ sleepMode: 'discard' }), update }))
    expect(offered(container, label)).toEqual([`discard:${t('settings.liberer-la-memoire')}*`, `freeze:${t('settings.geler')}`])
    await choose(container, label, 'freeze')
    expect(update).toHaveBeenLastCalledWith({ sleepMode: 'freeze' })
  })

  it('write where the new folders go', async () => {
    const label = t('tidy-panel.placer-les-nouveaux-dossiers')
    const container = draw(createElement(TabsSettings, { snapshot: snapshotWith({ tidyFoldersPosition: 'top' }), update }))
    expect(offered(container, label)).toEqual([`top:${t('tidy-panel.en-haut')}*`, `bottom:${t('tidy-panel.en-bas')}`])
    await choose(container, label, 'bottom')
    expect(update).toHaveBeenLastCalledWith({ tidyFoldersPosition: 'bottom' })
  })
})

describe('the language pages are translated into', () => {
  it('is « Automatique » first, then the languages by their code, and writes the code chosen', async () => {
    const label = t('translate.settings-target')
    const container = draw(createElement(TranslateSettings, { snapshot: snapshotWith({ translateLocal: true, translateTarget: 'auto' }), update }))
    const entries = offered(container, label)
    expect(entries[0]).toBe(`auto:${t('translate.settings-target-auto')}*`)
    expect(entries.map((entry) => entry.split(':')[0])).toEqual(expect.arrayContaining(['fr', 'en', 'de', 'ja']))
    await choose(container, label, 'de')
    expect(update).toHaveBeenLastCalledWith({ translateTarget: 'de' })
  })
})

describe('the mouse gestures', () => {
  const shape = Object.keys(GESTURES)[0]!
  const label = t('web-tools-settings.action-du-geste', { shape: gestureShapeLabel(shape) })

  it('offers every action and « aucune action » for each shape, and writes the choice as an override of the default', async () => {
    const container = draw(createElement(MouseGesturesSettings, { snapshot: snapshotWith({ mouseGestures: true, mouseGestureActions: {} }), update }))
    expect(offered(container, label).map((entry) => entry.split(':')[0])).toEqual([...GESTURE_ACTIONS, 'none'])
    expect(offered(container, label).find((entry) => entry.endsWith('*'))).toBe(`${GESTURES[shape]}:${gestureChoiceLabel(GESTURES[shape]!)}*`)
    await choose(container, label, 'none')
    expect(update).toHaveBeenLastCalledWith({ mouseGestureActions: { [shape]: 'none' } })
  })
})

describe('the pages watched', () => {
  const watch = (id: string, minutes: number): PageWatch => ({ id, url: `https://${id}.example/`, title: `Page ${id}`, profileId: 'p', minutes })

  it('writes the delay of one page as a number of minutes, leaving the others as they are', async () => {
    const pages = [watch('a', 15), watch('b', 60)]
    const container = draw(createElement(PageWatchesSettings, { snapshot: snapshotWith({ pageWatch: true, pageWatches: pages }), update }))
    const label = t('web-tools-settings.frequence-de-la-surveillance-de-title', { title: 'Page a' })
    expect(offered(container, label).find((entry) => entry.endsWith('*'))?.split(':')[0]).toBe('15')
    await choose(container, label, 30)
    expect(update).toHaveBeenLastCalledWith({ pageWatches: [{ ...pages[0], minutes: 30 }, pages[1]] })
    expect(typeof (update.mock.lastCall![0].pageWatches![0] as PageWatch).minutes).toBe('number')
  })

  it('lists a delay set by hand in the file, after the usual ones, as the one chosen', () => {
    const container = draw(createElement(PageWatchesSettings, { snapshot: snapshotWith({ pageWatch: true, pageWatches: [watch('a', 7)] }), update }))
    const entries = offered(container, t('web-tools-settings.frequence-de-la-surveillance-de-title', { title: 'Page a' }))
    expect(entries.at(-1)?.split(':')[0]).toBe('7')
    expect(entries.at(-1)?.endsWith('*')).toBe(true)
  })
})
