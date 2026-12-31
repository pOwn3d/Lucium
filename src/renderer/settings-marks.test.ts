// @vitest-environment happy-dom
// The marks of a row of the Settings (settings-parts.tsx): « Nouveau » for the first visit, in one version, « Modifié » then « Rétablir » side by side on every row; the sections of
// « Plus de réglages » that fold by their title, and the links that open them again.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { defaultSettings, type Settings } from '@shared/model'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { ArchiveRow } from './CurrentProfileSettings'
import { ResetContext, SearchingContext, SettingsStateContext } from './settings-context'
import { Check, Group, NEW_SEEN_KEY, NewMark, Row } from './settings-parts'
import { openSectionOf } from './settings-anchor'
import { SettingsView } from './SettingsWindow'
import settingsCss from './settings.css?raw'

let mounted: Mounted | null = null
beforeEach(() => {
  setLanguage('fr')
  installBridge({})
  localStorage.clear()
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})
const draw = (element: Parameters<typeof mount>[0]): HTMLElement => (mounted = mount(element)).container
const again = (element: Parameters<typeof mount>[0]): HTMLElement => {
  mounted?.unmount()
  return draw(element)
}

async function open(hash: string, patch: Partial<Settings> = {}): Promise<HTMLElement> {
  location.hash = hash
  await new Promise((resolve) => setTimeout(resolve, 0))
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const snapshot = { state: { ...state, settings: { ...state.settings, ...patch } }, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
  const root = draw(createElement(SettingsView, { snapshot, initialQuery: '' }))
  await settle()
  return root
}

describe('« Nouveau »', () => {
  const running = (version: string): void => void installBridge({ aboutVersion: async () => version })
  const markOf = (id: string) => createElement(NewMark, { id, since: '1.1.31' })
  const drawn = async (element: Parameters<typeof mount>[0]): Promise<string | null> => {
    const root = again(element)
    await settle()
    return root.textContent
  }

  it('stays for the whole first visit and is gone at the next one', async () => {
    running('1.1.32')
    expect(await drawn(markOf('x'))).toBe('Nouveau')
    await settle()
    expect(mounted!.container.textContent).toBe('Nouveau')
    expect(await drawn(markOf('x'))).toBe('')
    expect(await drawn(markOf('other'))).toBe('Nouveau')
  })

  it('lasts for one version, visited or not', async () => {
    running('1.1.33')
    expect(await drawn(markOf('x'))).toBe('')
  })

  it('is not seen while a search draws the rows', async () => {
    running('1.1.32')
    expect(await drawn(createElement(SearchingContext.Provider, { value: { searching: true, jump: () => undefined } }, markOf('x')))).toBe('Nouveau')
    expect(localStorage.getItem(NEW_SEEN_KEY)).toBeNull()
  })

  it.each([['#files', '[data-setting="offerRecentFiles"]'], ['#search', '[data-subpage-entry="sitesearches"]']])('is on its row of %s, in the version it was marked on and in the next one, at the first visit of the page only', async (page, row) => {
    for (const one of ['1.1.31', '1.1.32']) {
      localStorage.clear()
      running(one)
      const shown: boolean[] = []
      for (let visit = 0; visit < 2; visit++) {
        mounted?.unmount()
        shown.push((await open(page)).querySelector(`${row} .pref-new`) !== null)
      }
      expect(shown, one).toEqual([true, false])
    }
  })

  it('keeps the key of a switch as seen, never its label: without a key there is no mark and nothing is written', async () => {
    running('1.1.32')
    const check = { label: 'Un libellé', checked: false, onChange: () => undefined, newSince: '1.1.31' }
    await drawn(createElement(Check, check))
    expect(mounted!.container.querySelector('.pref-new')).toBeNull()
    expect(localStorage.getItem(NEW_SEEN_KEY)).toBeNull()
    mounted?.unmount()
    await drawn(createElement(Check, { ...check, settingKey: 'offerRecentFiles' }))
    expect(mounted!.container.querySelector('.pref-new')).not.toBeNull()
    expect(localStorage.getItem(NEW_SEEN_KEY)).toBe('["offerRecentFiles"]')
  })

  it('stays, and says why in the log, when what was seen cannot be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    running('1.1.32')
    localStorage.setItem(NEW_SEEN_KEY, '{')
    expect(await drawn(markOf('x'))).toBe('Nouveau')
    expect(warn).toHaveBeenCalled()
  })

  it('marks nothing, and says why in the log, when the version cannot be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    installBridge({ aboutVersion: async () => Promise.reject(new Error('gone')) })
    expect(await drawn(markOf('x'))).toBe('')
    expect(warn).toHaveBeenCalled()
  })

  it('is outlined, where « Modifié » is filled', () => {
    expect(settingsCss).toMatch(/\.pref-new \.lu-tag \{ background: transparent; box-shadow: inset 0 0 0 1px var\(--ligne\); color: var\(--texte-2\); \}/)
  })
})

