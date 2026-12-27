// @vitest-environment happy-dom
// The yes of the sheet of an optional permission: the main process ignores it for PERMISSION_ARM_MS (shell/browser-dialogs.ts), and the button
// says so meanwhile. The sheets of an installation and of an update have no such wait.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExtensionReviewRequest } from '@shared/extension-review'
import { PERMISSION_ARM_MS } from '@shared/permissions'
import uiCss from './ui/ui.css?raw'

const answered = vi.fn<(id: string, allow: boolean, proxy?: boolean) => void>()
vi.mock('./api', () => ({ api: () => ({ answerExtensionReview: answered }) }))

import { ExtensionReview } from './ExtensionReview'
import { click, mount, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))
afterEach(async () => {
  mounted?.unmount()
  mounted = null
  answered.mockClear()
  vi.useRealTimers()
})

const request = (id: string, mode: 'install' | 'update' | 'optional'): ExtensionReviewRequest => ({
  id,
  mode,
  extensionId: 'a'.repeat(32),
  profile: 'Perso',
  review: { name: 'Exemple', version: '1.0', description: '', permissions: [], sites: { scope: 'none' } as ExtensionReviewRequest['review']['sites'], optionalCount: 0, broad: false, warning: '' }
})

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const yes = () => mounted!.container.querySelector<HTMLButtonElement>('[data-action="allow"]')!
const greyed = () => yes().getAttribute('aria-disabled') === 'true'

describe('the yes of the extension review', () => {
  it('is greyed and sends nothing until the optional permission has been on screen for the wait, the focus staying on the refusal', async () => {
    mounted = mount(createElement(ExtensionReview, { request: request('r1', 'optional') }))
    expect(greyed()).toBe(true)
    expect(document.activeElement).toBe(mounted.container.querySelector('[data-action="refuse"]'))
    await wait(PERMISSION_ARM_MS - 1)
    expect(greyed()).toBe(true)
    await click(yes())
    expect(answered).not.toHaveBeenCalled()
    await wait(1)
    expect(greyed()).toBe(false)
    await click(yes())
    expect(answered.mock.calls).toEqual([['r1', true]])
  })

  it('takes a refusal at once', async () => {
    mounted = mount(createElement(ExtensionReview, { request: request('r1', 'optional') }))
    await click(mounted.container.querySelector('[data-action="refuse"]')!)
    expect(answered.mock.calls).toEqual([['r1', false]])
  })

  it('waits again for the question that takes the place of another', async () => {
    mounted = mount(createElement(ExtensionReview, { request: request('r1', 'optional') }))
    await wait(PERMISSION_ARM_MS)
    mounted.rerender(createElement(ExtensionReview, { request: request('r2', 'optional') }))
    expect(greyed()).toBe(true)
    await click(yes())
    expect(answered).not.toHaveBeenCalled()
  })

  it.each(['install', 'update'] as const)('does not wait for the sheet of an %s', async (mode) => {
    mounted = mount(createElement(ExtensionReview, { request: request('r1', mode) }))
    expect(greyed()).toBe(false)
    await click(yes())
    expect(answered.mock.calls).toEqual([['r1', true]])
  })

  const offering = (id: string, heldBy: string | null = null): ExtensionReviewRequest => ({ ...request(id, 'install'), proxy: { heldBy } })
  const box = () => mounted!.container.querySelector<HTMLInputElement>('.ext-proxy input')

  it('offers the proxy ticked, with its warning, and waits before a yes that hands it over', async () => {
    mounted = mount(createElement(ExtensionReview, { request: offering('r1') }))
    expect(box()?.checked).toBe(true)
    expect(mounted.container.querySelector('.ext-proxy')?.textContent).toContain('Tout le trafic de ce profil passera')
    expect(greyed()).toBe(true)
    await click(yes())
    expect(answered).not.toHaveBeenCalled()
    await wait(PERMISSION_ARM_MS)
    await click(yes())
    expect(answered.mock.calls).toEqual([['r1', true, true]])
  })

  it('installs without the proxy when the tick is taken off', async () => {
    mounted = mount(createElement(ExtensionReview, { request: offering('r1') }))
    await click(box()!)
    expect(box()?.checked).toBe(false)
    await wait(PERMISSION_ARM_MS)
    await click(yes())
    expect(answered.mock.calls).toEqual([['r1', true, false]])
  })

  it('hands over nothing with a refusal', async () => {
    mounted = mount(createElement(ExtensionReview, { request: offering('r1') }))
    await click(mounted.container.querySelector('[data-action="refuse"]')!)
    expect(answered.mock.calls).toEqual([['r1', false, false]])
  })

  it('offers nothing while another extension drives the proxy of the profile, and says which', async () => {
    mounted = mount(createElement(ExtensionReview, { request: offering('r1', 'Autre VPN') }))
    expect(box()).toBeNull()
    expect(mounted.container.querySelector('.ext-proxy-held')?.textContent).toContain('Autre VPN')
    await click(yes())
    expect(answered.mock.calls).toEqual([['r1', true]])
  })

  it('draws the button that cannot be pressed on the second surface, in the third ink, never faded, with no hover', () => {
    const rule = /\n\.lu-btn\[aria-disabled='true'\][^{]*\{([^}]*)\}/.exec(uiCss)![1]!
    expect(rule).toContain('background: var(--surface-2)')
    expect(rule).toContain('color: var(--texte-3)')
    expect(rule).toContain('background-image: none')
    expect(rule).not.toContain('opacity')
  })
})
