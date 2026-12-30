import { describe, expect, it } from 'vitest'
import { parsePreloadList, preloadCovers } from './hsts-preload'

const file = (entries: string): string => `// Copyright, then the format.\n{\n  "entries": [\n    // A comment among the entries.\n${entries}\n  ]\n}\n`

describe('the preload list of Chromium', () => {
  it('is read: the force-https names, apart according to include_subdomains; an entry that only pins keys is left out', () => {
    const list = file(`    { "name": "app", "mode": "force-https", "include_subdomains": true },
    { "name": "paypal.com", "mode": "force-https" },
    { "name": "www.banque.example", "mode": "force-https", "include_subdomains": false },
    { "name": "pins.example", "include_subdomains": true }`)
    expect(parsePreloadList(list)).toEqual({ subdomains: ['app'], exact: ['paypal.com', 'www.banque.example'] })
  })

  it.each(['{}', 'null', '{ "entries": "app" }'])('is refused when it has no entries (%s)', (text) => {
    expect(() => parsePreloadList(text)).toThrow('no "entries"')
  })

  it.each(['42', '"Exemple.com"', '"a..example"', '".example"', '"a b.example"'])('is refused whole rather than losing a name it cannot read (%s)', (name) => {
    expect(() => parsePreloadList(file(`    { "name": ${name}, "mode": "force-https" }`))).toThrow('cannot be read')
  })
})

describe('a host against the list', () => {
  const sets = { subdomains: new Set(['app', 'accounts.example']), exact: new Set(['paypal.com']) }

  it.each(['app', 'mon.app', 'accounts.example', 'a.b.accounts.example', 'paypal.com'])('is covered: %s', (host) => {
    expect(preloadCovers(sets, host)).toBe(true)
  })

  it.each(['example', 'other.example', 'notaccounts.example', 'www.paypal.com', 'com'])('is not covered: %s', (host) => {
    expect(preloadCovers(sets, host)).toBe(false)
  })
})
