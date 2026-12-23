// The banner of the proxy a VPN extension holds a profile to, and the icon it folds to: the icon is there as long as a proxy is set.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { pilotShownName } from '@shared/extension-proxy'
import { t } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
import { cleanProfileOverrides, withProxyMarkFolded, withProxyPilot, type ProfileOverrides } from '@shared/profiles'
import { ProxyPilotChip, ProxyPilotMark } from './ProxyPilotMark'

const VPN = 'a'.repeat(32)
const LONG = 'Surfshark VPN Extension: Secure Proxy for every browser'
const routed: ProfileOverrides = { default: { proxyPilot: { id: VPN, name: LONG, server: 'proxy.example:443' } } }
const folded = withProxyMarkFolded(routed, 'default', true)

const of = (profiles: ProfileOverrides, shortName?: string) => ({ settings: { ...defaultSettings(), profiles }, profileId: 'default', extensions: [{ id: VPN, name: LONG, version: '1', profileId: 'default', source: 'store' as const, enabled: true, ...(shortName ? { shortName } : {}) }] })
const banner = (profiles: ProfileOverrides, shortName?: string) => renderToStaticMarkup(createElement(ProxyPilotMark, { ...of(profiles, shortName), onStop: () => undefined, onFold: () => undefined }))
const chip = (profiles: ProfileOverrides) => renderToStaticMarkup(createElement(ProxyPilotChip, { ...of(profiles), onOpen: () => undefined }))

describe('the banner of the proxy', () => {
  it('leaves its icon alone when folded, and the icon is there with the banner too', () => {
    expect(banner(routed)).toContain('sb-proxy')
    expect(chip(routed)).toContain('footer-proxy')
    expect(banner(folded)).toBe('')
    expect(chip(folded)).toContain('footer-proxy')
    // The icon names the proxy whole, and is a button a keyboard reaches.
    expect(chip(folded)).toContain(LONG)
    expect(chip(folded)).toMatch(/^<button type="button"/)
  })

  it('can be folded by a button of its own', () => {
    expect(banner(routed)).toContain('sb-proxy-fold')
  })

  it('shows the short name of the extension, else the name cut short, with the whole name in the tooltip', () => {
    const words = (name: string) => t('sidebar.proxy-name', { name })
    expect(banner(routed, 'Surfshark')).toContain(`>${words('Surfshark')}<`)
    expect(banner(routed)).toContain(`>${words(pilotShownName(LONG))}<`)
    expect(banner(routed)).toContain(`title="${words(LONG)} (proxy.example:443)"`)
    expect([...pilotShownName(LONG)]).toHaveLength(24)
    expect(pilotShownName('VPN')).toBe('VPN')
  })
})

describe('the choice to fold', () => {
  it('is kept by the profile and read back from the state file', () => {
    expect(folded['default']!.proxyMarkFolded).toBe(true)
    expect(cleanProfileOverrides(folded)['default']!.proxyMarkFolded).toBe(true)
    expect(withProxyMarkFolded(folded, 'default', false)['default']).not.toHaveProperty('proxyMarkFolded')
  })

  it('changes nothing for a profile no extension drives, and does not touch the pilot', () => {
    const none: ProfileOverrides = { default: { historyOff: true } }
    expect(withProxyMarkFolded(none, 'default', true)).toBe(none)
    expect(folded['default']!.proxyPilot).toBe(routed['default']!.proxyPilot)
    // Stopped, nothing of the proxy is left, the folded mark included.
    expect(withProxyPilot(folded, 'default', VPN, LONG, false)).toEqual({})
  })
})

describe('the style of the banner of the proxy', () => {
  const css = readFileSync(new URL('./sidebar.css', import.meta.url), 'utf8')
  const rule = (selector: string) => css.split('\n').find((line) => line.startsWith(`${selector} {`)) ?? ''

  it('exists, sits on the margins of the foot and centres its parts in one row', () => {
    // The rules were once lost with a migration and the banner went flush left and high: every class the component draws needs its rule.
    for (const cls of ['sb-proxy', 'sb-proxy-words', 'sb-proxy-stop', 'sb-proxy-fold']) expect(banner(routed), cls).toContain(cls)
    const box = rule('.sidebar .sb-proxy')
    expect(box).toContain('margin: 0 var(--e-2)')
    expect(box).toContain('display: flex')
    expect(box).toContain('align-items: center')
    expect(box).toContain('min-height: 32px')
  })

  it('keeps a target of 24 px for « Arrêter » and the fold button', () => {
    expect(rule('.sidebar .sb-proxy-stop')).toContain('min-height: 24px')
    expect(rule('.sidebar .sb-proxy-fold')).toMatch(/width: 24px; height: 24px/)
  })
})
