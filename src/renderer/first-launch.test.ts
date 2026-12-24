// The first-launch guide records what the user chose in it and runs the import chosen (before, its last button only
// closed the sheet). The rules are in first-launch.ts; the sheet is drawn by calling it as a function, with a state that outlives its draws and an
// interface (api) that records what it is asked.

import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import type { ImportReport, ImportRequest, ImportSourceInfo } from '@shared/import-sources'
import type { SidebarState } from '@shared/model'
import { DISCOVER_REQUEST } from '@shared/discover'
import { FIRST_LAUNCH_COLORS, NO_CHOICES, firstLaunchActions, firstLaunchRequest, runFirstLaunchImport } from './first-launch'
import { Button, Segmented, Switch } from './ui/controls'
import { Select } from './ui/Select'
import { Sheet } from './ui/surfaces'

const hooks = vi.hoisted(() => ({ active: false, slots: [] as unknown[], cursor: 0 }))
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  const useState = <T>(initial: T): [T, (next: T | ((current: T) => T)) => void] => {
    if (!hooks.active) return actual.useState(initial) as [T, (next: T | ((current: T) => T)) => void]
    const at = hooks.cursor++
    if (!(at in hooks.slots)) hooks.slots[at] = initial
    return [hooks.slots[at] as T, (next) => void (hooks.slots[at] = typeof next === 'function' ? (next as (current: T) => T)(hooks.slots[at] as T) : next)]
  }
  const ran = new Set<unknown>()
  const useEffect = (...args: Parameters<typeof actual.useEffect>): void => {
    if (!hooks.active) return actual.useEffect(...args)
    // An effect with no dependency runs once per sheet (the list of the browsers), as React runs it once on mount.
    if (ran.has(hooks.slots)) return
    ran.add(hooks.slots)
    args[0]()
  }
  return { ...actual, useState, useEffect }
})

const CHROME: ImportSourceInfo = { id: 'chrome', name: 'Google Chrome', blurb: '', categories: ['bookmarks', 'history'], profiles: [{ id: 'Default', name: 'Personne 1' }, { id: 'Profile 1', name: 'Travail' }], found: true }
const HTML: ImportSourceInfo = { id: 'html', name: 'Fichier de signets (HTML)', blurb: '', categories: ['bookmarks'], profiles: [], found: true }
const PREVIEW: ImportReport = { ok: true, message: 'Prêt à importer 3 signets.', bookmarks: 3, folders: 0, history: 0, skipped: 0, token: 'aaaaaaaa-bbbb' }
const DONE: ImportReport = { ok: true, message: '3 signets importés.', bookmarks: 3, folders: 0, history: 0, skipped: 0, undoToken: 'cccccccc-dddd' }

const ctx = { now: 1_000, newId: ((n) => () => `id${++n}`)(0) }
const calls = vi.hoisted(() => ({ dispatched: [] as unknown[], previews: [] as unknown[], confirms: [] as string[], closed: 0, opened: [] as unknown[], preview: null as unknown }))
const world = vi.hoisted(() => ({ state: null as unknown }))
vi.mock('./api', () => ({
  api: () => ({
    importSources: () => Promise.resolve([CHROME, HTML]),
    firstLaunchPreview: (request: ImportRequest) => {
      calls.previews.push(request)
      return Promise.resolve(calls.preview)
    },
    firstLaunchConfirm: (token: string) => {
      calls.confirms.push(token)
      return Promise.resolve(DONE)
    },
    dispatch: (action: unknown) => {
      calls.dispatched.push(action)
      return Promise.resolve()
    },
    closeOverlay: () => void calls.closed++,
    openOverlay: (request: unknown) => void calls.opened.push(request)
  }),
  useSnapshot: () => ({ state: world.state })
}))

import { FirstLaunchSheet } from './FirstLaunchSheet'

const state = (): SidebarState => createInitialState(ctx)

