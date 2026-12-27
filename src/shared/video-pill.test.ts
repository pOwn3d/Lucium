// @vitest-environment happy-dom
// The pill over a video: which video gets it, what its script does in a made-up page, and which pages carry it.

import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pageToolsFor } from './page-tools-for'
import { parseToolMessage, TOOL_CHANNEL } from './page-tools'
import { createInitialState } from './sidebar'
import { cleanWebToolsSettings } from './web-tools'
import { PILL_COLORS, PILL_HIDE_MS, videoPillScript, videoPillSize, type PillVideoFacts } from './video-pill'

const facts: PillVideoFacts = { width: 640, height: 360, duration: 120, audio: true, fullscreen: false, ready: true }

describe('which video gets the pill', () => {
  it('is normal from 320 × 180, compact from 200 × 112, and none under it', () => {
    expect(videoPillSize({ ...facts, width: 320, height: 180 })).toBe('normal')
    expect(videoPillSize({ ...facts, width: 319, height: 180 })).toBe('compact')
    expect(videoPillSize({ ...facts, width: 200, height: 112 })).toBe('compact')
    expect(videoPillSize({ ...facts, width: 199, height: 112 })).toBeNull()
    expect(videoPillSize({ ...facts, width: 640, height: 111 })).toBeNull()
  })

  it('is none for a short, silent, full-screen or ended video, and there for a live stream or an unknown sound', () => {
    expect(videoPillSize({ ...facts, duration: 44 })).toBeNull()
    expect(videoPillSize({ ...facts, duration: Number.NaN })).toBeNull()
    expect(videoPillSize({ ...facts, audio: false })).toBeNull()
    expect(videoPillSize({ ...facts, fullscreen: true })).toBeNull()
    expect(videoPillSize({ ...facts, ready: false })).toBeNull()
    expect(videoPillSize({ ...facts, duration: Infinity })).toBe('normal')
    expect(videoPillSize({ ...facts, audio: null })).toBe('normal')
  })
})

