// The rows the Settings window draws on each system (no window: the categories rendered to markup, as settings-structure.test.ts does).
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { t, tp } from '@shared/i18n'
import { SETTINGS_PAGES, type UiSnapshot } from '@shared/ipc'
import { defaultSettings, type Settings } from '@shared/model'
import { guideQuestionsOf } from '@shared/settings-guide'
import { SETTING_NEEDS } from '@shared/settings-platform'
import { createInitialState } from '@shared/sidebar'
import { CategoryContent } from './SettingsCategories'
import { catalogueFeatures, featuresOn } from './FeaturesPage'
import { GuideFlow } from './GuideSettings'
import { FoldPassContext, PlatformContext, SettingsStateContext } from './settings-context'
import { Group, SubpageEntry } from './settings-parts'
import { SettingsView } from './SettingsWindow'

vi.setConfig({ testTimeout: 30_000 })
beforeAll(() => void vi.stubGlobal('window', { lucium: {} }))
afterAll(() => void vi.unstubAllGlobals())

function drawn(platform: string, patch: Partial<Settings> = {}): { keys: string[]; html: string; settings: Settings } {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const on = Object.fromEntries(Object.entries(defaultSettings()).filter(([, value]) => value === false).map(([key]) => [key, true]))
  const settings = { ...state.settings, ...on, passwordTouchIdOnFill: false, openWithApps: { pdf: '/Applications/Preview.app' }, ...patch }
  const snapshot = { state: { ...state, settings }, extensions: [], downloads: [], platform, lock: { active: true, appLocked: false, lockedSpaces: [], guardedSpaces: [], touchId: false, retryInMs: 0 } } as unknown as UiSnapshot
  const html = SETTINGS_PAGES.map((pane) =>
    renderToStaticMarkup(createElement(FoldPassContext.Provider, { value: 'all' }, createElement(CategoryContent, { pane, snapshot, update: () => undefined, goTo: () => undefined })))
  ).join('')
  const keys = [...new Set([...html.matchAll(/data-setting="([^"]*)"/g)].flatMap((match) => match[1]!.split(' ')))]
  return { keys, html, settings }
}

const hidden = Object.keys(SETTING_NEEDS)

describe('the rows of the Settings by system', () => {
  it('draws every one of them on macOS', () => {
    const { keys, html } = drawn('darwin')
    expect(hidden.filter((key) => !keys.includes(key))).toEqual([])
    expect(html).toContain(t('appearance-settings.l-effet-de-verre-ne-se-voit-qu-a-travers-la'))
  })

  it.each(['win32', 'linux'])('draws none of them on %s, nor the note about the glass', (platform) => {
    const { keys, html } = drawn(platform)
    expect(keys.length).toBeGreaterThan(100)
    expect(hidden.filter((key) => keys.includes(key))).toEqual([])
    expect(html).not.toContain(t('appearance-settings.l-effet-de-verre-ne-se-voit-qu-a-travers-la'))
  })

  it.each(['win32', 'linux'])('draws « Ouvrir avec… » and its remembered applications on %s', (platform) => {
    expect(drawn(platform).keys).toEqual(expect.arrayContaining(['openWithMemory', 'openWithApps']))
  })

  it.each(['win32', 'linux'])('draws no « Touch ID à chaque remplissage » on %s even when the state holds it on', (platform) => {
    expect(drawn(platform, { passwordTouchIdOnFill: true }).keys).not.toContain('passwordTouchIdOnFill')
  })

  it.each(['win32', 'linux'])('counts the badge of the unread pages in « Fonctions en option » on %s', (platform) => {
    const settings = { ...defaultSettings(), dockUnreadBadge: true }
    expect(catalogueFeatures(platform).map((feature) => feature.id)).toContain('dock-badge')
    // The two lines of Spotlight are macOS's alone.
    expect(catalogueFeatures(platform)).toHaveLength(catalogueFeatures('darwin').length - 2)
    expect(featuresOn(settings, platform)).toBe(featuresOn(settings, 'darwin'))
    // The sentences of the page and of « Pour commencer » say those numbers.
    const { html, settings: shown } = drawn(platform, { dockUnreadBadge: true })
    const all = { all: catalogueFeatures(platform).length }
    const lit = featuresOn(shown, platform)
    expect(html).toContain(t('settings.fonctions-filtre-allumees', { count: lit }))
    expect(html).toContain(tp('settings.home-fonctions', lit, all))
  })
})

describe('what the window around the rows says by system', () => {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const on = (platform: 'darwin' | 'win32', node: ReactElement): string =>
    renderToStaticMarkup(createElement(PlatformContext.Provider, { value: platform }, createElement(SettingsStateContext.Provider, { value: state.settings }, node)))

  it('draws the title of a group with no count of its settings, whatever the system (SPEC § 8.3)', () => {
    const title = (platform: 'darwin' | 'win32'): string => {
      const entry = createElement(SubpageEntry, { id: 'lockoptions', snapshot: { state } as unknown as UiSnapshot })
      // The top of a page draws the row that opens the subpage; a pane drawn whole does not.
      const group = createElement(FoldPassContext.Provider, { value: 'page' }, createElement(Group, { title: 'x', children: entry }))
      return /<h3>.*?<\/h3>/.exec(on(platform, group))![0]
    }
    expect(title('win32')).toBe('<h3><span class="pref-title">x</span></h3>')
    expect(title('darwin')).toBe('<h3><span class="pref-title">x</span></h3>')
  })

  it('hands the system to the guided questions: no « macOS first » off macOS', () => {
    const asked = (platform: 'darwin' | 'win32'): string =>
      on(platform, createElement(GuideFlow, { scope: 'tools', settings: state.settings, onApply: () => undefined, onClose: () => undefined, initialAt: guideQuestionsOf('tools').findIndex((question) => question.id === 'traduction') }))
    expect(asked('darwin')).toContain(t('guide.traduction-macos'))
    expect(asked('win32')).not.toContain(t('guide.traduction-macos'))
  })

  it('does not count as modified a setting with no row', () => {
    vi.stubGlobal('location', { hash: '#appearance' })
    const view = (platform: string): string => {
      const settings = { ...state.settings, raiseAllWindows: false }
      const snapshot = { state: { ...state, settings }, extensions: [], downloads: [], platform } as unknown as UiSnapshot
      return renderToStaticMarkup(createElement(SettingsView, { snapshot, initialQuery: '' }))
    }
    const untouched = (platform: string): string => renderToStaticMarkup(createElement(SettingsView, { snapshot: { state, extensions: [], downloads: [], platform } as unknown as UiSnapshot, initialQuery: '' }))
    expect(view('darwin')).not.toBe(untouched('darwin'))
    expect(view('win32')).toBe(untouched('win32'))
  })
})
