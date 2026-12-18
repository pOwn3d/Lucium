// @vitest-environment happy-dom
// The drop-downs of ui/Select.tsx (§ 8.3) that took the place of the native menus in the panes of the Settings listed below: what each one offers, the value
// it shows, and what it writes when an entry is chosen. The native menu handed the writer a string; the drop-down hands it the typed value, so a number
// must still reach the settings as a number, and the entries that are no setting of their own (« Personnalisé », « Autre… ») must still act.

import { createElement, type ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { createInitialState, type Action } from '@shared/sidebar'
import { BlockingSettings, FilterListsSettings } from './BlockingSettings'
import { BoostShareSettings } from './BoostShareSettings'
import { ContainersSettings } from './ContainersSettings'
import { EngineRows, DownloadDirRow } from './CurrentProfileSettings'
import { ExtensionRows } from './ExtensionSettings'
import { FeaturesPage } from './FeaturesPage'
import { FocusSettings } from './FocusSettings'
import { LanguageSettings } from './LanguageSettings'
import { LinkRoutes } from './LinksSettings'
import { choose, click, dropDownIn, installBridge, mount, settle, type, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
let dispatch: ReturnType<typeof vi.fn<(action: Action) => Promise<void>>>
let update: ReturnType<typeof vi.fn<(patch: Partial<Settings>) => void>>

const snapshotWith = (settings: Partial<Settings> = {}, extra: Record<string, unknown> = {}): UiSnapshot => {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  return { state: { ...state, ...extra, settings: { ...state.settings, ...settings } }, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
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
  return [...list.querySelectorAll<HTMLElement>('[role="option"]')].map((option) => `${option.dataset['value']}:${option.textContent}${option.getAttribute('aria-selected') === 'true' ? '*' : ''}`)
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

describe('the language of the interface', () => {
  const label = t('lang.interface')

  it('shows French while the translation is off, whatever language the file holds, and offers the four choices', () => {
    const container = draw(createElement(LanguageSettings, { snapshot: snapshotWith({ interfaceTranslated: false, language: 'es' }), update }))
    expect(offered(container, label)).toEqual([`auto:${t('lang.auto')}`, 'fr:Français*', 'en:English', 'es:Español'])
  })

  it('turns the translation on with the language chosen, and off again for French', async () => {
    const container = draw(createElement(LanguageSettings, { snapshot: snapshotWith({ interfaceTranslated: true, language: 'en' }), update }))
    await choose(container, label, 'es')
    expect(update).toHaveBeenLastCalledWith({ interfaceTranslated: true, language: 'es' })
    await choose(container, label, 'fr')
    expect(update).toHaveBeenLastCalledWith({ interfaceTranslated: false })
  })
})

describe('the length of the focus timer', () => {
  const label = t('focus.timer-length')
  const pane = (focusMinutes: number): HTMLElement => draw(createElement(FocusSettings, { snapshot: snapshotWith({ focusMode: true, focusMinutes }), update }))

  it('writes the length as a number of minutes', async () => {
    const container = pane(25)
    await choose(container, label, 90)
    expect(update).toHaveBeenCalledWith({ focusMinutes: 90 })
  })

  it('shows a length set by hand in the file, in its place among the others', () => {
    const container = pane(50)
    expect(offered(container, label).map((entry) => entry.split(':')[0])).toEqual(['15', '25', '45', '50', '60', '90', '120'])
    expect(dropDownIn(container, label).getAttribute('data-value')).toBe('50')
  })
})

describe('the blocker', () => {
  it('writes the mode of blocking as it is named in the settings, and is off while nothing is blocked', async () => {
    const container = draw(createElement(BlockingSettings, { snapshot: snapshotWith({ blockAds: true }), update }))
    const label = t('blocking-settings.mode-de-blocage')
    expect(offered(container, label).map((entry) => entry.split(':')[0])).toEqual(['standard', 'strict'])
    await choose(container, label, 'strict')
    expect(update).toHaveBeenCalledWith({ blockMode: 'strict' })
    mounted!.unmount()
    const off = draw(createElement(BlockingSettings, { snapshot: snapshotWith({ blockAds: false, blockTrackers: false, blockCookieBanners: false }), update }))
    expect(dropDownIn(off, label).getAttribute('aria-disabled')).toBe('true')
  })

  it('writes the delay between two searches for updates as a number of days, and lists one that is none of the choices', async () => {
    const label = t('blocking-settings.frequence-des-mises-a-jour')
    const container = draw(createElement(FilterListsSettings, { snapshot: snapshotWith({ filterUpdateDays: 3 }), update }))
    const days = offered(container, label).map((entry) => entry.split(':')[0])
    expect(days[0]).toBe('3')
    expect(days).toContain('7')
    await choose(container, label, 7)
    expect(update).toHaveBeenCalledWith({ filterUpdateDays: 7 })
  })
})

describe('the sharing of the tweaks', () => {
  const boosts = [
    { id: 'b1', name: 'Sombre', host: 'a.example' },
    { id: 'b2', name: 'Large', host: 'b.example' }
  ]

  it('offers each tweak with its site, the first one until another is picked, and nothing to export without one', async () => {
    const label = t('boost-share-settings.retouche-a-exporter')
    const container = draw(createElement(BoostShareSettings, { snapshot: snapshotWith({ boostSharing: true }, { boosts }), update }))
    expect(offered(container, label)).toEqual(['b1:Sombre · a.example*', 'b2:Large · b.example'])
    await choose(container, label, 'b2')
    expect(dropDownIn(container, label).getAttribute('data-value')).toBe('b2')
    mounted!.unmount()
    const none = draw(createElement(BoostShareSettings, { snapshot: snapshotWith({ boostSharing: true }, { boosts: [] }), update }))
    expect(dropDownIn(none, label).getAttribute('aria-disabled')).toBe('true')
  })

  it('leads to the online gallery, even with the sharing off, by a word and never an address', async () => {
    const openAbout = vi.fn()
    installBridge({ dispatch, openAbout })
    const container = draw(createElement(BoostShareSettings, { snapshot: snapshotWith({ boostSharing: false }, { boosts: [] }), update }))
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Ouvrir la galerie')!
    await click(button)
    expect(openAbout.mock.calls).toEqual([['tweaks']])
  })

  it('writes what is done with the script of a tweak that comes in, and keeps the choice off while the sharing is off', async () => {
    const label = t('boost-share-settings.importer-une-retouche-qui-contient-du-javascript')
    const container = draw(createElement(BoostShareSettings, { snapshot: snapshotWith({ boostSharing: true, boostScriptImport: 'ask' }, { boosts: [] }), update }))
    await choose(container, label, 'never')
    expect(update).toHaveBeenCalledWith({ boostScriptImport: 'never' })
    mounted!.unmount()
    const off = draw(createElement(BoostShareSettings, { snapshot: snapshotWith({ boostSharing: false }, { boosts: [] }), update }))
    expect(dropDownIn(off, label).getAttribute('aria-disabled')).toBe('true')
  })
})

describe('the updates of the extensions of the Web Store', () => {
  const label = t('extension-settings.mises-a-jour-des-extensions-du-web-store')

  it('writes the rhythm, and is off while the install from the Web Store is', async () => {
    const container = draw(createElement(ExtensionRows, { snapshot: snapshotWith({ webStoreInstall: true, webStoreUpdates: 'manual' }), update }))
    expect(offered(container, label).map((entry) => entry.split(':')[0])).toEqual(['manual', 'daily', 'weekly'])
    await choose(container, label, 'weekly')
    expect(update).toHaveBeenCalledWith({ webStoreUpdates: 'weekly' })
    mounted!.unmount()
    const off = draw(createElement(ExtensionRows, { snapshot: snapshotWith({ webStoreInstall: false }), update }))
    expect(dropDownIn(off, label).getAttribute('aria-disabled')).toBe('true')
  })
})

describe('the margins of the PDF with the address', () => {
  const label = t('download-settings.pdf-marges')

  it('writes the margins chosen, among the three the PDF has', async () => {
    const container = draw(createElement(FeaturesPage, { snapshot: snapshotWith({ pdfWithSource: true, pdfMargins: 'normal' }), update }))
    expect(offered(container, label)).toEqual([`normal:${t('download-settings.pdf-marges-normales')}*`, `narrow:${t('download-settings.pdf-marges-etroites')}`, `wide:${t('download-settings.pdf-marges-larges')}`])
    await choose(container, label, 'wide')
    expect(update).toHaveBeenCalledWith({ pdfMargins: 'wide' })
  })
})

describe('the containers', () => {
  const containers = [{ id: 'travail', name: 'Travail', color: 'blue' as const }, { id: 'perso', name: 'Perso', color: 'green' as const }]
  const pane = (): HTMLElement => draw(createElement(ContainersSettings, { snapshot: snapshotWith({ tabContainers: true, containers }) }))

  it('changes the colour of one container, by the action that updates it', async () => {
    const container = pane()
    await choose(container, t('containers-settings.couleur-du-conteneur-name', { name: 'Perso' }), 'purple')
    expect(dispatch).toHaveBeenCalledWith({ type: 'container/update', id: 'perso', patch: { color: 'purple' } })
  })

  it('sends a site to the container that is picked, the first one until then', async () => {
    const container = pane()
    const label = t('containers-settings.conteneur-du-site')
    expect(offered(container, label)).toEqual(['travail:Travail*', 'perso:Perso'])
    type(container.querySelector<HTMLInputElement>(`input[aria-label="${t('containers-settings.site-a-ouvrir-dans-un-conteneur')}"]`)!, 'exemple.org')
    await choose(container, label, 'perso')
    await click([...container.querySelectorAll('button')].find((one) => one.textContent === t('settings.ajouter'))!)
    expect(dispatch).toHaveBeenCalledWith({ type: 'container/rule', host: 'exemple.org', container: 'perso' })
  })
})

describe('the routes of the links from other apps', () => {
  it('adds a route to the space that is picked, and refuses it while none is', async () => {
    const spaces = [{ id: 's1', name: 'Perso', emoji: '🏠' }]
    const container = draw(createElement(LinkRoutes, { snapshot: snapshotWith({ linkRoutes: [] }, { spaces }), update }))
    const label = t('settings.espace')
    expect(offered(container, label)).toEqual([`:${t('settings.espace-2')}*`, 's1:🏠 Perso'])
    const add = [...container.querySelectorAll('button')].find((one) => one.textContent === t('settings.ajouter'))!
    type(container.querySelector<HTMLInputElement>(`input[aria-label="${t('settings.site')}"]`)!, 'github.com')
    expect(add.disabled).toBe(true)
    await choose(container, label, 's1')
    expect(add.disabled).toBe(false)
    await click(add)
    expect(update).toHaveBeenCalledWith({ linkRoutes: [{ host: 'github.com', spaceId: 's1' }] })
  })
})

describe('the search engine and the download folder of a profile', () => {
  const props = { update: undefined as unknown, profileId: 'default', place: 'profiles' as const }

  it('writes the address of the engine chosen by its name, and opens the box of the address of one’s own for « Personnalisé »', async () => {
    const label = t('settings-profiles.moteur-de-recherche')
    const container = draw(createElement(EngineRows, { ...props, update, snapshot: snapshotWith() }))
    const entries = offered(container, label)
    expect(entries.at(-1)).toBe(`__custom__:${t('menu.personnalise')}`)
    const other = entries.find((entry) => !entry.endsWith('*') && !entry.startsWith('__custom__:'))!.split(':')[0]!
    await choose(container, label, other)
    // The default profile keeps its engine in the top-level settings: the others write an override under `profiles`.
    expect(update).toHaveBeenCalledWith({ searchUrlTemplate: expect.stringContaining('http') })
    update.mockClear()
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    await choose(container, label, '__custom__')
    expect(update).not.toHaveBeenCalled()
    expect(container.ownerDocument.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('names the folder of the downloads by its last part once one is chosen, and puts « Autre… » last', async () => {
    const label = t('settings-profiles.dossier-de-telechargement')
    const withFolder = draw(createElement(DownloadDirRow, { ...props, update, snapshot: snapshotWith({ profiles: { default: { downloadDir: '/Users/moi/Documents' } } }) }))
    await settle()
    expect(offered(withFolder, label)).toEqual([`default:${t('sidebar.telechargements')}`, 'custom:Documents*', `other:${t('settings-profiles.autre')}`])
    mounted!.unmount()
    const without = draw(createElement(DownloadDirRow, { ...props, update, snapshot: snapshotWith() }))
    expect(offered(without, label)).toEqual([`default:${t('sidebar.telechargements')}*`, `other:${t('settings-profiles.autre')}`])
  })
})