describe('the script of the pill', () => {
  const texts = { label: 'Fenêtre flottante', help: 'Détacher', hideSite: 'Masquer', hide: 'Plus jamais', mark: 'data-mark' }
  let video: HTMLVideoElement
  let shadow: ShadowRoot | null
  let lines: string[]

  /** A click as the person makes it (`isTrusted`), or as a script of the page fakes it. */
  const press = (node: Element, type: string, trusted: boolean) => {
    const event = new MouseEvent(type, { bubbles: true })
    Object.defineProperty(event, 'isTrusted', { get: () => trusted })
    node.dispatchEvent(event)
  }
  /** The pointer moved by the person, or (`trusted` false) a movement a script of the page fakes. */
  const pointAt = (x: number, y: number, trusted = true) => {
    const event = new MouseEvent('mousemove', { clientX: x, clientY: y })
    Object.defineProperty(event, 'isTrusted', { get: () => trusted })
    window.dispatchEvent(event)
  }
  let box: { left: number; top: number }
  let ended: boolean
  const pill = () => (shadow && shadow.host.isConnected ? shadow.querySelector('.pill') : null)

  beforeEach(() => {
    vi.useFakeTimers()
    lines = []
    shadow = null
    vi.spyOn(console, 'debug').mockImplementation((line: string) => void lines.push(line))
    const attach = Element.prototype.attachShadow
    vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (this: Element, init) {
      return (shadow = attach.call(this, init))
    })
    document.body.innerHTML = '<video></video>'
    video = document.querySelector('video')!
    box = { left: 100, top: 100 }
    ended = false
    Object.defineProperties(video, {
      duration: { value: 120 },
      played: { value: { length: 0 } },
      readyState: { value: 4 },
      ended: { get: () => ended },
      getBoundingClientRect: { value: () => ({ ...box, right: box.left + 640, bottom: box.top + 360, width: 640, height: 360 }) }
    })
    ;(window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL('https://video.example/film')
    new Function(videoPillScript('n', texts))()
  })

  afterEach(() => {
    ;(self as unknown as { __lucium_tools?: { videoPill?: { stop(): void } } }).__lucium_tools?.videoPill?.stop()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('shows over the video under the pointer, out of the reach of screen readers, and goes 1.5 s after the pointer left', () => {
    expect(pill()).toBeNull()
    pointAt(300, 200)
    expect(pill()?.className).toBe('pill normal')
    expect(shadow!.host.getAttribute('aria-hidden')).toBe('true')
    pointAt(10, 10)
    vi.advanceTimersByTime(PILL_HIDE_MS - 1)
    expect(pill()).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(pill()).toBeNull()
  })

  it('is not brought up by a movement the page fakes, nor over a video the page hides or that ended', () => {
    pointAt(300, 200, false)
    expect(pill()).toBeNull()
    video.style.visibility = 'hidden'
    pointAt(300, 200)
    expect(pill()).toBeNull()
    video.style.visibility = ''
    ended = true
    pointAt(300, 200)
    expect(pill()).toBeNull()
  })

  it('stays while another box of the page scrolls, and goes when its video moved', () => {
    const chat = document.body.appendChild(document.createElement('div'))
    pointAt(300, 200)
    chat.dispatchEvent(new Event('scroll'))
    expect(pill()).not.toBeNull()
    box = { left: 100, top: 40 }
    window.dispatchEvent(new Event('scroll'))
    expect(pill()).toBeNull()
  })

  it('lives in an element the styles of the site cannot reach', () => {
    pointAt(300, 200)
    const style = shadow!.host.getAttribute('style')!
    for (const rule of ['all: initial', 'display: block', 'position: fixed', 'width: 0', 'height: 0', 'z-index: 2147483647']) expect(style).toContain(`${rule} !important`)
    expect(style.indexOf('all: initial')).toBeLessThan(style.indexOf('display: block'))
  })

  it('names one video only: the one pointed at before is forgotten', () => {
    const earlier = document.body.appendChild(document.createElement('video'))
    earlier.setAttribute('data-mark', '')
    pointAt(300, 200)
    press(pill()!, 'click', true)
    expect(earlier.hasAttribute('data-mark')).toBe(false)
    expect(video.hasAttribute('data-mark')).toBe(true)
  })

  it('offers no hiding per site over a local file, which has none', () => {
    ;(window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL('file:///Users/me/film.mp4')
    pointAt(300, 200)
    press(pill()!, 'contextmenu', true)
    expect([...shadow!.querySelectorAll('.menu div')].map((item) => item.textContent)).toEqual(['Plus jamais'])
  })

  it('goes at once with Escape, until the pointer has left the video', () => {
    pointAt(300, 200)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(pill()).toBeNull()
    pointAt(310, 200)
    expect(pill()).toBeNull()
    pointAt(10, 10)
    pointAt(300, 200)
    expect(pill()).not.toBeNull()
  })

  it('floats on a real click only, naming the video', () => {
    pointAt(300, 200)
    press(pill()!, 'click', false)
    expect(lines).toEqual([])
    expect(video.hasAttribute('data-mark')).toBe(false)
    press(pill()!, 'click', true)
    expect(lines).toEqual([`${TOOL_CHANNEL}n:{"tool":"pill","action":"float"}`])
    expect(video.hasAttribute('data-mark')).toBe(true)
    expect(parseToolMessage(lines[0], 'n')).toEqual({ tool: 'pill', action: 'float' })
  })

  it('offers on a right click to hide it here or everywhere', () => {
    pointAt(300, 200)
    press(pill()!, 'contextmenu', true)
    const items = [...shadow!.querySelectorAll('.menu div')]
    expect(items.map((item) => item.textContent)).toEqual(['Masquer', 'Plus jamais'])
    press(items[0]!, 'click', true)
    expect(parseToolMessage(lines.at(-1), 'n')).toEqual({ tool: 'pill', action: 'hide-site' })
    expect(parseToolMessage(`${TOOL_CHANNEL}n:{"tool":"pill","action":"quit"}`, 'n')).toBe('invalid')
  })
})

describe('the pages that carry the pill', () => {
  const settings = createInitialState({ now: 1, newId: () => Math.random().toString() }).settings

  it('is on by default for a web page, and not for a hidden site, a private tab, or another kind of page', () => {
    const on = (patch: object, url = 'https://video.example/a', mayRemember = true) => pageToolsFor({ ...settings, ...patch }, url, false, mayRemember).videoPill
    expect(on({})).toBe(true)
    expect(on({ videoPill: false })).toBe(false)
    expect(on({ videoPillHiddenSites: ['video.example'] })).toBe(false)
    expect(on({}, 'https://video.example/a', false)).toBe(false)
    expect(on({}, 'chrome-extension://abc/page.html')).toBe(false)
  })

  it('stays on unless the file says false, and reads only host names', () => {
    expect(cleanWebToolsSettings({ ...settings, videoPill: 'no' as never }).videoPill).toBe(true)
    expect(cleanWebToolsSettings({ ...settings, videoPill: false }).videoPill).toBe(false)
    expect(cleanWebToolsSettings({ ...settings, videoPillHiddenSites: 'x' as never }).videoPillHiddenSites).toEqual([])
  })

  it('takes its colours from the values of the fixed palette', () => {
    const palette = readFileSync('src/renderer/palette.css', 'utf8')
    for (const [name, value] of Object.entries(PILL_COLORS)) expect(palette).toContain(`--fixed-video-pill-${name}: ${value};`)
  })
})
