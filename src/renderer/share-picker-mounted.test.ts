// @vitest-environment happy-dom
// « Partager avec … » mounted with its stylesheet: the box of the sound that goes back to unticked when the person changes what they share, and the
// badges of a card that stand on their own line, under the name.

import { readFileSync } from 'node:fs'
import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SharePickerRequest } from '@shared/display-media'
import { PERMISSION_ARM_MS } from '@shared/permissions'

const answerShare = vi.fn<(id: string, picked: string, audio: boolean) => void>()
vi.mock('./api', () => ({ api: () => ({ shareThumbnails: () => new Promise(() => undefined), answerShare, closeOverlay: () => undefined }), useSnapshot: () => null }))
vi.mock('./use-platform', () => ({ usePlatform: () => 'win32' }))

import { SharePicker } from './SharePicker'
import { click, mount, type Mounted } from './dom.test-support'

const REQUEST: SharePickerRequest = {
  id: 'share-1',
  site: 'meet.example',
  choices: [
    { id: 'tab:meet', kind: 'tab', label: 'Réunion', own: true },
    { id: 'screen:1:0', kind: 'screen', label: 'Écran intégré' }
  ],
  initialId: 'tab:meet',
  lastId: 'tab:meet',
  audioKinds: ['tab', 'screen'],
  space: 'Perso'
}

let mounted: Mounted
const sheet = document.createElement('style')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  sheet.textContent = readFileSync('src/renderer/share-picker.css', 'utf8')
  document.head.append(sheet)
  mounted = mount(createElement(SharePicker, { request: REQUEST }))
})
afterEach(() => {
  mounted.unmount()
  sheet.remove()
  answerShare.mockClear()
  vi.useRealTimers()
})

const kind = (label: string) => [...document.body.querySelectorAll('[role="radio"]')].find((one) => one.textContent === label)!
const sound = () => document.body.querySelector<HTMLInputElement>('.sp-chk input')!

describe('the box of the sound', () => {
  it('is unticked again when the person changes what they share, and the sound does not leave', async () => {
    await act(async () => void (await vi.advanceTimersByTimeAsync(PERMISSION_ARM_MS)))
    await click(sound())
    expect(sound().checked).toBe(true)
    await click(kind('L’écran entier'))
    expect(sound().checked).toBe(false)
    await click(document.body.querySelector('[data-action="share"]')!)
    expect(answerShare.mock.calls).toEqual([['share-1', 'screen:1:0', false]])
  })
})

describe('the badges of a card', () => {
  it('stand on a line of their own under the name, never beside it', () => {
    const card = document.body.querySelector<HTMLElement>('[data-share-id="tab:meet"]')!
    const meta = card.querySelector('.sp-meta')!
    const badges = [...card.querySelectorAll('.sp-badge')]
    expect(badges.map((one) => one.textContent)).toEqual(['Réunion en cours', 'Dernier choix'])
    expect(badges.filter((one) => meta.contains(one))).toEqual([])
    const line = meta.nextElementSibling!
    expect(badges.every((one) => one.parentElement === line)).toBe(true)
    // A card that lays its children out in blocks, and a line that is one: anything inline, or a flex card, would put them side by side.
    expect(getComputedStyle(card).display).toBe('block')
    expect(getComputedStyle(meta).display).toBe('flex')
    expect(getComputedStyle(line).display).toBe('flex')
    expect(getComputedStyle(line).position).not.toBe('absolute')
  })
})
