// What a page captures, and what captures it. The picture of its hover card is a small JPEG made straight from the capture (`thumbnail`). A page
// given the camera, the microphone or the screen says so to the sleep sweep (`usesCapture`), which then neither freezes nor frees it, until the
// page goes elsewhere: Electron does not say when a capture ends. The page of the engine runs over a fake web contents (electron-page.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'
import { CAPTURE_MAX_HEIGHT, CAPTURE_MAX_WIDTH, RELEASE_CAPTURE_SCRIPT, STOP_CAPTURE_SCRIPT, readCaptureSize } from './electron-page-scripts'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('./png-stitch', () => ({ stitchPngs: async (strips: Buffer[]) => Buffer.concat(strips) }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))

describe('the picture of a page for its hover card', () => {
  /** A capture of the page, `width` wide: what it was asked to become, and whether it was ever made a PNG. */
  const capture = (width: number, empty = false) => {
    const asked = { resized: [] as unknown[], png: 0, quality: [] as number[] }
    const image = (w: number): unknown => ({
      isEmpty: () => empty,
      getSize: () => ({ width: w, height: w / 2 }),
      resize: (options: { width: number }) => {
        asked.resized.push(options)
        return image(options.width)
      },
      toJPEG: (quality: number) => {
        asked.quality.push(quality)
        return Buffer.from(`jpeg ${w}`)
      },
      toPNG: () => {
        asked.png++
        return Buffer.from('png')
      }
    })
    return { asked, image: image(width) }
  }

  it('is scaled and encoded straight from the capture, never through a PNG', async () => {
    const { page, wc } = await makePage()
    const shot = capture(2880)
    ;(wc as unknown as { capturePage: () => Promise<unknown> }).capturePage = async () => shot.image
    expect((await page.thumbnail(640, 72)).toString()).toBe('jpeg 640')
    expect(shot.asked).toEqual({ resized: [{ width: 640, quality: 'good' }], png: 0, quality: [72] })
  })

  it('keeps a capture that is small already, and gives nothing for a page that drew nothing', async () => {
    const { page, wc } = await makePage()
    const small = capture(500)
    ;(wc as unknown as { capturePage: () => Promise<unknown> }).capturePage = async () => small.image
    expect((await page.thumbnail(640, 72)).toString()).toBe('jpeg 500')
    expect(small.asked.resized).toEqual([])
    const empty = capture(2880, true)
    ;(wc as unknown as { capturePage: () => Promise<unknown> }).capturePage = async () => empty.image
    expect((await page.thumbnail(640, 72)).length).toBe(0)
  })
})

// The mock of `executeJavaScriptInIsolatedWorld` is typed without arguments by makePage; these tests read the script it is given.
const isolated = (hook: (world: number, sources: Array<{ code: string }>) => Promise<unknown>) => hook as unknown as () => Promise<unknown>

