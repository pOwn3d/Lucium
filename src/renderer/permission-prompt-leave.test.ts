// @vitest-environment happy-dom
// The permission popover (§ 10), mounted: leaving it by Escape or by a press outside refuses the request, as the bubble did before the redesign.
// The popover itself is proven to leave on both in ui/components.test.ts; what is proven here is that leaving it answers « no » for the site.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const answerPermission = vi.fn()
vi.mock('./api', () => ({ api: () => ({ answerPermission, tooltip: () => undefined }), useSnapshot: () => ({}) }))

const { PermissionPrompt } = await import('./Panels')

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
})
