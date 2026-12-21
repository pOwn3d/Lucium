// @vitest-environment happy-dom
// « Partager avec … » does not answer for PERMISSION_ARM_MS after it opens (the main process ignores an answer sent sooner): a key held down or a click
// that lands as the sheet is drawn shares nothing. A key that repeats never shares. Cancel and Escape stay immediate.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SharePickerRequest } from '@shared/display-media'
import { PERMISSION_ARM_MS } from '@shared/permissions'

const answerShare = vi.fn<(id: string, picked: string, audio: boolean) => void>()
const closeOverlay = vi.fn()
vi.mock('./api', () => ({ api: () => ({ shareThumbnails: () => new Promise(() => undefined), answerShare, closeOverlay }), useSnapshot: () => null }))
vi.mock('./use-platform', () => ({ usePlatform: () => 'darwin' }))

import { SharePicker } from './SharePicker'
import { click, mount, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))
afterEach(() => {
  mounted?.unmount()
  mounted = null
  answerShare.mockClear()
  closeOverlay.mockClear()
  vi.useRealTimers()
})

const REQUEST: SharePickerRequest = {
  id: 'share-1',
  site: 'meet.example',
  choices: [
    { id: 'screen:1:0', kind: 'screen', label: 'Écran intégré' },
    { id: 'window:5:0', kind: 'window', label: 'Notes — Idées' }
  ],
  initialId: 'screen:1:0',
  lastId: null,
  audioOffered: false
}

const open = () => (mounted = mount(createElement(SharePicker, { request: REQUEST })))
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const card = (id: string) => mounted!.container.querySelector<HTMLElement>(`[data-share-id="${id}"]`)!
const shareButton = () => document.body.querySelector<HTMLButtonElement>('[data-action="share"]')!
const greyed = () => shareButton().getAttribute('aria-disabled') === 'true'
const enter = (target: Element, repeat = false) => act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true })))
const doubleClick = (target: Element) => act(() => void target.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })))

describe('the wait before « Partager avec … » answers', () => {
  it('shares nothing before the wait: Enter, a double click, the button', async () => {
    open()
    await enter(card('screen:1:0'))
    await doubleClick(card('window:5:0'))
    expect(greyed()).toBe(true)
    await click(shareButton())
    expect(answerShare).not.toHaveBeenCalled()
    await wait(PERMISSION_ARM_MS - 1)
    await enter(card('screen:1:0'))
    expect(answerShare).not.toHaveBeenCalled()
    await wait(1)
    expect(greyed()).toBe(false)
  })

  it('shares the lit card on Enter and the clicked card on a double click, once the wait is over', async () => {
    open()
    await wait(PERMISSION_ARM_MS)
    await enter(card('screen:1:0'))
    expect(answerShare.mock.calls).toEqual([['share-1', 'screen:1:0', false]])
    await doubleClick(card('window:5:0'))
    expect(answerShare.mock.calls[1]).toEqual(['share-1', 'window:5:0', false])
  })

  it('shares the chosen card with the button once the wait is over', async () => {
    open()
    await wait(PERMISSION_ARM_MS)
    await click(card('window:5:0'))
    await click(shareButton())
    expect(answerShare.mock.calls).toEqual([['share-1', 'window:5:0', false]])
  })

  it('never shares on a key that repeats, before or after the wait', async () => {
    open()
    await enter(card('screen:1:0'), true)
    await wait(PERMISSION_ARM_MS)
    await enter(card('screen:1:0'), true)
    expect(answerShare).not.toHaveBeenCalled()
  })

  it('refuses at once with Cancel, even during the wait', async () => {
    open()
    await click(document.body.querySelector('[data-action="cancel"]')!)
    expect(closeOverlay).toHaveBeenCalledTimes(1)
  })

  it('waits again for the question that takes the place of another', async () => {
    open()
    await wait(PERMISSION_ARM_MS)
    mounted!.rerender(createElement(SharePicker, { request: { ...REQUEST, id: 'share-2' } }))
    await enter(card('screen:1:0'))
    expect(answerShare).not.toHaveBeenCalled()
  })
})
