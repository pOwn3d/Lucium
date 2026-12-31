// @vitest-environment happy-dom
// The permission popover (§ 10), mounted: leaving it by Escape or by a press outside refuses the request, as the bubble did before the redesign.
// The popover itself is proven to leave on both in ui/components.test.ts; what is proven here is that leaving it answers « no » for the site.

import { AA_CONTROL, contrastRatio } from '@shared/contrast'
import { colorOf, tokenValues } from '@shared/design-tokens'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const answerPermission = vi.fn()
vi.mock('./api', () => ({ api: () => ({ answerPermission, tooltip: () => undefined }), useSnapshot: () => ({ state: { settings: { containers: [{ id: 'c1', name: 'Travail' }] } } }) }))

const { PermissionPrompt } = await import('./Panels')
const { t } = await import('@shared/i18n')

let host: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  answerPermission.mockClear()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  act(() => root.render(createElement(PermissionPrompt, { request: { id: 'perm-1', origin: 'https://exemple.org', permission: 'geolocation' } })))
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('the permission popover, left without an answer', () => {
  it('refuses on Escape, without remembering it', () => {
    expect(answerPermission).not.toHaveBeenCalled()
    act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(answerPermission).toHaveBeenCalledExactlyOnceWith('perm-1', false, false)
  })

  it('refuses on a press outside it', () => {
    act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    expect(answerPermission).toHaveBeenCalledExactlyOnceWith('perm-1', false, false)
  })

  it('does not answer for a press inside it', () => {
    act(() => void host.querySelector('.lu-popover')!.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    expect(answerPermission).not.toHaveBeenCalled()
  })
})

describe('the permission popover, as drawn (mock-up W02)', () => {
  it('names the site in the code face, keeps « Refuser » focused and the box in the foot, unticked', () => {
    const popover = host.querySelector('.lu-popover.tiled')!
    expect(popover.querySelector('h2 code')?.textContent).toBe('exemple.org')
    const foot = popover.querySelector('.lu-popover-foot')!
    expect(foot.querySelector<HTMLInputElement>('.lu-check input')?.checked).toBe(false)
    expect(document.activeElement).toBe([...foot.querySelectorAll('button')][0])
  })

  it('gives « Refuser » and « Autoriser » the same weight: both secondary, neither one drawn as the main action', () => {
    const buttons = [...host.querySelectorAll('.lu-popover-foot button')]
    expect(buttons).toHaveLength(2)
    expect(buttons.map((button) => button.className)).toEqual(['lu lu-btn secondary', 'lu lu-btn secondary'])
    expect(host.querySelector('.lu-popover-foot .primary')).toBeNull()
  })

  it.each(['light', 'dark'] as const)('draws the contour of both answers at 3:1 or more, on the popover and on the button (%s)', (scheme) => {
    const sheet = (name: string): string => readFileSync(join(__dirname, name), 'utf8')
    // The line comes from the rule that wins on the buttons as mounted: the last of the most specific ones that match and draw a contour.
    const rules = [...sheet('ui/ui.css').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    const weight = (selector: string): number => (selector.match(/[.:[]/g) ?? []).length
    const values = tokenValues([sheet('tokens.css'), sheet('ui/ui-tokens.css')], { scheme, hue: 222, scopes: ['.lu'] })
    for (const button of host.querySelectorAll('.lu-popover-foot button')) {
      const lines = rules
        .flatMap((rule) => rule[1]!.split(',').map((one) => ({ selector: one.trim(), line: /box-shadow:\s*inset 0 0 0 1px (var\([^)]*\))/.exec(rule[2]!)?.[1] })))
        .filter(({ selector, line }) => line !== undefined && /^\.[\w. -]+$/.test(selector) && button.matches(selector))
        .sort((a, b) => weight(a.selector) - weight(b.selector))
      const line = colorOf(values, lines.at(-1)!.line!, scheme)
      for (const ground of ['--surface', '--surface-2']) expect(contrastRatio(line, colorOf(values, `var(${ground})`, scheme)), ground).toBeGreaterThanOrEqual(AA_CONTROL)
    }
  })
})

describe('the permission popover of a container tab', () => {
  const show = (container?: string): string => {
    act(() => root.render(createElement(PermissionPrompt, { request: { id: 'perm-2', origin: 'https://exemple.org', permission: 'geolocation', ...(container ? { container } : {}) } })))
    return host.querySelector('.lu-popover-body')!.textContent ?? ''
  }

  it('names the container the answer is for', () => {
    expect(show('c1')).toContain(t('permissions.onglet-de-conteneur', { name: 'Travail' }))
    expect(show('c1')).toContain('Travail')
  })

  it('says nothing of containers for a plain tab, or for a container that no longer exists', () => {
    expect(show()).not.toContain('Travail')
    expect(show('gone')).not.toContain('gone')
  })
})

describe('the permission popover of a site with a very long address', () => {
  it('keeps the end of the address, where the domain is read, and cuts its start', () => {
    const site = `${'a'.repeat(200)}.pirate-reel.example`
    act(() => root.render(createElement(PermissionPrompt, { request: { id: 'perm-3', origin: `https://${site}`, permission: 'notifications' } })))
    const code = host.querySelector('.lu-popover h2 code')!
    expect(code.textContent).toBe(`…${site.slice(-99)}`)
    expect(code.getAttribute('title')).toBe(site)
  })

  it('never lets the help cover the address: the head does not shrink, the body scrolls alone', () => {
    const css = readFileSync(join(__dirname, 'ui/ui.css'), 'utf8')
    expect(css).toMatch(/\.lu-popover\.wide \.lu-popover-head \{[^}]*flex-shrink: 0/)
  })
})

describe('the permission popover for the camera or the microphone alone', () => {
  // 29 December 2026: asked apart, they had lost their icon and their sentence.
  const drawn = (permission: string): { icon: string; text: string } => {
    act(() => root.render(createElement(PermissionPrompt, { key: permission, request: { id: `perm-${permission}`, origin: 'https://exemple.org', permission } })))
    const popover = host.querySelector('.lu-popover')!
    return { icon: popover.querySelector('svg')!.innerHTML, text: popover.textContent ?? '' }
  }

  it.each(['camera', 'microphone'])('says where to cut the access, with its own icon (%s)', (permission) => {
    const none = drawn('midi').icon
    const { icon, text } = drawn(permission)
    expect(text).toContain(t('permissions.explication-camera-micro'))
    expect(icon).not.toBe(none)
    expect(icon).toBe(permission === 'camera' ? drawn('media').icon : icon)
  })
})
