// The search description a site declares is read by Lucium itself, with the person's own address: not while a VPN extension routes a profile.

import { describe, expect, it, vi } from 'vitest'
import { methodsOf, overlayHost } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function visit(profiles: Record<string, unknown>) {
  const declaredSearches = vi.fn(async () => [])
  const fake = overlayHost({ searchDiscovery: true, profiles: profiles as never }, { shownTabId: 'a', searchDiscovery: null, isPrivate: () => false, pages: new Map([['a', { declaredSearches }]]) })
  shell['discoverSearch']!.call(fake.self, 'a', 'https://site.example/')
  return fake.self['searchDiscovery']
}

describe('search discovery and a routed profile', () => {
  it('looks at the page while no profile is routed', () => {
    expect(visit({ default: { proxyPilot: { id: 'a'.repeat(32), name: 'VPN' } } })).not.toBeNull()
  })

  it('does nothing while one is', () => {
    expect(visit({ work: { proxyPilot: { id: 'a'.repeat(32), name: 'VPN', server: 'proxy.example:443' } } })).toBeNull()
  })
})
