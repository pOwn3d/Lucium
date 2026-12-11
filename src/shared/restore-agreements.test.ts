import { describe, expect, it } from 'vitest'
import { createInitialState, reduce } from './sidebar'
import { interfaceMayDispatch } from './ipc-policy'
import { erasesSharedContainers } from './private-route'

const ONE = 'a'.repeat(32)
const TWO = 'b'.repeat(32)
const ctx = { now: 0, newId: () => 'x' }
const withProfiles = (profiles: Record<string, object>) => {
  const state = createInitialState(ctx)
  return { ...state, settings: { ...state.settings, profiles } }
}

describe('a restored file and the extensions switched off here', () => {
  it('keeps them off when the file does not name them, and takes the ones the file switches off', () => {
    const restored = reduce(withProfiles({ default: { disabledExtensions: [ONE] }, work: { disabledExtensions: [TWO] } }), { type: 'state/restore', state: withProfiles({ default: { disabledExtensions: [TWO] } }) }, ctx)
    expect(restored.settings.profiles['default']?.disabledExtensions?.slice().sort()).toEqual([ONE, TWO])
    expect(restored.settings.profiles['work']?.disabledExtensions).toEqual([TWO])
  })
})

describe('the agreements of an extension and the actions of the interface', () => {
  const act = (type: string, allowed: unknown) => interfaceMayDispatch({ type, profileId: 'default', extensionId: ONE, allowed }, [])

  it('gives none of them through an action', () => {
    for (const type of ['extension/set-proxy-control', 'extension/set-user-scripts', 'extension/set-tab-capture', 'extension/set-new-tab']) {
      for (const allowed of [true, 'yes', 1, undefined]) expect(act(type, allowed), `${type} ${String(allowed)}`).toBe(false)
    }
  })

  it('still takes one back', () => {
    for (const type of ['extension/set-proxy-control', 'extension/set-user-scripts', 'extension/set-tab-capture']) expect(act(type, false), type).toBe(true)
  })
})

describe('the container sessions every profile shares', () => {
  const pilot = { proxyPilot: { id: ONE, name: 'VPN' } }

  it('go with the main profile only when no profile left browses in them', () => {
    expect(erasesSharedContainers({}, ['default'], ['default'])).toBe(true)
    expect(erasesSharedContainers({}, ['default', 'work'], ['default'])).toBe(false)
    expect(erasesSharedContainers({}, ['default', 'work'], ['default', 'work'])).toBe(true)
    // A profile under a proxy has containers of its own.
    expect(erasesSharedContainers({ work: pilot }, ['default', 'work'], ['default'])).toBe(true)
  })

  it('stay when the main profile is not erased', () => {
    expect(erasesSharedContainers({}, ['default', 'work'], ['work'])).toBe(false)
  })
})
