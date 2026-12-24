// @vitest-environment happy-dom
// Settings › Navigation after the UI proposals of 24 December (board « navigation-1 »): the suggestions of the engine are off until asked for and
// say what leaves and for whom, one « Taille » with named steps, and an explicit choice for ⌘-click in place of a switch.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { barBoxFor } from '@shared/command-bar'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { COMMAND_BAR_SIZES, type Settings } from '@shared/model'
import { defaultSettings } from '@shared/model-defaults'
import { GUIDE_QUESTIONS } from '@shared/settings-guide'
import { placementOf } from '@shared/settings-placement'
import { createInitialState } from '@shared/sidebar'
import { EngineRows } from './CurrentProfileSettings'
import { LinksSettings } from './LinksSettings'
import { CommandBarSettings } from './SearchSettings'
import { button, click, mount, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null

function snapshotWith(settings: Partial<Settings> = {}): UiSnapshot {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  return { state: { ...state, settings: { ...state.settings, ...settings } }, extensions: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
}

beforeEach(() => {
  setLanguage('fr')
  ;(window as unknown as { lucium: unknown }).lucium = new Proxy({}, { get: (_target, name: string) => (name.startsWith('on') ? () => () => undefined : () => Promise.resolve(undefined)) })
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

describe('the suggestions of the search engine', () => {
  it('are off in a new profile: what is typed leaves only once the person asks for it', () => {
    expect(defaultSettings().searchSuggestions).toBe(false)
  })

  it('are not what the guide recommends', () => {
    const question = GUIDE_QUESTIONS.find((one) => one.id === 'suggestions')!
    expect(question.answers.filter((answer) => answer.recommended).map((answer) => answer.id)).toEqual(['non'])
  })

  const rows = (settings: Partial<Settings> = {}): string => {
    mounted = mount(createElement(EngineRows, { snapshot: snapshotWith(settings), update: () => undefined, profileId: 'default', place: 'category' }))
    return mounted.container.textContent ?? ''
  }

  it('name the engine the typing goes to', () => {
    const text = rows()
    expect(text).toContain(t('settings-profiles.suggestions-pendant-la-frappe'))
    expect(text).toContain(t('settings.suggestions-partent-vers', { engine: 'DuckDuckGo' }))
  })

  it('say that nothing is sent with an engine that has no suggestions', () => {
    const text = rows({ searchUrlTemplate: 'https://www.qwant.com/?q=%s' })
    expect(text).toContain(t('settings.suggestions-aucune', { engine: 'Qwant' }))
    expect(text).not.toContain(t('settings.suggestions-partent-vers', { engine: 'Qwant' }))
  })
})

describe('the one « Taille » of the command bar', () => {
  const draw = (settings: Partial<Settings> = {}, update: (patch: Partial<Settings>) => void = () => undefined): HTMLElement => {
    mounted = mount(createElement(CommandBarSettings, { snapshot: snapshotWith(settings), update }))
    return mounted.container
  }

  it('names its steps in words, the largest still on offer', () => {
    const container = draw()
    for (const key of ['search-settings.petite-s', 'search-settings.moyenne-m', 'search-settings.grande-l', 'search-settings.tres-grande-xl', 'search-settings.immense-xxl'] as const)
      expect(button(container, t(key)).textContent).toBe(t(key))
    expect(t('search-settings.petite-s')).toBe('Compacte')
    expect(t('search-settings.moyenne-m')).toBe('Normale')
  })

  it('keeps the fine setting of the width, in « Plus de réglages »', () => {
    expect(placementOf('commandBarSize')).toBe('page')
    expect(placementOf('commandBarWidthPercent')).toBe('more')
  })

  it('sets the width with the text in « Auto », and leaves a width chosen by hand alone', () => {
    const widths = COMMAND_BAR_SIZES.map((size) => barBoxFor(size, 'balanced', 0, 1800).width)
    expect(widths).toEqual([725, 828, 983, 1200, 1200])
    expect(barBoxFor('s', 'balanced', 50, 2000).width).toBe(barBoxFor('xl', 'balanced', 50, 2000).width)
  })
})

describe('where a ⌘-click opens its tab', () => {
  it('is a choice of two, both written, and sets the same setting as before', async () => {
    const update = vi.fn()
    mounted = mount(createElement(LinksSettings, { snapshot: snapshotWith(), update }))
    await click(button(mounted.container, t('settings.au-premier-plan')))
    expect(update).toHaveBeenCalledWith({ modifiedClickBackground: false })
    expect(button(mounted.container, t('settings.en-arriere-plan'))).toBeTruthy()
  })
})
