// @vitest-environment happy-dom
// The banner of the extension proxy is said once per launch: a proxy that goes away and comes back within the clock must not leave it up for good.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExtensionInfo } from '@shared/ipc'
import { ProxyPilotMark } from './ProxyPilotMark'
import { mount, type Mounted } from './dom.test-support'

// Each test has its own profile: what the launch has shown is kept by the module.
function scene(profileId: string) {
  const extension = { id: 'vpn', name: 'Some VPN', profileId, enabled: true } as ExtensionInfo
  const routed = { profiles: { [profileId]: { proxyPilot: { id: 'vpn', name: 'Some VPN', server: 'proxy.example:443' } } } }
  const cleared = { profiles: { [profileId]: {} } }
  const mark = (settings: object) => createElement(ProxyPilotMark, { settings: settings as never, profileId, extensions: [extension], onStop: () => undefined, onFold: () => undefined })
  return { routed, cleared, mark }
}

let mounted: Mounted | null = null
beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
})

describe('ProxyPilotMark', () => {
  it('does not show the banner again when the proxy goes away and comes back within the clock', () => {
    const { routed, cleared, mark } = scene('back')
    mounted = mount(mark(routed))
    expect(mounted.container.querySelector('.sb-proxy')).not.toBeNull()
    mounted.rerender(mark(cleared))
    act(() => void vi.advanceTimersByTime(2_000))
    mounted.rerender(mark(routed))
    expect(mounted.container.querySelector('.sb-proxy')).toBeNull()
    act(() => void vi.advanceTimersByTime(60_000))
    expect(mounted.container.querySelector('.sb-proxy')).toBeNull()
  })

  it('hides the banner by itself once the clock ends', () => {
    const { routed, mark } = scene('ends')
    mounted = mount(mark(routed))
    expect(mounted.container.querySelector('.sb-proxy')).not.toBeNull()
    act(() => void vi.advanceTimersByTime(60_000))
    expect(mounted.container.querySelector('.sb-proxy')).toBeNull()
  })
})
