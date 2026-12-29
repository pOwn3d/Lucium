import { afterEach, describe, expect, it, vi } from 'vitest'
import { askAndClear, type ClearEverythingDeps } from './clear-everything'
import { createInitialState, reduce } from '@shared/sidebar'
import type { ClearSheet } from '@shared/clear-all'
import { t } from '@shared/i18n'

afterEach(() => vi.restoreAllMocks())

const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
const single = createInitialState(ctx)
const several = reduce(single, { type: 'space/create', name: 'Pro', emoji: '💼', hue: 10, profileName: 'Travail' }, ctx)

function setup(answer: number, over: Partial<ClearEverythingDeps> = {}, state = single) {
  const log: string[] = []
  const asked: Array<{ buttons: string[]; defaultId: number; cancelId: number; message: string }> = []
  const deps: ClearEverythingDeps = {
    state: () => state,
    isPrivate: () => false,
    ask: async (options) => (asked.push(options), answer),
    run: async (kind, scope) => void log.push(`run:${kind}:${scope}`),
    openWindow: () => void log.push('window'),
    notify: (message) => void log.push(`notice:${message}`),
    ...over
  }
  return { deps, log, asked }
}

describe('« Tout effacer » and « Nouvelle identité »', () => {
  it('asks first, with Cancel as the default button, and erases nothing when the answer is no', async () => {
    const { deps, log, asked } = setup(1)
    expect(await askAndClear('everything', deps)).toBe('cancelled')
    expect(log).toEqual([])
    expect(asked[0]!.buttons).toEqual(['Tout effacer', 'Annuler'])
    expect([asked[0]!.defaultId, asked[0]!.cancelId]).toEqual([1, 1])
  })

  it('erases the profile in front on the first button, and tells it', async () => {
    const { deps, log } = setup(0)
    expect(await askAndClear('everything', deps)).toBe('done')
    expect(log).toEqual(['run:everything:profile', 'notice:Données effacées.'])
  })

  it('erases every profile when the confirmation offers it and the user takes it', async () => {
    const { deps, log, asked } = setup(1, {}, several)
    expect(asked).toEqual([])
    expect(await askAndClear('everything', deps)).toBe('done')
    expect(log[0]).toBe('run:everything:all')
    expect(asked[0]!.buttons).toEqual(['Tout effacer', 'Effacer tous les profils', 'Annuler'])
  })

  it('opens a new window after a new identity, and not after a plain erasure', async () => {
    const identity = setup(0)
    await askAndClear('identity', identity.deps)
    expect(identity.log).toEqual(['run:identity:profile', 'window', 'notice:Nouvelle identité prête.'])
    const plain = setup(0)
    await askAndClear('everything', plain.deps)
    expect(plain.log).not.toContain('window')
  })

  it('tells the error and opens no window when the erasure failed', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { deps, log } = setup(0, { run: async () => Promise.reject(new Error('Impossible de nettoyer le profil default.')) })
    expect(await askAndClear('identity', deps)).toBe('failed')
    expect(log).toEqual(['notice:Impossible de nettoyer le profil default.'])
    expect(error).toHaveBeenCalledTimes(1)
  })

  it('does nothing in a private window and says why, without asking', async () => {
    const { deps, log, asked } = setup(0, { isPrivate: () => true })
    expect(await askAndClear('everything', deps)).toBe('refused')
    expect(asked).toEqual([])
    expect(log).toHaveLength(1)
    expect(log[0]).toContain('fenêtre privée')
  })
})

