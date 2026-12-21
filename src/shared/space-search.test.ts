import { describe, expect, it } from 'vitest'
import { SEARCH_ENGINES, defaultSettings } from './model'
import { PRIVATE_PROFILE_ID, activeSearch, automationSearchUrl, spaceSearch } from './profiles'
import { createInitialState, normalize, reduce, type Action } from './sidebar'

const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
const run = (state: ReturnType<typeof createInitialState>, ...actions: Action[]) => actions.reduce((s, a) => reduce(s, a, ctx), state)

const DEFAULT = 'https://default.example/?q=%s'
const PROFILE = 'https://profile.example/?q=%s'
const ENGINE = SEARCH_ENGINES[1]!.url

function twoSpaces() {
  const base = createInitialState(ctx)
  const settings = { ...defaultSettings(), searchUrlTemplate: DEFAULT, profiles: { work: { searchUrlTemplate: PROFILE } } }
  const [first] = base.spaces
  const second = { ...first!, id: 'second', profileId: 'work' }
  const third = { ...first!, id: 'third', profileId: 'work' }
  return { ...base, settings, spaces: [first!, second, third], activeSpaceId: 'second' }
}

describe('the search engine of a space', () => {
  it('uses the engine of the space when it has one (command bar and address bar)', () => {
    const state = run(twoSpaces(), { type: 'space/search', id: 'second', url: ENGINE })
    expect(activeSearch(state).url).toBe(ENGINE)
    expect(spaceSearch(state, 'second').url).toBe(ENGINE)
  })

  it('follows the profile, then the default, without an engine of its own or once put back', () => {
    const state = twoSpaces()
    expect(activeSearch(state).url).toBe(PROFILE)
    expect(spaceSearch(state, state.spaces[0]!.id).url).toBe(DEFAULT)
    const set = run(state, { type: 'space/search', id: 'second', url: ENGINE })
    const back = run(set, { type: 'space/search', id: 'second', url: null })
    expect(activeSearch(back).url).toBe(PROFILE)
    expect(back.spaces.find((s) => s.id === 'second')).not.toHaveProperty('searchUrlTemplate')
  })

  it('leaves the other space of the same profile alone', () => {
    const state = run(twoSpaces(), { type: 'space/search', id: 'second', url: ENGINE })
    expect(spaceSearch(state, 'third').url).toBe(PROFILE)
  })

  it('keeps the private engine of private windows', () => {
    const base = twoSpaces()
    const state = {
      ...base,
      settings: { ...base.settings, privateSearchUrlTemplate: 'https://private.example/?q=%s' },
      spaces: base.spaces.map((s) => (s.id === 'second' ? { ...s, profileId: PRIVATE_PROFILE_ID, searchUrlTemplate: ENGINE } : s))
    }
    expect(activeSearch(state).url).toBe('https://private.example/?q=%s')
  })

  it('refuses a value out of the list and without %s', () => {
    const state = twoSpaces()
    expect(run(state, { type: 'space/search', id: 'second', url: 'https://nope.example/' })).toBe(state)
    expect(run(state, { type: 'space/search', id: 'second', url: 'javascript:%s' })).toBe(state)
    expect(run(state, { type: 'space/search', id: 'unknown', url: ENGINE })).toBe(state)
  })

  it('accepts an https address with %s and survives a reload of the state', () => {
    const state = run(twoSpaces(), { type: 'space/search', id: 'second', url: 'https://mine.example/?q=%s' })
    expect(spaceSearch(normalize(state), 'second').url).toBe('https://mine.example/?q=%s')
  })

  it('drops a hand-edited engine that is not valid when the state is read', () => {
    const state = twoSpaces()
    const bad = { ...state, spaces: state.spaces.map((s) => (s.id === 'second' ? { ...s, searchUrlTemplate: 'https://nope.example/' } : s)) }
    expect(spaceSearch(normalize(bad), 'second').url).toBe(PROFILE)
  })

  it('keeps the engine of the profile for the lucium:// automations, whatever the space has', () => {
    const state = run(twoSpaces(), { type: 'space/search', id: 'second', url: ENGINE })
    expect(activeSearch(state).url).toBe(ENGINE)
    expect(automationSearchUrl(state)).toBe(PROFILE)
  })
})
