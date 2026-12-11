import { describe, expect, it } from 'vitest'
import { createInitialState, reduce } from './sidebar'
import { interfaceMayDispatch } from './ipc-policy'
import { erasesSharedContainers } from './private-route'
import { DISABLED_EXTENSIONS_MAX, cleanDisabledExtensions, withProxyForgotten, withProxyMarkFolded, withProxyPilot, withProxyRoute } from './profiles'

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

  it('keeps them within the limit of the list, so that none is lost when it is read again', () => {
    const many = Array.from({ length: DISABLED_EXTENSIONS_MAX }, (_, at) => [...(at + 1).toString(16).padStart(32, '0')].map((digit) => 'abcdefghijklmnop'[Number.parseInt(digit, 16)]).join(''))
    const restored = reduce(withProfiles({ default: { disabledExtensions: [ONE] } }), { type: 'state/restore', state: withProfiles({ default: { disabledExtensions: many } }) }, ctx)
    expect(many).not.toContain(ONE)
    const off = restored.settings.profiles['default']?.disabledExtensions
    expect(off).toHaveLength(DISABLED_EXTENSIONS_MAX)
    expect(cleanDisabledExtensions(off)).toContain(ONE)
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

  it('go when every profile that browses in them is erased', () => {
    expect(erasesSharedContainers({}, ['default'], ['default'])).toBe(true)
    expect(erasesSharedContainers({}, ['default', 'work'], ['default', 'work'])).toBe(true)
    // A profile under a proxy has containers of its own.
    expect(erasesSharedContainers({ work: pilot }, ['default', 'work'], ['default'])).toBe(true)
  })

  it('go with the only profile in use, when the main one has no space', () => {
    expect(erasesSharedContainers({}, ['work'], ['work'])).toBe(true)
  })

  it('stay while a profile that is not erased browses in them', () => {
    expect(erasesSharedContainers({}, ['default', 'work'], ['default'])).toBe(false)
    expect(erasesSharedContainers({}, ['default', 'work'], ['work'])).toBe(false)
    expect(erasesSharedContainers({}, ['work'], ['old'])).toBe(false)
  })
})

describe('the folded mark of the proxy', () => {
  const folded = () => withProxyMarkFolded(withProxyPilot({}, 'default', ONE, 'VPN', true), 'default', true)

  it('goes with the extension it was folded for', () => {
    const stopped = withProxyPilot(folded(), 'default', ONE, 'VPN', false)
    expect(withProxyPilot(stopped, 'default', TWO, 'Other', true)['default']?.proxyMarkFolded).toBeUndefined()
    const route = { server: 'fr.proxy.example:443', bypass: [] }
    const gone = withProxyForgotten(withProxyRoute(folded(), 'default', ONE, route), 'default', ONE)
    expect(gone['default']?.proxyPilot?.gone).toBe(true)
    expect(gone['default']?.proxyMarkFolded).toBeUndefined()
  })

  it('stays while the same extension changes its route', () => {
    const next = withProxyRoute(folded(), 'default', ONE, { server: 'de.proxy.example:443', bypass: [] })
    expect(next['default']?.proxyPilot?.server).toBe('de.proxy.example:443')
    expect(next['default']?.proxyMarkFolded).toBe(true)
  })
})
