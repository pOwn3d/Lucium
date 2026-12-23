// A full-page capture of a page that scrolls in a block of its own. The scripts the capture really sends are run over a fake DOM, whose block is
// as tall as the window minus a fixed bar, so that a taller window (the emulation of the capture) changes what the page measures.

import { describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'
import { CAPTURE_MAX_HEIGHT, CAPTURE_MAX_WIDTH, RELEASE_CAPTURE_SCRIPT, STOP_CAPTURE_SCRIPT, prepareFullCaptureScript } from './electron-page-scripts'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('./png-stitch', () => ({ stitchPngs: async (strips: Buffer[]) => Buffer.concat(strips) }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))

const WIDTH = 1000
const WINDOW = 800
const BAR = 60

interface Layout {
  /** How tall what the block holds is, in a window `height` tall that was at most `tallest`: what a taller window loaded stays loaded. */
  content: (height: number, tallest: number) => number
  /** How tall the block is, in a window `height` tall. */
  block?: (height: number) => number
  /** What the document itself can scroll by. */
  overflow?: number
  /** The page has no block of its own: the document holds `content`. */
  plain?: boolean
  /** Where the reader was. */
  at?: number
  /** How wide what the block holds is, when wider than the block; may follow the block's width. */
  wide?: number | ((block: number) => number)
  /** How wide the block is, in a window `width` wide. */
  breadth?: (width: number) => number
  /** The width of a classic scrollbar (Linux, Windows): it takes it from the block while the block hides something below. */
  bar?: number
  /** The `overflow-x` of the block. */
  overflowX?: string
}

function fakePage({ content, block = (height) => height - BAR, overflow = 0, plain = false, at = 0, wide = 0, breadth = (width) => width, bar = 0, overflowX = 'auto' }: Layout) {
  const win = { width: WIDTH, height: WINDOW, tallest: WINDOW }
  const scroller = (client: () => number, held: () => number, box = () => win.width, across: (inside: number) => number = () => 0) => {
    let top = 0
    let left = 0
    const clamp = (value: number): number => Math.min(Math.max(value, 0), Math.max(0, held() - client()))
    return {
      get clientWidth() {
        return box() - (held() > client() ? bar : 0)
      },
      get offsetWidth() {
        return box()
      },
      get scrollWidth() {
        return Math.max(across(this.clientWidth), this.clientWidth)
      },
      get scrollLeft() {
        return Math.min(left, this.scrollWidth - this.clientWidth)
      },
      set scrollLeft(value: number) {
        left = value
      },
      get clientHeight() {
        return client()
      },
      get scrollHeight() {
        return Math.max(held(), client())
      },
      get scrollTop() {
        return clamp(top)
      },
      set scrollTop(value: number) {
        top = clamp(value)
      },
      scrollTo(options: { top: number; left?: number }) {
        this.scrollTop = options.top
        if (options.left !== undefined) this.scrollLeft = options.left
      }
    }
  }
  const inner = scroller(() => block(win.height), () => content(win.height, win.tallest), () => breadth(win.width), typeof wide === 'number' ? () => wide : wide)
  const root = scroller(() => win.height, () => (plain ? content(win.height, win.tallest) : win.height + overflow))
  ;(plain ? root : inner).scrollTop = at
  const globals: Record<string, unknown> = {}
  // The height the page was last drawn at: what is drawn on demand is only painted by a frame.
  const painted = { height: WINDOW }
  const frame = (draw: () => void): void => {
    painted.height = win.height
    draw()
  }
  const run = async (code: string): Promise<unknown> => {
    const document = { scrollingElement: root, documentElement: root, body: { querySelectorAll: () => (plain ? [] : [inner]) } }
    // The walk's own pauses pass at once; the half-second limit of a frame never wins over a page that draws.
    const later = (done: () => void, ms: number): void => void (ms < 500 && done())
    const script = new Function('innerWidth', 'innerHeight', 'getComputedStyle', 'document', 'setTimeout', 'globalThis', 'requestAnimationFrame', `return ${code}`)
    return await script(win.width, win.height, () => ({ overflowY: 'auto', overflowX }), document, later, globals, frame)
  }
  return { win, inner, root, run, painted }
}

async function capture(layout: Layout) {
  const fake = fakePage(layout)
  const { page, wc } = await makePage()
  wc.executeJavaScriptInIsolatedWorld.mockImplementation((async (_world: number, sources: Array<{ code: string }>) => (sources[0]!.code === 'window.devicePixelRatio' ? 1 : fake.run(sources[0]!.code))) as never)
  const shots: Array<{ width: number; left: number; height: number; blockTop: number; blockHeight: number; hidden: number; painted: number }> = []
  const resizes: number[] = []
  wc.debugger.sendCommand = async (method: string, params?: unknown) => {
    if (method === 'Emulation.setDeviceMetricsOverride') {
      fake.win.height = (params as { height: number }).height
      fake.win.width = (params as { width: number }).width
      fake.win.tallest = Math.max(fake.win.tallest, fake.win.height)
      resizes.push(fake.win.height)
    }
    if (method === 'Emulation.clearDeviceMetricsOverride') Object.assign(fake.win, { width: WIDTH, height: WINDOW })
    if (method === 'Page.getLayoutMetrics') {
      const size = { width: fake.win.width, height: fake.root.scrollHeight }
      return { cssContentSize: size, contentSize: size }
    }
    if (method === 'Page.captureScreenshot') shots.push({ width: fake.win.width, left: fake.inner.scrollLeft, height: fake.win.height, blockTop: fake.inner.scrollTop, blockHeight: fake.inner.clientHeight, hidden: fake.inner.scrollHeight - fake.inner.clientHeight, painted: fake.painted.height })
    return { data: Buffer.from('png').toString('base64') }
  }
  const cuts: number[] = []
  await page.capture(true, undefined, (max) => cuts.push(max))
  return { fake, shot: shots[0]!, cuts, resizes }
}

describe('the full-page capture of a page that scrolls in a block', () => {
  it('shoots the block from its top with all it holds, then gives the reader their place back', async () => {
    const { fake, shot, cuts } = await capture({ content: () => 3000, at: 900 })
    expect(shot).toEqual({ width: WIDTH, left: 0, height: 3060, blockTop: 0, blockHeight: 3000, hidden: 0, painted: 3060 })
    expect(fake.inner.scrollTop).toBe(900)
    expect(cuts).toEqual([])
  })

  it('widens the window for a block wider than it, shoots it from the left, then gives the reader their place back', async () => {
    const { fake, shot } = await capture({ content: () => 3000, wide: 1400 })
    expect(shot).toMatchObject({ width: 1400, left: 0, hidden: 0 })
    expect(fake.win.width).toBe(WIDTH)
  })

  it.each([
    ['takes 70 % of the window', (width: number) => Math.round(width * 0.7), 2286],
    ['sits next to a bar of 200 px', (width: number) => width - 200, 1800]
  ])('widens the window until a block that %s shows all its width', async (_name, breadth, width) => {
    const { shot } = await capture({ content: () => 3000, wide: 1600, breadth })
    expect(shot.width).toBeGreaterThanOrEqual(width)
    expect(shot.width).toBeLessThanOrEqual(width + 2)
  })

  it.each([
    ['is capped in width', { wide: 1600, breadth: (width: number) => Math.min(width, 900) }],
    ['holds something that widens with it', { wide: (block: number) => block + 400 }]
  ])('gives the window its width back for a block that %s', async (_name, layout) => {
    const { shot } = await capture({ content: () => 3000, ...layout })
    expect(shot).toMatchObject({ width: WIDTH, blockHeight: 3000, hidden: 0 })
  })

  it('leaves no blank where a classic scrollbar was, once the block holds everything', async () => {
    const { shot } = await capture({ content: () => 3000, wide: 1400, bar: 15 })
    expect(shot.width).toBe(1400)
  })

  it('stops at the widest window, and keeps what it gained', async () => {
    const { shot } = await capture({ content: () => 3000, wide: 40_000 })
    expect(shot.width).toBe(CAPTURE_MAX_WIDTH)
  })

  it('puts the block back to where the reader was across', async () => {
    const fake = fakePage({ content: () => 3000, wide: 1400 })
    fake.inner.scrollLeft = 250
    await fake.run(prepareFullCaptureScript(CAPTURE_MAX_HEIGHT))
    expect(fake.inner.scrollLeft).toBe(0)
    await fake.run(RELEASE_CAPTURE_SCRIPT)
    expect(fake.inner.scrollLeft).toBe(250)
  })

  it('does not widen the window for what the block hides on purpose across', async () => {
    const { shot } = await capture({ content: () => 3000, wide: 1400, overflowX: 'hidden' })
    expect(shot.width).toBe(WIDTH)
  })

  it('looks again once the window is taller, for what is only laid out then', async () => {
    // Blocks drawn on demand: their real height shows once they are in the window.
    const { fake, shot } = await capture({ content: (height) => (height > 2000 ? 4000 : 3000), at: 900 })
    expect(shot).toEqual({ width: WIDTH, left: 0, height: 4060, blockTop: 0, blockHeight: 4000, hidden: 0, painted: 4060 })
    expect(fake.inner.scrollTop).toBe(900)
  })

  it('keeps growing while each taller window loads a little more', async () => {
    const { shot } = await capture({ content: (_height, tallest) => Math.min(6000, 3000 + tallest / 2) })
    expect(shot).toMatchObject({ height: 6060, blockHeight: 6000, hidden: 0 })
  })

  it('stops growing when a taller window leaves as much out as before', async () => {
    // An endless feed: every taller window loads as much again.
    const { shot, resizes } = await capture({ content: (_height, tallest) => tallest + 500 })
    expect(shot.height).toBe(1920)
    expect(Math.max(...resizes)).toBe(1920)
  })

  it.each([
    [0.5, 9460],
    [0.3, 9300]
  ])('does not grow for an end space of %s window, only for what the page holds', async (share, height) => {
    // The room editors and course pages keep under their text, in vh.
    const { shot, cuts } = await capture({ content: (window) => 9000 + window * share })
    expect(shot).toMatchObject({ height, painted: height })
    expect(cuts).toEqual([])
  })

  it('grows for what is loaded late, not for the end space in vh next to it', async () => {
    const { shot } = await capture({ content: (height, tallest) => (tallest > 2000 ? 4000 : 3000) + height / 2 })
    expect(shot).toMatchObject({ height: 4460, painted: 4460 })
  })

  it('reaches the end of a block that takes a share of the window', async () => {
    const { shot, resizes } = await capture({ content: () => 3000, block: (height) => height * 0.8 })
    expect(shot).toMatchObject({ height: 3750, hidden: 0 })
    // In one go after the first: the look a little shorter, then the height that its share asks for.
    expect(resizes).toEqual([3160, 2960, 3750])
  })

  it('says it was cut when the block only gets past the maximum by growing', async () => {
    const { shot, cuts } = await capture({ content: (_height, tallest) => (tallest > 2000 ? 200_000 : 3000) })
    expect(shot.height).toBe(CAPTURE_MAX_HEIGHT)
    expect(cuts).toEqual([CAPTURE_MAX_HEIGHT])
  })

  it('cuts the bottom, not the top, of a block longer than the maximum, and says so', async () => {
    const { shot, cuts } = await capture({ content: () => 300_000, at: 900 })
    expect(shot).toMatchObject({ height: CAPTURE_MAX_HEIGHT, blockTop: 0 })
    expect(cuts).toEqual([CAPTURE_MAX_HEIGHT])
  })

  it('does not chase a block that grows as fast as the window', async () => {
    // Sections as tall as the window: a taller window never holds them all.
    const { shot } = await capture({ content: (height) => height * 4, at: 900 })
    expect(shot).toMatchObject({ height: WINDOW + (WINDOW * 4 - (WINDOW - BAR)), blockTop: 0 })
  })

  it.each([0, 150])('gives the window back for a block that does not grow with it, document overflowing by %s px', async (overflow) => {
    const { shot, cuts } = await capture({ content: () => 30_000, block: () => 700, overflow })
    expect(shot.height).toBe(WINDOW)
    expect(cuts).toEqual([])
  })

  it('leaves a document that overflows around a small box as it is', async () => {
    // A title, a box of 500 px that scrolls, a footer: 950 px in all, which the picture of the document shows right.
    const { shot, resizes } = await capture({ content: () => 5000, block: () => 500, overflow: 150 })
    expect(shot.height).toBe(WINDOW)
    expect(resizes).toEqual([])
  })

  it('finds the block of a document that overflows by a few pixels', async () => {
    const { shot } = await capture({ content: () => 3000, overflow: 24 })
    expect(shot.blockHeight).toBeGreaterThanOrEqual(3000)
  })

  it('leaves a page that scrolls as a document where it was, and the window as it is', async () => {
    const { fake, shot } = await capture({ content: () => 3000, plain: true, at: 500 })
    expect(shot.height).toBe(WINDOW)
    expect(fake.root.scrollTop).toBe(500)
  })
})

describe('the walk of a cancelled capture', () => {
  it('ends at its next step once told to stop, and the next capture walks again', async () => {
    const fake = fakePage({ content: () => 30_000, plain: true })
    let steps = 0
    const moved = Object.getOwnPropertyDescriptor(fake.root, 'scrollTop')!
    Object.defineProperty(fake.root, 'scrollTop', { get: moved.get, set: (value: number) => { steps++; moved.set!.call(fake.root, value) } })
    const walk = fake.run(prepareFullCaptureScript(CAPTURE_MAX_HEIGHT))
    await fake.run(STOP_CAPTURE_SCRIPT)
    await walk
    // The first step, the move to the bottom that ends every walk, and the place given back.
    expect(steps).toBe(3)
    steps = 0
    await fake.run(prepareFullCaptureScript(CAPTURE_MAX_HEIGHT))
    expect(steps).toBeGreaterThan(30)
  })
})
