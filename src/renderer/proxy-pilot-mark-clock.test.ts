// @vitest-environment happy-dom
// The banner of the extension proxy is said once per launch: a proxy that goes away and comes back within the clock must not leave it up for good.

import { act, createElement, Fragment } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExtensionInfo } from '@shared/ipc'
import { ProxyPilotChip, ProxyPilotMark } from './ProxyPilotMark'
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

describe('the icon of the footer', () => {
  // Sidebar draws the two apart; `onOpen` stands for the dispatch that unfolds the banner.
  function both(profileId: string) {
    const { routed, cleared, mark } = scene(profileId)
    const folded = { profiles: { [profileId]: { ...routed.profiles[profileId], proxyMarkFolded: true } } }
    const extension = { id: 'vpn', name: 'Some VPN', profileId, enabled: true } as ExtensionInfo
    const onOpen = vi.fn()
    const pair = (settings: object) => createElement(Fragment, null, mark(settings), createElement(ProxyPilotChip, { settings: settings as never, profileId, extensions: [extension], onOpen }))
    const find = (selector: string) => mounted!.container.querySelector<HTMLButtonElement>(selector)
    const click = () => act(() => find('.footer-proxy')!.click())
    const wait = () => act(() => void vi.advanceTimersByTime(60_000))
    return { routed, cleared, folded, pair, onOpen, find, click, wait }
  }

  it('stays once the banner is gone, as long as the proxy routes the profile', () => {
    const { routed, cleared, pair, find, wait } = both('stays')
    mounted = mount(pair(routed))
    wait()
    expect(find('.sb-proxy')).toBeNull()
    expect(find('.footer-proxy')).not.toBeNull()
    mounted.rerender(pair(cleared))
    expect(find('.footer-proxy')).toBeNull()
  })

  it('brings back a banner already seen, with « Arrêter », for one more clock', () => {
    const { routed, pair, onOpen, find, click, wait } = both('again')
    mounted = mount(pair(routed))
    wait()
    click()
    expect(onOpen).toHaveBeenCalledOnce()
    expect(find('.sb-proxy-stop')).not.toBeNull()
    wait()
    expect(find('.sb-proxy')).toBeNull()
    click()
    expect(find('.sb-proxy-stop')).not.toBeNull()
  })

  it('brings back a banner that was seen and then folded', () => {
    const { routed, folded, pair, find, click } = both('refolded')
    mounted = mount(pair(routed))
    mounted.rerender(pair(folded))
    expect(find('.sb-proxy')).toBeNull()
    click()
    mounted.rerender(pair(routed))
    expect(find('.sb-proxy')).not.toBeNull()
  })
})
