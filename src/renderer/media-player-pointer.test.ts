// @vitest-environment happy-dom
// Closing a player makes the one above slide under the pointer. Chromium then says `pointerover` with a `relatedTarget` inside the tree, which React
// does not turn into `onPointerEnter`: the bar stayed folded, its speaker out of reach, until the pointer left and came back.

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { SidebarState, TabItem } from '@shared/model'

vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => undefined }), useSnapshot: () => null }))

import { MediaPlayers } from './MediaPlayer'

const tab = (id: string): TabItem => ({ id, spaceId: 's', url: `https://${id}.exemple/`, title: id, pinned: false, createdAt: 1, lastActiveAt: 2 })
const info = { loading: false, audible: true, muted: false, awake: true }
const state = { tabs: [tab('music'), tab('plain')] } as unknown as SidebarState

let host: HTMLElement
let root: Root
const draw = (media: string[]) => act(() => root.render(createElement(MediaPlayers, { state, runtime: { media, tabs: { music: info, plain: info } } as never })))
const part = (cls: string): Element => host.querySelector(`[data-media-player="music"] ${cls}`)!
const stateOfMusic = () => host.querySelector('[data-media-player="music"]')!.getAttribute('data-state')
const pointer = (target: Element, type: string, from: Element | null = null) => act(() => void target.dispatchEvent(new PointerEvent(type, { bubbles: true, relatedTarget: from })))

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  setLanguage('fr')
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await draw(['music', 'plain'])
})
afterEach(async () => {
  await act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

describe('a bar that slid under a still pointer', () => {
  it('unfolds at the first move on it, and its speaker then opens the volume', async () => {
    await draw(['music'])
    // What Chromium says after the layout change: over the bar, coming from the list that held both.
    await pointer(part('.mp-toggle'), 'pointerover', host.querySelector('.media-players'))
    await pointer(part('.mp-toggle'), 'pointermove')
    expect(stateOfMusic()).toBe('open')
    await act(() => (part('.mp-volume-button') as HTMLButtonElement).click())
    expect(stateOfMusic()).toBe('volume')
  })
})
