// The "detach" pill, run against a made-up page: when it shows, what a click says to the application, and that the page can neither click
// it nor have the user click it without having seen it. What the browser itself computes (occlusion, the cascade) is not made up here.

import { describe, expect, it, vi } from 'vitest'
import { parseToolMessage } from '@shared/page-tools'
import { POPOUT_MIN_HEIGHT, POPOUT_MIN_WIDTH, POPOUT_STILL_MS, VIDEO_POPOUT_SCRIPTS } from './video-popout-script'

type Listener = (event: Record<string, unknown>) => void

class FakeElement {
  isConnected = false
  type = ''
  textContent = ''
  properties = new Map<string, [string, string]>()
  attributes = new Map<string, string>()
  listeners: Record<string, Listener> = {}
  children: FakeElement[] = []
  mode = ''
  shown = false
  parentNode: unknown = null
  box = { width: 129, height: 30 }
  getBoundingClientRect() {
    return this.box
  }
  tabIndex = 0
  adoptedStyleSheets: FakeSheet[] = []
  style = { setProperty: (name: string, value: string, priority: string) => this.properties.set(name, [value, priority]) }
  attachShadow({ mode }: { mode: string }) {
    this.mode = mode
    const children = this.children
    const host = this
    return {
      appendChild: (child: FakeElement) => children.push(child),
      set adoptedStyleSheets(sheets: FakeSheet[]) {
        host.adoptedStyleSheets = sheets
      }
    }
  }
  matches(selector: string) {
    return selector === ':popover-open' && this.shown && this.isConnected
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }
  addEventListener(type: string, listener: Listener) {
    this.listeners[type] = listener
  }
  showPopover() {
    this.shown = true
  }
  remove() {
    this.isConnected = false
    this.shown = false
    this.parentNode = null
  }
}

class FakeSheet {
  text = ''
  replaceSync(text: string) {
    this.text = text
  }
}

type Entry = { isVisible?: boolean; time: number }

class FakeVideo {
  paused = false
  ended = false
  readyState = 4
  videoWidth = 1280
  videoHeight = 720
  isConnected = true
  visible = true
  checkVisibility(options: Record<string, boolean>) {
    return this.visible || !(options['opacityProperty'] && options['visibilityProperty'])
  }
  constructor(readonly box = { left: 100, top: 50, width: 640, height: 360 }) {}
  getBoundingClientRect() {
    return { ...this.box, right: this.box.left + this.box.width, bottom: this.box.top + this.box.height }
  }
}

function page(videos: FakeVideo[]) {
  const clock = { now: 1000 }
  const observers: FakeObserver[] = []
  class FakeObserver {
    targets: unknown[] = []
    pending: Entry[] = []
    constructor(
      readonly deliver: (entries: Entry[]) => void,
      readonly options: Record<string, unknown>
    ) {
      observers.push(this)
    }
    observe(target: unknown) {
      this.targets.push(target)
    }
    takeRecords() {
      return this.pending.splice(0)
    }
    disconnect() {
      this.targets = []
    }
  }
  const added: FakeElement[] = []
  const listeners: Record<string, Listener> = {}
  const document = {
    pictureInPictureElement: null as unknown,
    querySelectorAll: (selector: string) => (selector === 'video, audio' ? videos : []),
    createElement: () => new FakeElement(),
    documentElement: { appendChild: (element: FakeElement) => ((element.isConnected = true), (element.parentNode = document.documentElement), added.push(element)), addEventListener: vi.fn(), removeEventListener: vi.fn() } as Record<string, unknown>
  }
  const lines: string[] = []
  const warn = vi.fn()
  const self: Record<string, unknown> = {}
  const run = (code: string) =>
    new Function('self', 'document', 'HTMLVideoElement', 'addEventListener', 'removeEventListener', 'innerWidth', 'performance', 'console', 'CSSStyleSheet', 'IntersectionObserver', code)(
      self,
      document,
      FakeVideo,
      (type: string, listener: Listener) => (listeners[type] = listener),
      (type: string) => delete listeners[type],
      1200,
      { now: () => clock.now },
      { debug: (line: string) => lines.push(line), warn },
      FakeSheet,
      FakeObserver
    )
  run(VIDEO_POPOUT_SCRIPTS.install('secret'))
  const move = (x: number, y: number) => listeners['pointermove']?.({ clientX: x, clientY: y })
  /** What the browser says of the button of the last pill, now. */
  const seen = (isVisible: boolean) => observers.at(-1)!.deliver([{ isVisible, time: clock.now }])
  const wait = (ms: number) => (clock.now += ms)
  const click = (over: Record<string, unknown> = {}) => added.at(-1)!.children[0]!.listeners['click']!({ isTrusted: true, detail: 1, timeStamp: clock.now, stopPropagation: vi.fn(), preventDefault: vi.fn(), ...over })
  /** A pill under the pointer, seen by the user for long enough. */
  const ready = () => {
    move(300, 200)
    seen(true)
    wait(POPOUT_STILL_MS)
  }
  const reports = () => lines.map((line) => parseToolMessage(line, 'secret'))
  return { added, lines, listeners, document, observers, move, run, seen, wait, click, ready, reports, warn }
}

