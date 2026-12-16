import { describe, expect, it } from 'vitest'
import { COOKIE_SITES_MAX, cleanCookieSites, cookieBannersMayAct, cookieChoiceFor, cookieChoicePatch, generalCookieChoice, siteCookieChoiceOf, withSiteCookieChoice } from './cookie-choice'
import { defaultSettings, type Settings } from './model'
import { createInitialState, reduce, type Ctx } from './sidebar'
import { restoredState } from './sidebar-state'

const context = (): Ctx => {
  let n = 0
  return { now: 1, newId: () => `id${++n}` }
}
const settings = (patch: Partial<Settings> = {}): Settings => ({ ...defaultSettings(), ...patch })

describe('the general choice', () => {
  it('is « Refuser pour moi » on a new profile', () => {
    expect(generalCookieChoice(defaultSettings())).toBe('refuse')
  })

  it.each([
    [true, 'hide'],
    [false, 'leave']
  ] as const)('is what a profile made before did (banners %s): %s', (blockCookieBanners, choice) => {
    const saved = { ...createInitialState(context()), settings: { blockCookieBanners } }
    expect(generalCookieChoice(restoredState(saved)!.settings)).toBe(choice)
  })

  it('hides, and clicks nothing, when the saved value is damaged', () => {
    const state = createInitialState(context())
    const saved = { ...state, settings: { ...state.settings, refuseCookieBanners: 'yes' } }
    expect(generalCookieChoice(restoredState(saved)!.settings)).toBe('hide')
  })

  it('is written as the two switches, and « Laisser » keeps the refusal for the switch turned back on', () => {
    for (const choice of ['refuse', 'hide', 'leave'] as const) expect(generalCookieChoice({ ...settings(), ...cookieChoicePatch(choice) })).toBe(choice)
    expect(cookieChoicePatch('leave')).toEqual({ blockCookieBanners: false })
  })
})

describe('the choice of a site', () => {
  const sites = { 'news.test': 'leave', 'shop.news.test': 'hide' } as const

  it('is its own, else its parent domain\'s, else none', () => {
    expect(siteCookieChoiceOf(sites, 'https://www.news.test/a')).toBe('leave')
    expect(siteCookieChoiceOf(sites, 'https://shop.news.test/')).toBe('hide')
    expect(siteCookieChoiceOf(sites, 'https://other.test/')).toBeNull()
    expect(siteCookieChoiceOf(sites, 'file:///tmp/a.html')).toBeNull()
    expect(siteCookieChoiceOf({}, 'https://constructor/')).toBeNull()
  })

  it('wins over the general one, and a site where blocking is off is left alone', () => {
    expect(cookieChoiceFor(settings({ cookieBannerSites: { ...sites } }), 'https://news.test/')).toBe('leave')
    expect(cookieChoiceFor(settings({ cookieBannerSites: { ...sites } }), 'https://other.test/')).toBe('refuse')
    expect(cookieChoiceFor(settings({ blockExceptions: ['other.test'] }), 'https://other.test/')).toBe('leave')
  })

  it('lets the guard act when a site asks for it with the general choice at « Laisser »', () => {
    expect(cookieBannersMayAct(settings({ blockCookieBanners: false }))).toBe(false)
    expect(cookieBannersMayAct(settings({ blockCookieBanners: false, cookieBannerSites: { 'a.test': 'leave' } }))).toBe(false)
    expect(cookieBannersMayAct(settings({ blockCookieBanners: false, cookieBannerSites: { 'a.test': 'refuse' } }))).toBe(true)
  })

  it('is set and taken back', () => {
    const set = withSiteCookieChoice({}, 'https://www.News.test/x', 'refuse')
    expect(set).toEqual({ 'news.test': 'refuse' })
    expect(withSiteCookieChoice(set, 'm.news.test', null)).toEqual({})
    expect(withSiteCookieChoice(set, 'news.test', 'accept')).toEqual(set)
    expect(withSiteCookieChoice(set, 'not a host', 'hide')).toEqual(set)
  })

  it('refuses a new site once the list is full, not a change of one on it', () => {
    const full = Object.fromEntries(Array.from({ length: COOKIE_SITES_MAX }, (_, i) => [`s${i}.test`, 'hide' as const]))
    expect(withSiteCookieChoice(full, 'new.test', 'leave')).toEqual(full)
    expect(withSiteCookieChoice(full, 's1.test', 'leave')['s1.test']).toBe('leave')
    expect(Object.keys(cleanCookieSites({ ...full, 'new.test': 'leave' }))).toHaveLength(COOKIE_SITES_MAX)
  })

  it('reads a saved list: hosts and known choices only', () => {
    expect(cleanCookieSites({ 'www.A.test': 'hide', 'b.test': 'accept', 'c d': 'leave' })).toEqual({ 'a.test': 'hide' })
    expect(cleanCookieSites(['a.test'])).toEqual({})
  })

  it('is written by the reducer, and not from a private tab', () => {
    const ctx = context()
    const state = createInitialState(ctx)
    const next = reduce(state, { type: 'cookies/site', site: 'news.test', choice: 'leave' }, ctx)
    expect(next.settings.cookieBannerSites).toEqual({ 'news.test': 'leave' })
    const space = state.activeSpaceId
    const withTab = { ...state, tabs: [{ id: 'p', spaceId: space, url: 'https://news.test/', title: '', pinned: false, createdAt: 1, lastActiveAt: 1, private: true }] }
    expect(reduce(withTab as typeof state, { type: 'cookies/site', site: 'news.test', choice: 'leave', tabId: 'p' }, ctx).settings.cookieBannerSites).toEqual({})
  })
})