describe('the sheet of « Tout effacer » with its period and its boxes', () => {
  const counts = async () => ({ pages: { hour: 3, today: 9, week: 40, all: 214 }, cookieSites: 12, cacheBytes: 2048, settingSites: null })
  const picked = { scope: 'profile', period: 'hour', history: true, siteData: false, cache: false, siteSettings: false } as const

  it('shows the quantities of each scope, and runs what was chosen, bounded at the moment the sheet opened', async () => {
    const runs: unknown[] = []
    const sheets: unknown[] = []
    const { deps, log } = setup(0, { counts, now: () => 5000, run: async (...args) => void runs.push([args[1], args[3]]), ask: async (_options, sheet) => (sheets.push(sheet), { choice: picked }) }, several)
    expect(await askAndClear('everything', deps)).toBe('done')
    expect(sheets[0]).toMatchObject({ scopes: [{ scope: 'profile', cookieSites: 12, pages: { all: 214 } }, { scope: 'all' }] })
    expect(runs).toEqual([['profile', { ...picked, now: 5000 }]])
    expect(log).toEqual([`notice:${t('history-days.periode-heure-oubliee')}`])
  })

  it('says that the settings of the sites stay where the erasure leaves them, and refuses an answer that would take them', async () => {
    const sheets: Array<ClearSheet | undefined> = []
    const whole = { scope: 'profile', period: 'all', history: true, siteData: true, cache: true, siteSettings: true } as const
    const ask = async (_options: unknown, sheet?: ClearSheet) => (sheets.push(sheet), { choice: whole })
    const left = setup(0, { counts, ask }, several)
    expect(await askAndClear('everything', left.deps)).toBe('cancelled')
    expect(sheets[0]?.scopes[0]?.note).toContain(t('clear-all.note-reglages-des-sites-communs'))
    // The only profile there is: nothing is shared with another one.
    const alone = setup(0, { counts: async () => ({ ...(await counts()), settingSites: 2 }), ask })
    expect(await askAndClear('everything', alone.deps)).toBe('done')
    expect(sheets[1]?.scopes[0]?.note).not.toContain(t('clear-all.note-reglages-des-sites-communs'))
  })

  it('erases nothing when the sheet is closed, or answers with what it may not', async () => {
    for (const choice of [null, { ...picked, cache: true }]) {
      const { deps, log } = setup(0, { counts, ask: async () => ({ choice }) })
      expect(await askAndClear('everything', deps)).toBe('cancelled')
      expect(log).toEqual([])
    }
  })

  it('asks without the sheet, and says why in the log, when the quantities cannot be read', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const sheets: unknown[] = []
    const { deps, log } = setup(0, { counts: async () => Promise.reject(new Error('no session')), ask: async (_options, sheet) => (sheets.push(sheet), 1) })
    expect(await askAndClear('everything', deps)).toBe('cancelled')
    expect(sheets).toEqual([undefined])
    expect(log).toEqual([])
    expect(error).toHaveBeenCalledTimes(1)
  })

  it('keeps « Nouvelle identité » as it was: no sheet, no quantities', async () => {
    const asked = vi.fn(counts)
    const { deps } = setup(1, { counts: asked })
    await askAndClear('identity', deps)
    expect(asked).not.toHaveBeenCalled()
  })
})

// The space can change while the question is on screen (keyboard shortcut): what goes is what was announced, never the profile then in front.
describe('the profiles announced by the question', () => {
  const work = several.spaces.find((space) => space.profileId !== 'default')!
  const home = several.spaces.find((space) => space.profileId === 'default')!
  const counts = async () => ({ pages: { hour: 0, today: 0, week: 0, all: 1 }, cookieSites: 1, cacheBytes: 1, settingSites: null })
  const all = { history: true, siteData: true, cache: true, siteSettings: false, period: 'all' } as const

  const answered = async (kind: 'everything' | 'identity', scope: 'profile' | 'all', drawn: boolean) => {
    let state = { ...several, activeSpaceId: home.id }
    const erased: unknown[] = []
    const counted: unknown[] = []
    const { deps } = setup(0, {
      state: () => state,
      counts: async (profiles) => (counted.push(profiles), counts()),
      run: async (_kind, _scope, _kept, _request, profiles) => void erased.push(profiles),
      ask: async () => {
        state = { ...state, activeSpaceId: work.id }
        return drawn ? { choice: { scope, ...all } } : scope === 'all' ? 1 : 0
      }
    })
    await askAndClear(kind, deps)
    return { erased, counted }
  }

  for (const drawn of [true, false]) {
    it(`erases the profile of the opening, ${drawn ? 'from the sheet' : 'from the box of the system'}`, async () => {
      expect((await answered('everything', 'profile', drawn)).erased).toEqual([['default']])
    })

    it(`erases the profiles of the opening with « every profile », ${drawn ? 'from the sheet' : 'from the box of the system'}`, async () => {
      expect((await answered('everything', 'all', drawn)).erased).toEqual([['default', work.profileId]])
    })
  }

  it('gives the new identity to the profile of the opening', async () => {
    expect((await answered('identity', 'profile', false)).erased).toEqual([['default']])
  })

  it('counts the very profiles it will erase', async () => {
    expect((await answered('everything', 'profile', true)).counted).toEqual([['default'], ['default', work.profileId]])
  })
})
