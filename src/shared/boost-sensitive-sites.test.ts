// Shape of the static list of sensitive sites (banks, mail, health…) used to warn before a shared Tweak is imported.
// The file is only read here: the list is never updated over the network.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isWideHost } from '../main/shell/boost-host'
import { isBroadTweakTarget, isSensitiveHost, normalizeHost } from './boost-sensitive-sites'

const CATEGORIES = ['banking', 'messaging', 'health', 'administration', 'password-managers']
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*$/

const raw = readFileSync(new URL('./boost-sensitive-sites.json', import.meta.url), 'utf8')

describe('boost-sensitive-sites.json', () => {
  const data = JSON.parse(raw) as Record<string, unknown>

  it('has exactly the five categories, each a non-empty list of strings', () => {
    expect(Object.keys(data).sort()).toEqual([...CATEGORIES].sort())
    for (const id of CATEGORIES) {
      const list = data[id]
      expect(Array.isArray(list) && list.length > 0, id).toBe(true)
      for (const entry of list as unknown[]) expect(typeof entry, id).toBe('string')
    }
  })

  const all = Object.entries(data).flatMap(([id, list]) => (list as string[]).map((host) => ({ id, host })))

  it('holds lower-case host names, without wildcard or leading dot', () => {
    for (const { id, host } of all) {
      expect(host, `${id}: ${host}`).not.toMatch(/[*]|^\./)
      expect(host, `${id}: ${host}`).toBe(host.toLowerCase())
      expect(HOST.test(host), `${id}: ${host}`).toBe(true)
    }
  })

  it('has no duplicate across categories and stays under 200 entries', () => {
    const hosts = all.map((e) => e.host)
    expect(new Set(hosts).size).toBe(hosts.length)
    expect(hosts.length).toBeLessThan(200)
  })

  it('has no wide host (public suffix) that a Tweak could not target', () => {
    for (const { id, host } of all) expect(isWideHost(host), `${id}: ${host}`).toBe(false)
  })
})

describe('isSensitiveHost', () => {
  it('matches a listed domain and its subdomains', () => {
    expect(isSensitiveHost('paypal.com')).toBe(true)
    expect(isSensitiveHost('login.paypal.com')).toBe(true)
    expect(isSensitiveHost('a.b.paypal.com')).toBe(true)
    expect(isSensitiveHost('www.caisse-epargne.fr')).toBe(true)
  })

  it('never matches by substring or by prefix', () => {
    for (const host of ['maboutique-paypal.com', 'paypal.com.evil.fr', 'evilpaypal.com', 'paypal.community', 'xpaypal.com', 'paypal.co'])
      expect(isSensitiveHost(host), host).toBe(false)
  })

  it('normalizes case, trailing dot, port and internationalised names', () => {
    expect(isSensitiveHost('PayPal.COM')).toBe(true)
    expect(isSensitiveHost('paypal.com.')).toBe(true)
    expect(isSensitiveHost('paypal.com:8443')).toBe(true)
    expect(isSensitiveHost('Login.PayPal.com.:443')).toBe(true)
    expect(isSensitiveHost('bücher.example', ['xn--bcher-kva.example'])).toBe(true)
    expect(isSensitiveHost('xn--bcher-kva.example.evil.fr', ['xn--bcher-kva.example'])).toBe(false)
  })

  it('refuses what is not a bare host', () => {
    for (const host of ['', ' ', 'paypal.com/login', 'evil.fr@paypal.com', 'https://paypal.com', 'a b.paypal.com', '?paypal.com', '[paypal.com', 'paypal.com:99999'])
      expect(isSensitiveHost(host), host).toBe(false)
  })

  it('knows the corrected domains', () => {
    expect(isSensitiveHost('moncompteformation.gouv.fr')).toBe(true)
    expect(isSensitiveHost('messagerie.orange.fr')).toBe(true)
    expect(isSensitiveHost('mon-compte-formation.gouv.fr')).toBe(false)
    expect(isSensitiveHost('webmail.orange.fr')).toBe(false)
  })
})

describe('normalizeHost', () => {
  it('returns an empty name (so never a match) when the address cannot be parsed', () => {
    expect(normalizeHost('[paypal.com')).toBe('')
    expect(normalizeHost('paypal.com:99999')).toBe('')
  })
})

describe('isBroadTweakTarget', () => {
  const sites = (n: number): string[] => Array.from({ length: n }, (_, i) => `site${i}.example`)

  it('warns for every site', () => {
    expect(isBroadTweakTarget(['*'])).toBe(true)
    expect(isBroadTweakTarget(['a.example', '*'])).toBe(true)
  })

  it('warns above 20 sites, not at 20', () => {
    expect(isBroadTweakTarget(sites(20))).toBe(false)
    expect(isBroadTweakTarget(sites(21))).toBe(true)
    expect(isBroadTweakTarget([])).toBe(false)
  })
})