// « Page entière »: the page sets its own size. It is taken whole, in strips Chromium can draw (16 384 device px at most), and joined; only a safety bound cuts it.
describe('the capture of a whole page', () => {
  const shoot = async (size: { width: number; height: number }, onCut?: (max: number) => void, scale = 1) => {
    const { page, wc } = await makePage()
    wc.executeJavaScriptInIsolatedWorld.mockImplementation(isolated(async (_world: number, sources: Array<{ code: string }>) => (sources[0]!.code === 'window.devicePixelRatio' ? scale : undefined)))
    const sent: Array<{ method: string; params?: unknown }> = []
    wc.debugger.sendCommand = async (method: string, params?: unknown) => {
      sent.push({ method, params })
      return method === 'Page.getLayoutMetrics' ? { cssContentSize: size, contentSize: size } : { data: Buffer.from('png').toString('base64') }
    }
    await page.capture(true, undefined, onCut).catch((error: unknown) => error)
    return sent.filter((command) => command.method === 'Page.captureScreenshot').map((command) => (command.params as { clip: unknown }).clip)
  }

  it('takes the page as it is, in one picture, when it is of a usual size', async () => {
    expect(await shoot({ width: 1280.4, height: 5000 })).toEqual([{ x: 0, y: 0, width: 1281, height: 5000, scale: 1 }])
  })

  it('takes a page taller than 16 384 px whole, strip by strip, without saying it cut anything', async () => {
    const cuts: number[] = []
    const clips = await shoot({ width: 1280, height: 40_000 }, (max) => cuts.push(max))
    expect(clips).toEqual([
      { x: 0, y: 0, width: 1280, height: 16_384, scale: 1 },
      { x: 0, y: 16_384, width: 1280, height: 16_384, scale: 1 },
      { x: 0, y: 32_768, width: 1280, height: 7232, scale: 1 }
    ])
    expect(cuts).toEqual([])
  })

  it('cuts only at the safety bound, and says where', async () => {
    const cuts: number[] = []
    const clips = (await shoot({ width: 1280, height: 1_000_000 }, (max) => cuts.push(max))) as Array<{ y: number; height: number }>
    expect(clips.at(-1)!.y + clips.at(-1)!.height).toBe(CAPTURE_MAX_HEIGHT)
    expect(cuts).toEqual([CAPTURE_MAX_HEIGHT])
  })

  it('cuts a Retina page into strips that stay under the texture once drawn at the screen scale', async () => {
    const clips = (await shoot({ width: 400, height: 20_000 }, undefined, 2)) as Array<{ y: number; height: number; scale: number }>
    expect(clips.map((clip) => clip.height)).toEqual([8192, 8192, 3616])
    expect(clips.every((clip) => clip.height * 2 <= 16_384 && clip.scale === 1)).toBe(true)
  })

  it('assumes a high screen scale, never a low one, when the page does not tell it', async () => {
    const { page, wc } = await makePage()
    wc.executeJavaScriptInIsolatedWorld.mockImplementation(async () => undefined)
    const clips: Array<{ height: number }> = []
    wc.debugger.sendCommand = async (method: string, params?: unknown) => {
      if (method === 'Page.captureScreenshot') clips.push((params as { clip: { height: number } }).clip)
      return method === 'Page.getLayoutMetrics' ? { cssContentSize: { width: 1280, height: 12_000 }, contentSize: { width: 1280, height: 12_000 } } : { data: Buffer.from('png').toString('base64') }
    }
    await page.capture(true).catch((error: unknown) => error)
    expect(clips.every((clip) => clip.height * 3 <= 16_384)).toBe(true)
    expect(clips.length).toBeGreaterThan(1)
  })

  it('cuts a page that is too wide', async () => {
    expect(await shoot({ width: 100_000, height: 10 })).toEqual([{ x: 0, y: 0, width: CAPTURE_MAX_WIDTH, height: 10, scale: 1 }])
  })
})

// A zoomed page (⌘+): it measures itself in CSS px, the protocol of the capture reads device independent px. Without the factor the picture is cut on the right and at the bottom.
describe('the full-page capture of a zoomed page', () => {
  const shoot = async (zoom: number, walked: unknown, css: { width: number; height: number }) => {
    const { page, wc } = await makePage()
    wc.zoom = zoom
    const sent: Array<{ method: string; params?: Record<string, unknown> }> = []
    // A Retina screen: the page says the screen scale times the zoom.
    wc.executeJavaScriptInIsolatedWorld.mockImplementation(isolated(async (_world: number, sources: Array<{ code: string }>) => (sources[0]!.code === 'window.devicePixelRatio' ? 2 * zoom : walked)))
    wc.debugger.sendCommand = async (method: string, params?: unknown) => {
      sent.push({ method, params: params as Record<string, unknown> })
      return method === 'Page.getLayoutMetrics' ? { cssContentSize: css, contentSize: css } : { data: Buffer.from('png').toString('base64') }
    }
    const cuts: number[] = []
    await page.capture(true, undefined, (max) => cuts.push(max)).catch((error: unknown) => error)
    return { sent, cuts, clips: sent.filter((c) => c.method === 'Page.captureScreenshot').map((c) => c.params!.clip as { y: number; width: number; height: number }) }
  }

  it('shoots the whole width and height of the page', async () => {
    const { clips } = await shoot(1.5, undefined, { width: 800, height: 3000 })
    expect(clips).toEqual([{ x: 0, y: 0, width: 1200, height: 4500, scale: 1 }])
  })

  it('cuts its strips for the screen scale, not for the screen scale times the zoom', async () => {
    const { clips } = await shoot(1.5, undefined, { width: 800, height: 8000 })
    expect(clips.map((clip) => clip.height)).toEqual([5000, 5000, 2000])
  })

  it('makes the window of the capture as large as the page needs, without narrowing it', async () => {
    const { sent } = await shoot(1.5, { width: 800, height: 4200, inner: true }, { width: 800, height: 4200 })
    expect(sent[0]!.method).toBe('Emulation.setDeviceMetricsOverride')
    expect(sent[0]!.params).toMatchObject({ width: 1200, height: 6300 })
  })

  it('never makes the window wider than the maximum, however wide the page says its block is', async () => {
    const { sent } = await shoot(2, { width: 1_000_000, height: 900, inner: true }, { width: 600, height: 900 })
    expect((sent[0]!.params as { width: number }).width).toBe(CAPTURE_MAX_WIDTH)
  })

  it('never makes the window taller than the maximum, and says the cut in page pixels', async () => {
    const { sent, clips, cuts } = await shoot(2, { width: 600, height: 190_000, inner: true }, { width: 600, height: 190_000 })
    expect((sent[0]!.params as { height: number }).height).toBeLessThanOrEqual(CAPTURE_MAX_HEIGHT)
    // 250 million device pixels at 2400 px wide, then back to the pixels of the page at 200 %.
    expect(clips.at(-1)!.y + clips.at(-1)!.height).toBe(50_000)
    expect(cuts).toEqual([25_000])
  })
})

