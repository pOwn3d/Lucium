// @vitest-environment happy-dom
// « Exceptions par site » (SiteExceptionsSettings.tsx): one field for the seven kinds of exception, each written in its own setting, and one group for each kind that
// holds a site.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BLOCK_EXCEPTIONS_MAX, isBlockingExempt } from '@shared/blocker'
import { FINGERPRINT_EXCEPTIONS_MAX } from '@shared/fingerprint'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { HTTPS_ONLY_EXCEPTIONS_MAX, THIRD_PARTY_COOKIE_EXCEPTIONS_MAX } from '@shared/privacy'
import { subpageById } from '@shared/settings-subpages'
import { createInitialState, type Action } from '@shared/sidebar'
import { button, click, installBridge, mount, settle, type, type Mounted } from './dom.test-support'
import { SettingsView } from './SettingsWindow'
import { EXCEPTION_KINDS } from './SiteExceptionsSettings'
import settingsCss from './settings.css?raw'

let mounted: Mounted | null = null
let dispatch: ReturnType<typeof vi.fn<(action: Action) => Promise<void>>>

async function open(patch: Partial<Settings> = {}, query = ''): Promise<HTMLElement> {
  mounted?.unmount()
  location.hash = '#protection/exceptions'
  await new Promise((resolve) => setTimeout(resolve, 0))
  const state = createInitialState({ now: 1, newId: () => 'id' })
  const snapshot = { state: { ...state, settings: { ...state.settings, ...patch } }, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin' } as unknown as UiSnapshot
  mounted = mount(createElement(SettingsView, { snapshot, initialQuery: query }))
  await settle()
  return mounted.container
}
const patches = (): unknown[] => dispatch.mock.calls.map(([action]) => (action as { patch?: unknown }).patch)
const page = (root: HTMLElement): HTMLElement => root.querySelector<HTMLElement>('main [data-subpage="exceptions"]')!
const field = (root: HTMLElement): HTMLInputElement => page(root).querySelector('input')!
async function choose(root: HTMLElement, name: string): Promise<void> {
  await click(page(root).querySelector<HTMLElement>('[role="combobox"]')!)
  await click([...page(root).querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent === name)!)
}

beforeEach(() => {
  setLanguage('fr')
  dispatch = vi.fn(async () => undefined)
  installBridge({ dispatch })
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('« Exceptions par site »', () => {
  const titles = (root: HTMLElement) => [...page(root).querySelectorAll('.pref-section .pref-title')].map((title) => title.textContent)

  it('is the field alone while no site is an exception', async () => {
    const root = await open()
    expect(page(root).querySelectorAll('input')).toHaveLength(1)
    expect(titles(root)).toEqual(['Ajouter une exception'])
    expect(field(root).placeholder).toBe('Par exemple banque.example')
    expect(EXCEPTION_KINDS.map((kind) => kind.key)).toEqual(subpageById('exceptions').keys)
    // A link to any of the seven lists still lands somewhere.
    for (const { key } of EXCEPTION_KINDS) expect(page(root).querySelector(`[data-setting~="${key}"]`), key).not.toBeNull()
  })

  it('shows the kinds that hold a site, each with its title and its own note, whatever the menu says', async () => {
    const root = await open({ popupExceptions: ['b.example'], safeBrowsingExceptions: ['c.example'], httpsOnlyExceptions: ['a.example'] })
    expect(titles(root)).toEqual(['Ajouter une exception', t('blocking-settings.fenetres-autorisees'), t('privacy-settings.sites-ou-la-navigation-sure-ne-previent-pas'), t('privacy-settings.sites-autorises-en-http')])
    expect([...page(root).querySelectorAll('.pref-section .pref-note')].map((note) => note.textContent)).toEqual([t('blocking-settings.ces-sites-peuvent-ouvrir-une-fenetre'), t('privacy-settings.un-site-de-la-liste-couvre-aussi-ses-sous'), t('privacy-settings.https-seul-liste-note')])
  })

  it.each(EXCEPTION_KINDS.map((kind) => [kind.key, kind] as const))('gives %s its note', async (key, kind) => {
    const root = await open({ [key]: ['a.example'] })
    expect(page(root).querySelector(`.pref-section[data-setting="${key}"] .pref-note`)!.textContent).toBe(t(kind.note))
  })

  it.each(EXCEPTION_KINDS.map((kind) => [kind.key, kind] as const))('writes the site typed in %s when its exception is chosen', async (key, kind) => {
    const root = await open({ [key]: ['ancien.example'] })
    if (key !== 'blockExceptions') await choose(root, t(kind.name))
    type(field(root), 'https://www.nouveau.example/page')
    await settle()
    await click(button(page(root), 'Ajouter'))
    expect(patches()).toEqual([{ [key]: ['ancien.example', 'nouveau.example'] }])
  })

  it('refuses what is not a site, a site already there, and one more than a list holds', async () => {
    const root = await open({ blockExceptions: ['a.example'], popupExceptions: Array.from({ length: BLOCK_EXCEPTIONS_MAX }, (_, i) => `s${i}.example`) })
    for (const wrong of ['pas un site', 'a.example']) {
      type(field(root), wrong)
      await settle()
      expect(button(page(root), 'Ajouter').disabled, wrong).toBe(true)
      expect(page(root).querySelector('[role="alert"]'), wrong).not.toBeNull()
    }
    type(field(root), 'neuf.example')
    await settle()
    expect(button(page(root), 'Ajouter').disabled).toBe(false)
    // The same site, for a list that is full.
    await choose(root, t('site-exceptions.fenetres'))
    expect(button(page(root), 'Ajouter').disabled).toBe(true)
    expect(page(root).querySelector('[role="alert"]')!.textContent).toBe('La liste est pleine.')
  })

  // The field reads one limit for the seven lists (safe browsing takes the one of the blocker).
  it('has the same limit for every list', () => {
    expect(new Set([BLOCK_EXCEPTIONS_MAX, FINGERPRINT_EXCEPTIONS_MAX, HTTPS_ONLY_EXCEPTIONS_MAX, THIRD_PARTY_COOKIE_EXCEPTIONS_MAX]).size).toBe(1)
  })

  it('gives each site its own « Retirer », which takes it out of that kind only', async () => {
    const root = await open({ blockExceptions: ['b.example', 'a.example'], httpsOnlyExceptions: ['a.example'] })
    const rows = [...page(root).querySelectorAll('.pref-row[data-setting]')]
    expect(rows.map((row) => [row.querySelector('code')!.textContent, row.getAttribute('data-setting')])).toEqual([['b.example', 'blockExceptions'], ['a.example', 'blockExceptions'], ['a.example', 'httpsOnlyExceptions']])
    const removers = rows.map((row) => row.querySelector('button')!)
    expect(new Set(removers.map((one) => one.getAttribute('aria-label'))).size).toBe(3)
    await click(removers[2]!)
    expect(patches()).toEqual([{ httpsOnlyExceptions: [] }])
  })

  it('keeps each kind under its own name in a search, with no field there', async () => {
    const root = await open({}, 'pop-up')
    const group = root.querySelector<HTMLElement>('main .pref-section[data-setting="popupExceptions"]')!
    expect(group.hidden).toBe(false)
    expect(group.querySelector('.pref-title')!.textContent).toBe(t('blocking-settings.fenetres-autorisees'))
    expect(page(root).querySelector('input')).toBeNull()
  })
})

describe('« Fenêtres autorisées »', () => {
  // The rule of the engine (setPopupPolicy in main/shell/browser.ts) and what the page says of it, in each language.
  it('covers the subdomains of a site, and says so', () => {
    expect(isBlockingExempt('https://bourse.exemple.org/', ['exemple.org'])).toBe(true)
    for (const [language, word] of [['fr', 'sous-domaines'], ['en', 'subdomains'], ['es', 'subdominios']] as const) {
      setLanguage(language)
      expect(t('blocking-settings.ces-sites-peuvent-ouvrir-une-fenetre'), language).toContain(word)
    }
    setLanguage('fr')
  })
})

describe('« Retirer » in the lists of the Settings', () => {
  it('is in the quiet ink, not in the accent', () => {
    expect(settingsCss).toMatch(/\.settings-window \.link-button\.remove \{ color: var\(--text-2\); \}/)
  })

  it('is so on every row of a list that can be removed', () => {
    const sources = import.meta.glob('./*Settings*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const loud = Object.entries(sources).flatMap(([file, code]) => code.split('\n').filter((line) => line.includes('className="link-button"') && line.includes("t('settings.retirer-name'")).map((line) => `${file}: ${line.trim()}`))
    expect(loud).toEqual([])
  })
})