describe('what the choices of the guide record', () => {
  it('records nothing for a choice left as it was', () => {
    expect(firstLaunchActions(NO_CHOICES, state())).toEqual([])
  })

  it('records the appearance and the blocker in the settings (the blocker writes its alias too)', () => {
    expect(firstLaunchActions({ ...NO_CHOICES, appearance: 'dark', blocker: false }, state())).toEqual([{ type: 'settings/update', patch: { interfaceAppearance: 'dark', blockAds: false, blockTrackers: false } }])
  })

  it('records the second switch of the protection step: the cookie banners, alone or with the blocker', () => {
    // The search in the text of the pages: nothing is written while it is left alone, and it is off until turned on.
    expect(firstLaunchActions({ ...NO_CHOICES, pageText: true }, state())).toEqual([{ type: 'settings/update', patch: { pageContentIndex: true } }])
    expect(NO_CHOICES.pageText).toBeNull()
    expect(firstLaunchActions({ ...NO_CHOICES, cookieBanners: false }, state())).toEqual([{ type: 'settings/update', patch: { blockCookieBanners: false } }])
    expect(firstLaunchActions({ ...NO_CHOICES, cookieBanners: true, blocker: true }, state())).toEqual([{ type: 'settings/update', patch: { blockAds: true, blockTrackers: true, blockCookieBanners: true } }])
  })

  it('gives the colour chosen to the space on screen, every colour of its gradient', () => {
    const s = state()
    const space = s.spaces.find((sp) => sp.id === s.activeSpaceId)!
    const [action] = firstLaunchActions({ ...NO_CHOICES, color: 'bluegreen' }, s)
    const hex = FIRST_LAUNCH_COLORS.find((color) => color.id === 'bluegreen')!.hex
    expect(action).toEqual({ type: 'space/update', id: space.id, patch: { theme: { baseColors: space.theme.baseColors.map(() => hex) } } })
  })
})

describe('the import the guide asks for', () => {
  it('is none without a browser, or with nothing of it ticked', () => {
    expect(firstLaunchRequest(NO_CHOICES)).toBeNull()
    expect(firstLaunchRequest({ ...NO_CHOICES, source: 'chrome', categories: [] })).toBeNull()
  })

  it('names the browser, its profile and what to bring', () => {
    expect(firstLaunchRequest({ ...NO_CHOICES, source: 'chrome', profile: 'Default', categories: ['bookmarks'] })).toEqual({ source: 'chrome', profile: 'Default', categories: ['bookmarks'] })
    expect(firstLaunchRequest({ ...NO_CHOICES, source: 'arc', categories: ['sidebar', 'history'] })).toEqual({ source: 'arc', categories: ['sidebar', 'history'] })
  })

  it('is read, then carried out with the key of its preview', async () => {
    const api = { firstLaunchPreview: vi.fn(async () => PREVIEW), firstLaunchConfirm: vi.fn(async () => DONE) }
    expect(await runFirstLaunchImport(api, { source: 'chrome', categories: ['bookmarks'] })).toBe(DONE)
    expect(api.firstLaunchConfirm).toHaveBeenCalledWith(PREVIEW.token)
  })

  it('is not carried out when its preview has nothing to import or is refused: the answer is the preview', async () => {
    const refused: ImportReport = { ok: false, message: 'Accès refusé.', bookmarks: 0, folders: 0, history: 0, skipped: 0, needsDiskAccess: true }
    const api = { firstLaunchPreview: vi.fn(async () => refused), firstLaunchConfirm: vi.fn(async () => DONE) }
    expect(await runFirstLaunchImport(api, { source: 'safari', categories: ['bookmarks'] })).toBe(refused)
    expect(api.firstLaunchConfirm).not.toHaveBeenCalled()
  })
})

