// @vitest-environment happy-dom
// A group of the Settings is not named as its first row: the same words twice, one under the other, say nothing of what the group holds.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, type Language } from '@shared/i18n'
import { SETTINGS_PAGES, type UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { SUBPAGES } from '@shared/settings-subpages'
import { CategoryContent } from './SettingsCategories'
import { FoldPassContext, type FoldPass } from './settings-context'

vi.setConfig({ testTimeout: 30_000 })
afterEach(() => setLanguage('fr'))

const words = (element: Element | null | undefined): string => element?.textContent?.trim() ?? ''

/** The groups drawn with a title that is also the name of their first row, as « page: title ». */
function repeated(): string[] {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const snapshot = { state, extensions: [], downloads: [], protectedVideos: {}, platform: 'darwin' } as unknown as UiSnapshot
  const found: string[] = []
  for (const pane of SETTINGS_PAGES) {
    const passes: FoldPass[] = ['page', 'more', ...SUBPAGES.filter((one) => one.pane === pane).map((one): FoldPass => `sub:${one.id}`)]
    for (const pass of passes) {
      const box = document.createElement('div')
      box.innerHTML = renderToStaticMarkup(createElement(FoldPassContext.Provider, { value: pass }, createElement(CategoryContent, { pane, snapshot, update: () => undefined, goTo: () => undefined })))
      for (const section of box.querySelectorAll('.pref-section')) {
        const title = words(section.querySelector('h3 .pref-title'))
        // The name alone: the hint of the row, its « i » and its mark are elements beside this text.
        const name = section.querySelector('.pref-group .pref-label')?.firstChild?.textContent?.trim() ?? ''
        if (title !== '' && name === title) found.push(`${pane} ${pass}: ${title}`)
      }
    }
  }
  return found
}

describe('the title of a group', () => {
  it.each<Language>(['fr', 'en', 'es'])('is not the name of its first row (%s)', (language) => {
    setLanguage(language)
    expect(repeated()).toEqual([])
  })
})
