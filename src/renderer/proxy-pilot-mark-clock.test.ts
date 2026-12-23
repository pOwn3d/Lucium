// @vitest-environment happy-dom
// The mark of the extension proxy and its popover, driven in a document.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ExtensionInfo } from '@shared/ipc'
import { t } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
import { ProxyPilotMark, ProxyPopover } from './ProxyPilotMark'
import { mount, type Mounted } from './dom.test-support'
import { iconShapes } from './ui/Icon'

const holder = vi.hoisted(() => ({ calls: [] as unknown[][], snapshot: null as unknown }))
vi.mock('./api', () => ({
  api: () => Object.fromEntries(['openOverlay', 'closeOverlay', 'dispatch'].map((name) => [name, (...args: unknown[]) => void holder.calls.push([name, ...args])])),
  useSnapshot: () => holder.snapshot
}))

const extension = { id: 'vpn', name: 'Some VPN', profileId: 'default', enabled: true } as ExtensionInfo
const routed = { ...defaultSettings(), profiles: { default: { proxyPilot: { id: 'vpn', name: 'Some VPN', server: 'proxy.example:443' } } } }
const cleared = { ...defaultSettings(), profiles: {} }
const anchor = { x: 8, y: 700, width: 200, height: 32 }

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
  holder.calls.length = 0
})

const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) => document.querySelector<T>(selector)
const click = (selector: string) => act(() => find(selector)!.click())
/** The first path of an icon, as the document writes it. */
const drawing = (name: string) => `d="${iconShapes(name)[0]!.props['d']}"`

describe('the mark at the foot', () => {
  const mark = (settings: object, more: { failures?: number; compact?: boolean } = {}) => createElement(ProxyPilotMark, { settings: settings as never, profileId: 'default', extensions: [extension], ...more })

  it.each([false, true])('opens the popover over the window, in place (folded column: %s)', (compact) => {
    mounted = mount(mark(routed, { compact }))
    expect(find('.sb-proxy-words') === null).toBe(compact)
    click('.sb-proxy-mark')
    expect(holder.calls).toEqual([['openOverlay', expect.objectContaining({ panel: 'proxy', profileId: 'default' })]])
  })

  it('blinks once at each failure of the proxy, not for the ones before it appeared', () => {
    mounted = mount(mark(routed, { failures: 2 }))
    expect(find('.sb-proxy-face.blink')).toBeNull()
    mounted.rerender(mark(routed, { failures: 3 }))
    expect(find('.sb-proxy-face.blink')).not.toBeNull()
  })

  it('does not blink for the failures a profile already had when its space is shown', () => {
    const profiles = { ...routed.profiles, work: routed.profiles.default }
    const shown = (profileId: string, failures?: number) => createElement(ProxyPilotMark, { settings: { ...routed, profiles } as never, profileId, extensions: [extension, { ...extension, profileId: 'work' }], failures })
    mounted = mount(shown('default'))
    mounted.rerender(shown('work', 2))
    expect(find('.sb-proxy-mark')).not.toBeNull()
    expect(find('.sb-proxy-face.blink')).toBeNull()
    mounted.rerender(shown('work', 3))
    expect(find('.sb-proxy-face.blink')).not.toBeNull()
    // Back on it later: that blink was run once already.
    mounted.rerender(shown('default'))
    mounted.rerender(shown('work', 3))
    expect(find('.sb-proxy-face.blink')).toBeNull()
  })

  it('goes with the proxy', () => {
    mounted = mount(mark(cleared))
    expect(find('.sb-proxy-mark')).toBeNull()
  })
})

describe('the popover of the mark', () => {
  const popover = (settings: object) => {
    holder.snapshot = { state: { settings }, extensions: [extension] }
    return createElement(ProxyPopover, { anchor, profileId: 'default' })
  }

  it('says which extension the profile goes through, and that the other profiles are not concerned', () => {
    mounted = mount(popover(routed))
    const words = find('.sb-proxy-pop')!.textContent
    expect(words).toContain(t('sidebar.proxy-actif'))
    expect(words).toContain(t('sidebar.proxy-ce-profil', { name: 'Some VPN' }))
    expect(words).toContain(t('sidebar.proxy-portee', { profile: t('menu.profil-par-defaut') }))
    // The tunnel of the proxy (mock-up PX01): the shield is the protection of the site.
    expect(find('.sb-proxy-pop .lu-popover-head')!.innerHTML).toContain(drawing('proxy'))
    expect(find('.sb-proxy-pop .lu-popover-head')!.innerHTML).not.toContain(drawing('shield'))
  })

  it('stops the proxy with « Arrêter le proxy »', () => {
    mounted = mount(popover(routed))
    click('.sb-proxy-stop')
    expect(holder.calls).toEqual([['closeOverlay'], ['dispatch', { type: 'extension/set-proxy-control', profileId: 'default', extensionId: 'vpn', allowed: false }]])
  })

  it('opens the page of the extension', () => {
    mounted = mount(popover(routed))
    click('.sb-proxy-extension')
    expect(holder.calls).toEqual([['closeOverlay'], ['openOverlay', { panel: 'extensions', target: { view: 'detail', extensionId: 'vpn', profileId: 'default' } }]])
  })

  it('closes itself when the proxy goes away', () => {
    mounted = mount(popover(cleared))
    expect(find('.sb-proxy-pop')).toBeNull()
    expect(holder.calls).toEqual([['closeOverlay']])
  })
})
