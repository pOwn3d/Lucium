// The "detach" pill, run against a made-up page: when it shows, what a click says to the application, and that the page cannot click it.

import { describe, expect, it, vi } from 'vitest'
import { parseToolMessage } from '@shared/page-tools'
import { POPOUT_MIN_HEIGHT, POPOUT_MIN_WIDTH, VIDEO_POPOUT_SCRIPTS } from './video-popout-script'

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
  style = { setProperty: (name: string, value: string, priority: string) => this.properties.set(name, [value, priority]) }
  attachShadow({ mode }: { mode: string }) {
    this.mode = mode
    return { appendChild: (child: FakeElement) => this.children.push(child) }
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
  }
}

class FakeVideo {
  paused = false
  ended = false
  readyState = 4
  videoWidth = 1280
  videoHeight = 720
  isConnected = true
  constructor(readonly box = { left: 100, top: 50, width: 640, height: 360 }) {}
  getBoundingClientRect() {
    return { ...this.box, right: this.box.left + this.box.width, bottom: this.box.top + this.box.height }
  }
}

function page(videos: FakeVideo[]) {
  const added: FakeElement[] = []
  const listeners: Record<string, Listener> = {}
  const document = {
    pictureInPictureElement: null as unknown,
    querySelectorAll: (selector: string) => (selector === 'video, audio' ? videos : []),
    createElement: () => new FakeElement(),
    documentElement: { appendChild: (element: FakeElement) => ((element.isConnected = true), added.push(element)), addEventListener: vi.fn(), removeEventListener: vi.fn() }
  }
  const lines: string[] = []
  const self: Record<string, unknown> = {}
  const run = (code: string) =>
    new Function('self', 'document', 'HTMLVideoElement', 'addEventListener', 'removeEventListener', 'innerWidth', 'performance', 'console', code)(
      self,
      document,
      FakeVideo,
      (type: string, listener: Listener) => (listeners[type] = listener),
      (type: string) => delete listeners[type],
      1200,
      { now: () => 1000 },
      { debug: (line: string) => lines.push(line), warn: vi.fn() }
    )
  run(VIDEO_POPOUT_SCRIPTS.install('secret'))
  const move = (x: number, y: number) => listeners['pointermove']?.({ clientX: x, clientY: y })
  return { added, lines, listeners, document, move, run }
}

const click = (isTrusted: boolean) => ({ isTrusted, stopPropagation: vi.fn(), preventDefault: vi.fn() })

describe('the detach pill on a video', () => {
  it('shows at the top right of the video under the pointer, in a closed shadow root, in the top layer', () => {
    const { added, move } = page([new FakeVideo()])
    move(300, 200)
    const [pill] = added
    expect(pill!.isConnected).toBe(true)
    expect(pill!.mode).toBe('closed')
    expect(pill!.shown).toBe(true)
    expect(pill!.properties.get('left')).toEqual(['732px', 'important'])
    expect(pill!.properties.get('top')).toEqual(['58px', 'important'])
    // Nothing the page's stylesheets could take over.
    expect([...pill!.properties.values()].every(([, priority]) => priority === 'important')).toBe(true)
  })

  it('goes away when the pointer leaves the video, and comes back on it', () => {
    const { added, move } = page([new FakeVideo()])
    move(300, 200)
    move(20, 20)
    expect(added[0]!.isConnected).toBe(false)
    move(300, 200)
    expect(added.filter((element) => element.isConnected)).toHaveLength(1)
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

  it('asks the application on a real click, and on that one only', () => {
    const { added, lines, move } = page([new FakeVideo()])
    move(300, 200)
    const button = added[0]!.children[0]!
    button.listeners['click']!(click(false))
    expect(lines).toEqual([])
    button.listeners['click']!(click(true))
    expect(lines.map((line) => parseToolMessage(line, 'secret'))).toEqual([{ tool: 'popout' }])
  })

  it('leaves nothing behind when it is taken out', () => {
    const { added, listeners, move, run } = page([new FakeVideo()])
    move(300, 200)
    run(VIDEO_POPOUT_SCRIPTS.uninstall)
    expect(added[0]!.isConnected).toBe(false)
    expect(Object.keys(listeners)).toEqual([])
  })
})
