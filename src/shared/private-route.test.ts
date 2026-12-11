import { describe, expect, it } from 'vitest'
import { containerIdOfDir, containerSessionOf } from './container-id'
import { containerSessionKey } from './private-route'
import { appliedForRoute, planProxies, SYSTEM_PROXY } from './proxy'

const VPN = 'abcdefghijklmnopabcdefghijklmnop'
const pilot = { id: VPN, name: 'VPN', server: 'https://fr.proxy.example:443' }

describe('the session of a container', () => {
  it('is one for every profile while no extension drives a proxy', () => {
    expect(containerSessionKey({}, 'bank', 'default')).toBe('bank')
    expect(containerSessionKey({ work: {} }, 'bank', 'work')).toBe('bank')
  })

  it('is a profile’s own while that profile or the main one is driven, connected or not', () => {
    expect(containerSessionKey({ work: { proxyPilot: { id: VPN, name: 'VPN' } } }, 'bank', 'work')).toBe('bank.work')
    expect(containerSessionKey({ default: { proxyPilot: pilot } }, 'bank', 'work')).toBe('bank.work')
    expect(containerSessionKey({ default: { proxyPilot: pilot } }, 'bank', 'default')).toBe('bank')
    expect(containerSessionKey({ work: { proxyPilot: pilot } }, 'bank', 'default')).toBe('bank')
    expect(containerSessionKey({ work: { proxyPilot: pilot } }, 'bank', 'play')).toBe('bank')
  })

  it('is read back from its key and from its folder, and nothing else is', () => {
    expect(containerSessionOf('bank')).toEqual({ id: 'bank', profileId: null })
    expect(containerSessionOf('bank.work')).toEqual({ id: 'bank', profileId: 'work' })
    for (const key of ['bank.', '.work', 'bank.a.b', 'bank/..', 'bank.../x', '../bank', 5]) expect(containerSessionOf(key)).toBeNull()
    expect(containerIdOfDir('container-bank.work')).toBe('bank')
    expect(containerIdOfDir('container-bank..')).toBeNull()
  })
})

describe('the proxy of a private context or a container', () => {
  const plan = planProxies({ proxyEnabled: true, proxy: { mode: 'direct', address: '', bypass: '' }, profiles: { work: { proxyPilot: pilot }, play: { proxy: SYSTEM_PROXY } } })!

  it('is the one of its profile while an extension routes it', () => {
    expect(appliedForRoute(plan, 'work')).toEqual(plan.profiles['work'])
    expect(JSON.stringify(appliedForRoute(plan, 'work'))).toContain('fr.proxy.example')
  })

  it('is never the proxy of another profile, nor the one set by hand on its own', () => {
    expect(appliedForRoute(plan, 'default')).toEqual(plan.global)
    expect(appliedForRoute(plan, 'play')).toEqual(plan.global)
    expect(appliedForRoute(plan, 'play')).not.toEqual(plan.profiles['play'])
  })
})