describe('the sheet', () => {
  // The sheet is the shared `Sheet`: what it holds is in its children, and its foot in two props (`footStart`, `actions`).
  const elementsOf = (node: ReactNode): ReactElement<Record<string, unknown>>[] => {
    if (Array.isArray(node)) return node.flatMap(elementsOf)
    if (!isValidElement(node)) return []
    const element = node as ReactElement<Record<string, unknown>>
    return [element, ...[element.props['children'], element.props['footStart'], element.props['actions'], element.props['tools']].flatMap((part) => elementsOf(part as ReactNode))]
  }
  const draw = () => {
    hooks.cursor = 0
    return elementsOf(FirstLaunchSheet())
  }
  /** What is drawn, as markup: the sheet itself is left out (its focus scope needs a real document), what it holds is not. */
  const markupOf = () => renderToStaticMarkup(createElement('div', null, ...draw().filter((element) => element.type !== Sheet)))
  const settle = () => new Promise<void>((done) => setImmediate(done))
  const textOf = (element: ReactElement<Record<string, unknown>>): string => renderToStaticMarkup(element).replace(/<[^>]+>/g, '')
  const button = (label: string) => {
    const found = draw().find((element) => (element.type === 'button' || element.type === Button) && textOf(element) === label)
    expect(found, label).toBeDefined()
    return found!.props['onClick'] as () => unknown
  }
  // A card of step 1 is a `ChoiceCard` (its name, whether it is chosen, what choosing it does).
  const radioOf = (name: string) => {
    const card = draw().find((element) => 'onChoose' in element.props && element.props['name'] === name)
    expect(card, name).toBeDefined()
    return card!.props['onChoose'] as () => void
  }

  beforeEach(() => {
    setLanguage('fr')
    hooks.active = true
    hooks.slots = []
    world.state = state()
    calls.dispatched.length = 0
    calls.previews.length = 0
    calls.confirms.length = 0
    calls.closed = 0
    calls.opened.length = 0
    calls.preview = PREVIEW
  })
  afterEach(() => {
    hooks.active = false
    setLanguage('fr')
  })

  it('lists the browsers found, not the sources that are only a file to choose, and offers to bring nothing', async () => {
    draw()
    await settle()
    const markup = markupOf()
    expect(markup).toContain('Google Chrome')
    expect(markup).not.toContain('Fichier de signets (HTML)')
    expect(markup).toContain(t('first-launch.commencer-vide'))
  })

  // « Suivant » replaced what the sheet showed without a word to a screen reader: one region that stays announces the title of the step now drawn.
  it('announces the title of the step in one region that stays, and keeps the focus on the main button (mockups T01 to T03)', async () => {
    draw()
    await settle()
    const region = () => draw().find((element) => element.props['className'] === 'fl-head')!
    const main = () => draw().find((element) => element.type === Button && element.props['variant'] === 'primary')!
    expect(region().props['aria-live']).toBe('polite')
    for (const step of [1, 2, 3]) {
      expect(textOf(region())).toContain(t(`first-launch.etape-${step}-titre` as 'first-launch.etape-1-titre'))
      expect(main().props['autoFocus']).toBe(true)
      expect(main().props['dataAction']).toBe('first-launch-main')
      if (step < 3) button(t('first-launch.suivant'))()
    }
  })

  // The one welcome of a first launch: what Lucium can do is one click from its last step.
  it('offers « Découvrir » at the last step only, and opens it', async () => {
    draw()
    await settle()
    for (const step of [1, 2]) {
      expect(markupOf(), `step ${step}`).not.toContain(t('discover.lien-bienvenue'))
      button(t('first-launch.suivant'))()
    }
    button(t('discover.lien-bienvenue'))()
    expect(calls.opened).toEqual([DISCOVER_REQUEST])
  })

  // Guard: the last button records the choices and runs the import chosen. Without it (the sheet before), it only closed: nothing was imported.
  it('imports the browser chosen with the import service, and records the appearance chosen', async () => {
    draw()
    await settle()
    radioOf('Google Chrome')()
    button(t('first-launch.suivant'))()
    // The appearance is the segmented selector of § 11, not a drop-down.
    const looks = draw().find((element) => element.type === Segmented)!
    expect((looks.props['options'] as Array<{ value: string }>).map((option) => option.value)).toEqual(['auto', 'light', 'dark'])
    ;(looks.props['onChange'] as (value: string) => void)('dark')
    button(t('first-launch.suivant'))()
    await button(t('first-launch.importer-et-commencer'))()
    await settle()
    expect(calls.dispatched).toContainEqual({ type: 'settings/update', patch: { interfaceAppearance: 'dark' } })
    expect(calls.previews).toEqual([{ source: 'chrome', profile: 'Default', categories: ['bookmarks', 'history'] }])
    expect(calls.confirms).toEqual([PREVIEW.token])
    // The answer of the import is shown, and the sheet stays open until « Terminé ».
    expect(markupOf()).toContain(DONE.message)
    expect(calls.closed).toBe(0)
  })

  it('imports the profile chosen in the drop-down of the browser, named by its visible label', async () => {
    draw()
    await settle()
    radioOf('Google Chrome')()
    const menu = draw().find((element) => element.type === Select)!
    expect(menu.props['labelledBy']).toBe('first-launch-profile-label')
    expect(menu.props['value']).toBe('Default')
    expect((menu.props['options'] as Array<{ value: string; label: string }>).map((option) => [option.value, option.label])).toEqual([['Default', 'Personne 1'], ['Profile 1', 'Travail']])
    ;(menu.props['onChange'] as (value: string) => void)('Profile 1')
    expect(draw().find((element) => element.type === Select)!.props['value']).toBe('Profile 1')
    button(t('first-launch.suivant'))()
    button(t('first-launch.suivant'))()
    await button(t('first-launch.importer-et-commencer'))()
    await settle()
    expect(calls.previews).toEqual([{ source: 'chrome', profile: 'Profile 1', categories: ['bookmarks', 'history'] }])
  })

  it('without a browser chosen, records the choices and closes, importing nothing', async () => {
    draw()
    await settle()
    button(t('first-launch.suivant'))()
    button(t('first-launch.suivant'))()
    // The « Vie privée » step has three switches (mockup Y06): the blocker, the cookie banners, the search in the text of the pages (off).
    const switches = draw().filter((element) => element.type === Switch)
    expect(switches.map((one) => one.props['label'])).toEqual([t('first-launch.etape-3-blocker'), t('settings.bloquer-les-bannieres-de-cookies'), t('page-text.retrouver-une-page')])
    expect(switches[2]!.props['checked']).toBe(false)
    ;(switches[0]!.props['onChange'] as (checked: boolean) => void)(false)
    ;(switches[1]!.props['onChange'] as (checked: boolean) => void)(false)
    await button(t('first-launch.c-est-pret'))()
    expect(calls.dispatched).toEqual([{ type: 'settings/update', patch: { blockAds: false, blockTrackers: false, blockCookieBanners: false } }])
    expect(calls.previews).toEqual([])
    expect(calls.closed).toBe(1)
  })

  it('« Plus tard » records nothing', async () => {
    draw()
    await settle()
    radioOf('Google Chrome')()
    button(t('first-launch.plus-tard'))()
    expect(calls.dispatched).toEqual([])
    expect(calls.previews).toEqual([])
    expect(calls.closed).toBe(1)
  })

  it('names its colours, in the language of the interface (VoiceOver read the identifiers)', async () => {
    for (const language of ['fr', 'en'] as const) {
      setLanguage(language)
      hooks.slots = []
      draw()
      await settle()
      button(t('first-launch.suivant'))()
      const chips = draw().filter((element) => element.type === 'button' && String(element.props['className']).includes('color-chip'))
      expect(chips.map((chip) => chip.props['aria-label'])).toEqual([t('first-launch.couleur-actuelle'), t('first-launch.couleur-rouge'), t('first-launch.couleur-bleu-vert'), t('first-launch.couleur-violet'), t('first-launch.couleur-jaune')])
      for (const chip of chips) expect(chip.props['type'], language).toBe('button')
    }
  })

  // The questions that set up the rest are no box of the last step any more (§ 11): the menu and the Settings offer them.
  it('ends on its last step without a box for the questions, and opens nothing after it', async () => {
    draw()
    await settle()
    button(t('first-launch.suivant'))()
    button(t('first-launch.suivant'))()
    expect(draw().some((element) => element.type === 'input' && element.props['type'] === 'checkbox')).toBe(false)
    await button(t('first-launch.c-est-pret'))()
    expect(calls.closed).toBe(1)
    expect(calls.opened).toEqual([])
  })

  it('« Plus tard » opens nothing', async () => {
    draw()
    await settle()
    button(t('first-launch.suivant'))()
    button(t('first-launch.suivant'))()
    button(t('first-launch.plus-tard'))()
    expect(calls.opened).toEqual([])
    expect(calls.dispatched).toEqual([])
  })

  it('shows no French in English', async () => {
    setLanguage('en')
    draw()
    await settle()
    const markup = markupOf()
    expect(markup).toContain('Start fresh')
    expect(markup).toContain('Step 1 of 3')
    expect(markup).not.toMatch(/Suivant|Retour|Couleur|profil|espace|Étape/)
  })
})