describe('the detach pill on a video', () => {
  it('shows at the top right of the video under the pointer, in a closed shadow root, in the top layer', () => {
    const { added, move } = page([new FakeVideo()])
    move(300, 200)
    const [pill] = added
    expect(pill!.isConnected).toBe(true)
    expect(pill!.mode).toBe('closed')
    // Tab does not reach it.
    expect(pill!.children[0]!.tabIndex).toBe(-1)
    expect(pill!.shown).toBe(true)
    // Everything the host is drawn with is in the sheet of the shadow root: an !important `:host` rule there wins over the page's
    // stylesheets and over the style attribute the page may rewrite.
    const css = pill!.adoptedStyleSheets[0]!.text
    expect(css).toMatch(/^:host\{all:initial!important;/)
    expect(css).toContain('left:732px!important;')
    expect(css).toContain('top:58px!important;')
    // A flex box has no ::first-line nor ::first-letter the page could repaint the label with.
    expect(css).toContain('display:flex!important;')
    expect(css).toContain(':host::before,:host::after{content:none!important;display:none!important}')
    expect(css.match(/:host\{([^}]*)\}/)![1]!.split(';').filter(Boolean).every((rule) => rule.endsWith('!important'))).toBe(true)
    expect(pill!.properties.size).toBe(0)
  })

  it('goes away when the pointer leaves the video, and comes back on it', () => {
    const { added, move } = page([new FakeVideo()])
    move(300, 200)
    move(20, 20)
    expect(added[0]!.isConnected).toBe(false)
    move(300, 200)
    expect(added.filter((element) => element.isConnected)).toHaveLength(1)
    // The new pill is drawn too.
    expect(added.at(-1)!.adoptedStyleSheets[0]!.text).toContain('left:732px!important;')
  })

  it('shows nothing without a video, on a small one, or while a video floats in the system window', () => {
    const none = page([])
    none.move(300, 200)
    expect(none.added).toEqual([])
    const small = page([new FakeVideo({ left: 0, top: 0, width: POPOUT_MIN_WIDTH - 1, height: POPOUT_MIN_HEIGHT })])
    small.move(10, 10)
    expect(small.added).toEqual([])
    const floating = page([new FakeVideo()])
    floating.document.pictureInPictureElement = {}
    floating.move(300, 200)
    expect(floating.added).toEqual([])
  })

  it('shows no pill on a video the user cannot see', () => {
    const video = new FakeVideo()
    video.visible = false
    const { added, move } = page([video])
    move(300, 200)
    expect(added).toEqual([])
  })

  it('goes to the video the user sees, not to a hidden one before it', () => {
    const hidden = new FakeVideo({ left: 0, top: 500, width: 640, height: 360 })
    hidden.visible = false
    const { added, move } = page([hidden, new FakeVideo()])
    move(300, 200)
    expect(added).toHaveLength(1)
  })

  it('takes the pill away when the page hides the video under it', () => {
    const video = new FakeVideo()
    const { added, move } = page([video])
    move(300, 200)
    video.visible = false
    move(300, 200)
    expect(added[0]!.isConnected).toBe(false)
  })

  it('asks the application on a real click, and on that one only', () => {
    const { observers, ready, click, reports } = page([new FakeVideo()])
    ready()
    expect(observers[0]!.options).toMatchObject({ trackVisibility: true, delay: 100 })
    click({ isTrusted: false })
    // Enter or Space on a button the user did not aim at.
    click({ detail: 0 })
    expect(reports()).toEqual([])
    click()
    expect(reports()).toEqual([{ tool: 'popout' }])
  })

  it.each([
    ['the browser has said nothing of it yet', (p: ReturnType<typeof page>) => (p.move(300, 200), p.wait(POPOUT_STILL_MS))],
    ['it is covered or faded', (p: ReturnType<typeof page>) => (p.ready(), p.seen(false))],
    ['it has been uncovered for too short a time', (p: ReturnType<typeof page>) => (p.ready(), p.seen(false), p.seen(true), p.wait(POPOUT_STILL_MS - 1))],
    ['the browser has a cover not delivered yet', (p: ReturnType<typeof page>) => (p.ready(), p.observers[0]!.pending.push({ isVisible: false, time: 1500 }))],
    ['the browser cannot tell what is visible', (p: ReturnType<typeof page>) => (p.move(300, 200), p.observers[0]!.deliver([{ time: 1000 }]), p.wait(POPOUT_STILL_MS))],
    ['it has just come under the pointer', (p: ReturnType<typeof page>) => (p.move(300, 200), p.seen(true), p.wait(POPOUT_STILL_MS - 1))],
    ['the page took it out of the top layer', (p: ReturnType<typeof page>) => (p.ready(), (p.added[0]!.shown = false))],
    ['the page moved it into an element of its own', (p: ReturnType<typeof page>) => (p.ready(), (p.added[0]!.parentNode = {}))],
    ['a zoom of the page made it huge', (p: ReturnType<typeof page>) => (p.ready(), (p.added[0]!.children[0]!.box = { width: 516, height: 120 }))]
  ])('ignores a click, and says so, when %s', (_, arrange) => {
    const made = page([new FakeVideo()])
    arrange(made)
    made.click()
    expect(made.reports()).toEqual([])
    expect(made.warn).toHaveBeenCalledWith(expect.stringContaining('click on the detach pill ignored'))
  })

  it('waits again after the video, and the pill with it, moved under the pointer', () => {
    const video = new FakeVideo()
    const { ready, move, wait, click, reports } = page([video])
    ready()
    video.box.left += 40
    move(300, 200)
    wait(POPOUT_STILL_MS - 1)
    click()
    expect(reports()).toEqual([])
    wait(1)
    click()
    expect(reports()).toEqual([{ tool: 'popout' }])
  })

  it('waits again after the page took the pill out and it was put back', () => {
    const { added, ready, move, seen, click, reports } = page([new FakeVideo()])
    ready()
    added[0]!.remove()
    move(300, 200)
    seen(true)
    click()
    expect(reports()).toEqual([])
  })

  it('leaves nothing behind when it is taken out', () => {
    const { added, listeners, move, run } = page([new FakeVideo()])
    move(300, 200)
    run(VIDEO_POPOUT_SCRIPTS.uninstall)
    expect(added[0]!.isConnected).toBe(false)
    expect(Object.keys(listeners)).toEqual([])
  })
})