describe('« Rétablir »', () => {
  it('stands just after « Modifié », on a switch, on a switch with an « i » and on any other row', () => {
    const settings = { ...defaultSettings(), autoScroll: !defaultSettings().autoScroll }
    const rows = [
      createElement(Check, { label: 'A', settingKey: 'autoScroll', checked: true, onChange: () => undefined }),
      createElement(Check, { label: 'A', settingKey: 'autoScroll', checked: true, more: 'Plus.', onChange: () => undefined }),
      createElement(Row, { label: 'A', settingKey: 'autoScroll' }, createElement('button', null, 'B'))
    ]
    for (const row of rows) {
      const root = again(createElement(SettingsStateContext.Provider, { value: settings }, createElement(ResetContext.Provider, { value: () => undefined }, row)))
      expect(root.querySelector('.pref-changed')!.nextElementSibling?.className).toBe('pref-reset')
    }
  })
})

describe('the note of a group without a title', () => {
  it('holds the « i », which never stands alone on a line', () => {
    const root = draw(createElement(Group, { footnote: 'Une ligne.', more: 'La suite.', children: createElement(Row, { label: 'A' }) }))
    expect(root.querySelector('.pref-learn')!.closest('.pref-note')!.textContent).toContain('Une ligne.')
    expect(root.querySelector('.pref-note-more')).toBeNull()
  })
})

describe('the sections of « Plus de réglages »', () => {
  const toggles = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>('.more-settings-body .pref-section-toggle')]

  it('open with the fold, close by their title, and the line « Contient » leaves the open fold', async () => {
    const root = await open('#tabs')
    expect(root.querySelector('.more-settings-what')).not.toBeNull()
    await click(root.querySelector<HTMLButtonElement>('.more-settings-toggle')!)
    expect(root.querySelector('.more-settings-what')).toBeNull()
    expect(toggles(root).length).toBeGreaterThan(1)
    const first = toggles(root)[0]!
    const rows = document.getElementById(first.getAttribute('aria-controls')!)!
    expect([first.getAttribute('aria-expanded'), rows.hidden]).toEqual(['true', false])
    await click(first)
    expect([first.getAttribute('aria-expanded'), rows.hidden]).toEqual(['false', true])
  })

  it('open again for the row a link leads to', async () => {
    const root = await open('#tabs')
    await click(root.querySelector<HTMLButtonElement>('.more-settings-toggle')!)
    const section = toggles(root)[0]!.closest('.pref-section')!
    const row = section.querySelector('.pref-row')!
    await click(toggles(root)[0]!)
    await settle(() => openSectionOf(row))
    expect(section.querySelector<HTMLElement>('.pref-group')!.hidden).toBe(false)
    // Already open, it stays so.
    await settle(() => openSectionOf(row))
    expect(section.querySelector<HTMLElement>('.pref-group')!.hidden).toBe(false)
  })
})

describe('the note of « Interface »', () => {
  it('goes with the rows it speaks of, in the fold', async () => {
    const root = await open('#appearance')
    const notes = [...root.querySelectorAll('.pref-section')].filter((section) => section.querySelector('.pref-title')?.textContent === t('settings.section-interface')).map((section) => [section.closest('.more-settings') !== null, section.querySelector(':scope > .pref-note') !== null])
    expect(notes).toEqual([[false, false], [true, true]])
  })
})

describe('the delay of the archive in « Onglets »', () => {
  it('says that the delay of a profile wins over the default one', async () => {
    const root = await open('#tabs')
    expect(root.querySelector('[data-setting="autoArchiveHours"]')!.textContent).toContain(t('settings.archivage-profil-par-defaut'))
  })

  it('names the profile whose delay is shown, when it is not the default one', () => {
    const state = createInitialState({ now: 1, newId: () => 'id' })
    const snapshot = { state: { ...state, settings: { ...state.settings, profileNames: { work: 'Bureau' } } }, platform: 'darwin' } as unknown as UiSnapshot
    const root = draw(createElement(ArchiveRow, { snapshot, update: () => undefined, profileId: 'work', place: 'category' }))
    expect(root.textContent).toContain(t('settings.archivage-de-ce-profil', { profile: 'Bureau' }))
  })
})

describe('⌥⌘P among the shortcuts of every application', () => {
  it('has its switch on macOS', async () => {
    const root = await open('#keyboard')
    const row = root.querySelector('[data-setting="shareModeShortcut"]')!
    expect([...row.querySelectorAll('kbd')].map((key) => key.textContent)).toEqual(['⌥', '⌘', 'P'])
    expect(row.querySelector('input')!.checked).toBe(true)
  })
})