describe('a page that was given the camera, the microphone or the screen', () => {
  it('says so until its next navigation, and not before it was given one', async () => {
    const { page, wc } = await makePage()
    expect(page.usesCapture()).toBe(false)
    page.noteCapture()
    expect(page.usesCapture()).toBe(true)
    // A route of the same document keeps the call going.
    wc.emit('did-navigate-in-page', {}, 'https://site.example/#room', true)
    expect(page.usesCapture()).toBe(true)
    wc.emit('did-navigate', {}, 'https://site.example/left')
    expect(page.usesCapture()).toBe(false)
  })
})

// A page that scrolls in a container of its own is as tall as the window for the document: the capture has to walk it and make the window as tall.
describe('the capture of a page that scrolls inside', () => {
  const shoot = async (walked: unknown, documentHeight = 800) => {
    const { page, wc } = await makePage()
    const sent: Array<{ method: string; params?: Record<string, unknown> }> = []
    let tall = 800
    wc.executeJavaScriptInIsolatedWorld.mockImplementation(isolated(async (_world: number, sources: Array<{ code: string }>) => (sources[0]!.code === 'window.devicePixelRatio' ? 1 : walked)))
    wc.debugger.sendCommand = async (method: string, params?: unknown) => {
      sent.push({ method, params: params as Record<string, unknown> })
      if (method === 'Emulation.setDeviceMetricsOverride') tall = (params as { height: number }).height
      if (method === 'Page.getLayoutMetrics') {
        const size = { width: 1280, height: Math.max(tall, documentHeight) }
        return { cssContentSize: size, contentSize: size }
      }
      return { data: Buffer.from('png').toString('base64') }
    }
    const cuts: number[] = []
    await page.capture(true, undefined, (max) => cuts.push(max))
    return { sent, cuts }
  }
  const clipOf = (sent: Array<{ method: string; params?: Record<string, unknown> }>) => sent.find((c) => c.method === 'Page.captureScreenshot')!.params!.clip

  it('makes the window as tall as the page the walk found, shoots it, and gives the window back', async () => {
    const { sent, cuts } = await shoot({ width: 1280, height: 4200.4, inner: true })
    expect(sent.map((c) => c.method)).toEqual(['Emulation.setDeviceMetricsOverride', 'Page.getLayoutMetrics', 'Page.captureScreenshot', 'Emulation.clearDeviceMetricsOverride'])
    expect(sent[0]!.params).toMatchObject({ width: 1280, height: 4201, mobile: false })
    expect(clipOf(sent)).toEqual({ x: 0, y: 0, width: 1280, height: 4201, scale: 1 })
    expect(cuts).toEqual([])
  })

  it('cuts at the maximum and says so, then still gives the window back', async () => {
    const { sent, cuts } = await shoot({ width: 1280, height: 190_000, inner: true })
    const clips = sent.filter((c) => c.method === 'Page.captureScreenshot').map((c) => c.params!.clip as { y: number; height: number })
    expect(clips.at(-1)!.y + clips.at(-1)!.height).toBe(CAPTURE_MAX_HEIGHT)
    // The window itself is never made taller than the maximum, whatever the walk found.
    expect((sent[0]!.params as { height: number }).height).toBeLessThanOrEqual(CAPTURE_MAX_HEIGHT)
    expect(cuts).toEqual([CAPTURE_MAX_HEIGHT])
    expect(sent.at(-1)!.method).toBe('Emulation.clearDeviceMetricsOverride')
  })

  it('does not touch the window for an ordinary page, whose document already says its height', async () => {
    const { sent } = await shoot({ width: 1280, height: 3000, inner: false }, 3000)
    expect(sent.map((c) => c.method)).toEqual(['Page.getLayoutMetrics', 'Page.captureScreenshot'])
  })

  it('gives the window back and lets the debugger go when the shot fails', async () => {
    const { page, wc } = await makePage()
    const sent: string[] = []
    wc.executeJavaScriptInIsolatedWorld.mockImplementation(isolated(async (_world: number, sources: Array<{ code: string }>) => (sources[0]!.code === 'window.devicePixelRatio' ? 1 : { width: 1280, height: 4200, inner: true })))
    wc.debugger.sendCommand = async (method: string) => {
      sent.push(method)
      if (method === 'Page.captureScreenshot') throw new Error('shot failed')
      return { cssContentSize: { width: 1280, height: 4200 }, contentSize: { width: 1280, height: 4200 } }
    }
    await expect(page.capture(true)).rejects.toThrow('shot failed')
    expect(sent).toContain('Emulation.clearDeviceMetricsOverride')
    expect(sent.at(-1)).toBe('Emulation.clearDeviceMetricsOverride')
    expect(wc.debugger.detaches).toBe(1)
  })

  it('shoots as before, without touching the window, when the walk of the page fails', async () => {
    const { sent } = await shoot('not a size', 3000)
    expect(sent.map((c) => c.method)).toEqual(['Page.getLayoutMetrics', 'Page.captureScreenshot'])
  })

  it('reads the answer of the walk field by field', () => {
    expect(readCaptureSize({ width: 10, height: 20 })).toEqual({ width: 10, height: 20, inner: false })
    expect(readCaptureSize({ width: 10, height: 20, inner: true })).toEqual({ width: 10, height: 20, inner: true })
    expect(readCaptureSize({ width: '10', height: 20 })).toBeNull()
    expect(readCaptureSize({ width: 10, height: Number.NaN })).toBeNull()
    expect(readCaptureSize(null)).toBeNull()
  })
})

