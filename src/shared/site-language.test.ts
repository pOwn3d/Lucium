import { describe, expect, it } from 'vitest'
import { anyPrivacy, privacyOptionsOf } from './privacy'
import { privateAction } from './private-window'
import { createInitialState, reduce, type Action } from './sidebar'
import { cleanSiteLanguage, SITE_LANGUAGE_MAX, siteLanguageOf, withSiteAcceptLanguage, withSiteLanguage } from './site-language'

describe('the language asked of one site', () => {
  it('is off until a site has a choice: no header hook option', () => {
    expect(anyPrivacy(privacyOptionsOf({ siteLanguage: {} }))).toBe(false)
    expect(privacyOptionsOf({})).not.toHaveProperty('siteLanguage')
    expect(anyPrivacy(privacyOptionsOf({ siteLanguage: { 'example.org': 'de' } }))).toBe(true)
  })

  it('rewrites the header of the chosen site and its subdomains only, whatever the case of the old name', () => {
    const headers = { 'accept-language': 'fr-FR', Accept: '*/*' }
    expect(withSiteAcceptLanguage({ 'example.org': 'de' }, 'https://www.example.org/a', headers)).toEqual({ Accept: '*/*', 'Accept-Language': 'de' })
    expect(withSiteAcceptLanguage({ 'example.org': 'de' }, 'wss://live.example.org/s', headers)).toEqual({ Accept: '*/*', 'Accept-Language': 'de' })
    expect(withSiteAcceptLanguage({ 'example.org': 'de' }, 'https://tracker.net/a', headers)).toBe(headers)
  })

  it('keeps and forgets a choice, and refuses an unknown language', () => {
    const chosen = withSiteLanguage({}, 'https://www.example.org/x', 'ja')
    expect(chosen).toEqual({ 'example.org': 'ja' })
    expect(withSiteLanguage(chosen, 'example.org', 'de\r\nX: 1')).toEqual(chosen)
    expect(withSiteLanguage(chosen, 'example.org', null)).toEqual({})
    expect(siteLanguageOf({}, 'https://constructor/')).toBeNull()
  })

  it('cleans a saved file', () => {
    expect(cleanSiteLanguage(JSON.parse('{"WWW.Example.org":"es","a.net":"xx","__proto__":"de"}'))).toEqual({ 'example.org': 'es' })
    const many = Object.fromEntries(Array.from({ length: SITE_LANGUAGE_MAX + 5 }, (_, i) => [`s${i}.net`, 'de']))
    expect(Object.keys(cleanSiteLanguage(many))).toHaveLength(SITE_LANGUAGE_MAX)
  })
})

describe('« Celle de Lucium » on a subdomain that follows its parent', () => {
  const chosen = withSiteLanguage({}, 'example.org', 'de')

  it('gives that subdomain Lucium\'s language again and leaves the parent its choice, also after a restart', () => {
    for (const before of [chosen, withSiteLanguage(chosen, 'fr.example.org', 'ja')]) {
      const after = cleanSiteLanguage(withSiteLanguage(before, 'https://fr.example.org/a', null))
      expect(siteLanguageOf(after, 'https://fr.example.org/')).toBeNull()
      expect(siteLanguageOf(after, 'https://a.fr.example.org/')).toBeNull()
      expect(siteLanguageOf(after, 'https://example.org/')).toBe('de')
      const headers = { 'Accept-Language': 'fr' }
      expect(withSiteAcceptLanguage(after, 'https://fr.example.org/', headers)).toBe(headers)
    }
  })

  it('takes a language again, and keeps nothing once the parent is forgotten', () => {
    const followsLucium = withSiteLanguage(chosen, 'fr.example.org', null)
    expect(siteLanguageOf(withSiteLanguage(followsLucium, 'fr.example.org', 'es'), 'https://fr.example.org/')).toBe('es')
    expect(withSiteLanguage(followsLucium, 'example.org', null)).toEqual({})
    expect(cleanSiteLanguage({ 'fr.example.org': '' })).toEqual({})
  })
})

describe('the action behind the choice', () => {
  const ctx = { now: 1, newId: () => 'id' }
  const action: Action = { type: 'language/site', site: 'example.org', language: 'de' }

  it('writes nothing from a private tab', () => {
    const start = createInitialState(ctx)
    const withPrivate = { ...start, tabs: [{ id: 'p1', private: true, url: 'https://example.org/' }] } as unknown as typeof start
    expect(reduce(withPrivate, { ...action, tabId: 'p1' }, ctx)).toBe(withPrivate)
    expect(reduce(withPrivate, action, ctx).settings.siteLanguage).toEqual({ 'example.org': 'de' })
  })

  it('is let through by a private window, whose choices last as long as it does', () => {
    expect(privateAction(action)).toEqual(action)
  })
})
