// The mark of the proxy a VPN extension holds a profile to: there as long as a proxy is set.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { pilotShownName } from '@shared/extension-proxy'
import { t } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
import { cleanProfileOverrides, withProxyMarkFolded, withProxyPilot, type ProfileOverrides } from '@shared/profiles'
import { ProxyPilotMark } from './ProxyPilotMark'
import { Icon } from './ui/Icon'

const VPN = 'a'.repeat(32)
const LONG = 'Surfshark VPN Extension: Secure Proxy for every browser'
const routed: ProfileOverrides = { default: { proxyPilot: { id: VPN, name: LONG, server: 'proxy.example:443' } } }
const folded = withProxyMarkFolded(routed, 'default', true)

const of = (profiles: ProfileOverrides) => ({ settings: { ...defaultSettings(), profiles }, profileId: 'default', extensions: [{ id: VPN, name: LONG, version: '1', profileId: 'default', source: 'store' as const, enabled: true }] })
const mark = (profiles: ProfileOverrides) => renderToStaticMarkup(createElement(ProxyPilotMark, of(profiles)))

describe('the mark of the proxy', () => {
  it('names the extension whole, is a button, and says what it opens', () => {
    expect(mark(routed)).toMatch(/^<button type="button" class="sb-proxy-mark"/)
    expect(mark(routed)).toContain(`>${t('sidebar.proxy-repere', { name: LONG })}<`)
    expect(mark(routed)).toContain(`aria-label="${t('sidebar.proxy-actif-name', { name: LONG })}"`)
    expect(mark(routed)).toContain('sb-proxy-dot')
    expect(mark({})).toBe('')
  })

  it('has a tunnel for its icon, not a shield', () => {
    expect(mark(routed)).toContain(renderToStaticMarkup(createElement(Icon, { name: 'proxy' })))
    expect(mark(routed)).not.toContain(renderToStaticMarkup(createElement(Icon, { name: 'shield' })))
  })

  it('keeps the short name of an extension for the texts that are one line', () => {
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

describe('the style of the mark of the proxy', () => {
  const css = readFileSync(new URL('./sidebar.css', import.meta.url), 'utf8')
  const rule = (selector: string) => css.split('\n').find((line) => line.startsWith(`${selector} {`)) ?? ''

  it('is one row on the margins of the foot, its name cut at the end, its dot still', () => {
    expect(rule('.sidebar .sb-proxy-mark')).toContain('margin: 0 var(--e-2)')
    expect(rule('.sidebar .sb-proxy-mark')).toContain('min-height: 32px')
    expect(rule('.sidebar .sb-proxy-words')).toContain('text-overflow: ellipsis')
    expect(rule('.sidebar .sb-proxy-dot')).toContain('var(--succes)')
    expect(rule('.sidebar .sb-proxy-dot')).not.toContain('animation')
  })

  it('does not blink when motion is reduced', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce) { .sidebar .sb-proxy-face.blink { animation: none; } }')
    expect(css).toContain(":root[data-motion='reduce'] .sidebar .sb-proxy-face.blink { animation: none; }")
  })
})