describe('a page that was given a screen to share', () => {
  it('says so until its next navigation, counts as a page in a call, and tells the shell', async () => {
    const captureChanged = vi.fn()
    const { page, wc, events } = await makePage()
    Object.assign(events, { captureChanged })
    expect(page.sharesScreen()).toBe(false)
    page.noteCapture()
    expect(page.sharesScreen()).toBe(false)
    expect(captureChanged).toHaveBeenCalledTimes(1)
    page.noteScreenShare()
    expect(page.sharesScreen()).toBe(true)
    expect(page.usesCapture()).toBe(true)
    expect(captureChanged).toHaveBeenCalledTimes(2)
    wc.emit('did-navigate', {}, 'https://site.example/left')
    expect(page.sharesScreen()).toBe(false)
  })
})

// « Annuler » in the middle of a full-page capture: the window, the place of the reader and the debugger are given back.
describe('a cancelled full-page capture', () => {
  const run = async (at: string) => {
    const { page, wc } = await makePage()
    const abort = new AbortController()
    const scripts: string[] = []
    const sent: string[] = []
    let measured = 0
    wc.executeJavaScriptInIsolatedWorld.mockImplementation(
      isolated(async (_world: number, sources: Array<{ code: string }>) => {
        const code = sources[0]!.code
        scripts.push(code)
        if (code === 'window.devicePixelRatio') return 1
        if (code.includes('luciumCaptureStop = false')) {
          if (at === 'walk') abort.abort()
          return { width: 800, height: 3000, inner: true }
        }
        if (code.includes('walk.jump(0)')) return { window: 600, content: 3000, block: measured++ === 0 ? 600 : 3000 }
        return undefined
      })
    )
    let attached = false
    Object.assign(wc.debugger, { isAttached: () => attached, attach: () => (attached = true), detach: () => (attached = false) })
    wc.debugger.sendCommand = async (method: string) => {
      sent.push(method)
      if (method === at) abort.abort()
      return method === 'Page.getLayoutMetrics' ? { contentSize: { width: 800, height: 40_000 } } : { data: Buffer.from('png').toString('base64') }
    }
    const failed = await page.capture(true, undefined, undefined, { signal: abort.signal }).then(() => null, (error: unknown) => error)
    expect(abort.signal.aborted).toBe(true)
    expect(failed).toBe(abort.signal.reason)
    return { scripts, sent, attached }
  }

  it('during the walk: tells the page to stop, puts the block back and resizes nothing', async () => {
    const { scripts, sent, attached } = await run('walk')
    expect(scripts).toContain(STOP_CAPTURE_SCRIPT)
    expect(scripts.at(-1)).toBe(RELEASE_CAPTURE_SCRIPT)
    expect(sent).toEqual([])
    expect(attached).toBe(false)
  })

  it('while the window is resized: clears the override before the block is put back', async () => {
    const { scripts, sent, attached } = await run('Emulation.setDeviceMetricsOverride')
    expect(sent).toEqual(['Emulation.setDeviceMetricsOverride', 'Emulation.clearDeviceMetricsOverride'])
    expect(scripts.at(-1)).toBe(RELEASE_CAPTURE_SCRIPT)
    expect(attached).toBe(false)
  })

  it('between two strips: takes no further one and gives everything back', async () => {
    const { sent, attached } = await run('Page.captureScreenshot')
    expect(sent.filter((method) => method === 'Page.captureScreenshot')).toHaveLength(1)
    expect(sent.at(-1)).toBe('Emulation.clearDeviceMetricsOverride')
    expect(attached).toBe(false)
  })
})
