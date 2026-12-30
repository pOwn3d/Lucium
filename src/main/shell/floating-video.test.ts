// Lucium's floating video window (floating-video.ts) with windows, views and pages that are stand-ins: what floats it and what does not (a video
// in a frame of the page, none), where it opens, what its bar may drive and who may drive it, the tab's sound, and how it ends (« Revenir à
// l'onglet », the close button, ⌘W, a page that closes). Nothing here opens a window.

import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import { FLOATING_WATCH_MS, type FloatingVideoFacts } from '@shared/floating-video'
import type { FloatingStage } from '../engine/types'

vi.mock('electron', () => ({ ipcMain: { on: vi.fn() } }))

const { FloatingVideo, FLOATING_WINDOW_ID, PLACE_SAVE_MS } = await import('./floating-video')
const { setLockService } = await import('../lock-service')

let contentsIds = 500

class FakeContents extends EventEmitter {
  readonly id = ++contentsIds
  readonly mainFrame = { top: true }
  destroyed = false
  send = vi.fn()
  focus = vi.fn()
  isDestroyed(): boolean {
    return this.destroyed
  }
  close(): void {
    this.destroyed = true
  }
}

class FakeWindow extends EventEmitter {
  destroyed = false
  bounds: { x: number; y: number; width: number; height: number }
  contentView = { addChildView: vi.fn(), removeChildView: vi.fn() }
  setAspectRatio = vi.fn()
  setPosition = vi.fn((x: number, y: number) => {
    this.bounds = { ...this.bounds, x, y }
  })
  /** Electron tells the window's own listeners about a new size and a new place, as the user's drag does. */
  setBounds = vi.fn((bounds: { x: number; y: number; width: number; height: number }) => {
    this.bounds = bounds
    this.emit('resize')
    this.emit('move')
  })
  setAlwaysOnTop = vi.fn()
  setVisibleOnAllWorkspaces = vi.fn()
  showInactive = vi.fn()
  show = vi.fn()
  moveTop = vi.fn()
  restore = vi.fn()
  constructor(bounds: { x: number; y: number; width: number; height: number }) {
    super()
    this.bounds = bounds
  }
  isDestroyed(): boolean {
    return this.destroyed
  }
  isMinimized(): boolean {
    return false
  }
  getBounds() {
    return this.bounds
  }
  getContentBounds() {
    return { x: 0, y: 0, width: this.bounds.width, height: this.bounds.height }
  }
  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.emit('closed')
  }
}

const recorded = (over: Partial<FloatingVideoFacts> = {}): FloatingVideoFacts => ({ paused: false, ended: false, muted: false, volume: 1, rate: 1, currentTime: 10, duration: 600, live: false, behindLive: false, protected: false, width: 1280, height: 720, ...over })

function fakePage(options: { where?: 'page' | 'frame' | 'none'; stage?: FloatingStage; facts?: FloatingVideoFacts | null; lends?: boolean } = {}) {
  let ended: ((why: 'gone' | 'crashed' | 'navigated') => void) | null = null
  const loan = { place: vi.fn(), raise: vi.fn(), giveBack: vi.fn() }
  const page = {
    facts: options.facts === undefined ? recorded() : options.facts,
    findFloatingVideo: vi.fn(async () => options.where ?? 'page'),
    stageFloatingVideo: vi.fn(async (): Promise<FloatingStage> => options.stage ?? { staged: true, width: 1280, height: 720, live: false, protected: false }),
    unstageFloatingVideo: vi.fn(async () => undefined),
    floatingVideoFacts: vi.fn(async () => page.facts),
    floatingVideoCommand: vi.fn(async () => true),
    lendView: vi.fn((_windowId: string, onEnd: (why: 'gone' | 'crashed' | 'navigated') => void) => {
      if (options.lends === false) return null
      ended = onEnd
      return loan
    }),
    loan,
    /** The page closes, crashes or goes to another document while it is lent. */
    end: (why: 'gone' | 'crashed' | 'navigated') => ended?.(why)
  }
  return page
}

function fakeOwner(muted = false) {
  const owner = {
    muted,
    showTab: vi.fn(),
    broughtBack: vi.fn(),
    tabMuted: vi.fn(() => owner.muted),
    setTabMuted: vi.fn((_tabId: string, value: boolean) => {
      owner.muted = value
    }),
    floatingChanged: vi.fn(),
    siteOf: vi.fn(() => 'twitch.tv'),
    windowBounds: vi.fn(() => ({ x: 0, y: 0, width: 1400, height: 900 }))
  }
  return owner
}

function setup(place?: ConstructorParameters<typeof FloatingVideo>[0]['place'], platform: 'darwin' | 'win32' | 'linux' = 'darwin') {
  let listener: ((event: unknown, raw: unknown) => void) | null = null
  const ipc = {
    on: vi.fn((channel: string, handler: (event: unknown, raw: unknown) => void) => {
      if (channel === Channel.floatingVideoAction) listener = handler
    })
  }
  const windows = new Map<string, unknown>()
  const trusted = new Set<number>()
  const created: FakeWindow[] = []
  const bars: Array<{ webContents: FakeContents; setBounds: ReturnType<typeof vi.fn> }> = []
  const floating = new FloatingVideo({
    platform,
    windows: windows as never,
    trusted,
    ipc: ipc as never,
    createWindow: (bounds) => {
      const win = new FakeWindow(bounds)
      created.push(win)
      return win as never
    },
    createBar: () => {
      const bar = { webContents: new FakeContents(), setBounds: vi.fn() }
      bars.push(bar)
      return bar as never
    },
    workArea: () => ({ x: 0, y: 25, width: 1512, height: 920 }),
    ...(place ? { place } : {})
  })
  /** A message on the bar's channel, from `sender` (by default the bar of the window that floats), from its top frame unless said. */
  const send = (raw: unknown, sender: { id: number; mainFrame: object } = bars.at(-1)!.webContents, subframe = false) => {
    listener?.({ sender, senderFrame: subframe ? { top: false } : sender.mainFrame }, raw)
  }
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
  return { floating, windows, trusted, created, bars, send, flush }
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('floating a video', () => {
  it('lends the tab’s view to a window that opens at the bottom right, in the proportions of the video, above the others, without taking the focus', async () => {
    const { floating, windows, trusted, created, bars } = setup()
    const page = fakePage()
    const owner = fakeOwner()
    expect(await floating.float(owner, 'tab-1', page as never)).toEqual({ ok: true })
    const win = created[0]!
    expect(win.bounds).toEqual({ x: 1512 - 480 - 16, y: 25 + 920 - 270 - 16, width: 480, height: 270 })
    expect(windows.get(FLOATING_WINDOW_ID)).toBe(win)
    expect(page.lendView).toHaveBeenCalledWith(FLOATING_WINDOW_ID, expect.any(Function))
    expect(page.loan.place).toHaveBeenCalledWith({ x: 0, y: 0, width: 480, height: 270 })
    // The bar is a surface of ours, over the page, while the window exists.
    expect(win.contentView.addChildView).toHaveBeenCalledWith(bars[0])
    expect(trusted.has(bars[0]!.webContents.id)).toBe(true)
    expect(win.setAspectRatio).toHaveBeenCalledWith(1280 / 720)
    expect(win.setAlwaysOnTop).toHaveBeenCalledWith(true, 'floating')
    expect(win.setVisibleOnAllWorkspaces).toHaveBeenCalledWith(true, { skipTransformProcessType: true })
    expect(win.showInactive).toHaveBeenCalled()
    expect(owner.floatingChanged).toHaveBeenCalledWith('tab-1', true)
    expect(floating.floatingTab()).toBe('tab-1')
  })

  it('gives the keys to the bar when the window takes the focus, whatever part of it was clicked', async () => {
    const { floating, created, bars } = setup()
    await floating.float(fakeOwner(), 't', fakePage() as never)
    created[0]!.emit('focus')
    expect(bars[0]!.webContents.focus).toHaveBeenCalled()
  })

  it('answers `frame` for a video that is only in a frame of the page, and `no-video` for none: no window opens', async () => {
    const { floating, created } = setup()
    expect(await floating.float(fakeOwner(), 't', fakePage({ where: 'frame' }) as never)).toEqual({ ok: false, reason: 'frame' })
    expect(await floating.float(fakeOwner(), 't', fakePage({ where: 'none' }) as never)).toEqual({ ok: false, reason: 'no-video' })
    expect(await floating.float(fakeOwner(), 't', fakePage({ stage: { staged: false, reason: 'no-video' } }) as never)).toEqual({ ok: false, reason: 'no-video' })
    expect(created).toEqual([])
  })

  it('closes the window it opened when the page cannot be lent, and gives the page back as it was', async () => {
    const { floating, windows, created } = setup()
    const page = fakePage({ lends: false })
    expect(await floating.float(fakeOwner(), 't', page as never)).toMatchObject({ ok: false, reason: 'refused' })
    expect(created[0]!.destroyed).toBe(true)
    expect(windows.has(FLOATING_WINDOW_ID)).toBe(false)
    expect(page.unstageFloatingVideo).toHaveBeenCalled()
  })

  it('brings the window to the front when the tab floats already, and floats one video at a time', async () => {
    const { floating, created } = setup()
    const first = fakePage()
    const firstOwner = fakeOwner()
    await floating.float(firstOwner, 'a', first as never)
    expect(await floating.float(firstOwner, 'a', first as never)).toEqual({ ok: true })
    expect(created).toHaveLength(1)
    expect(created[0]!.moveTop).toHaveBeenCalled()
    // Another tab: the first video goes back to its tab without showing it.
    await floating.float(fakeOwner(), 'b', fakePage() as never)
    expect(first.loan.giveBack).toHaveBeenCalled()
    expect(created[0]!.destroyed).toBe(true)
    expect(firstOwner.showTab).not.toHaveBeenCalled()
    expect(floating.floatingTab()).toBe('b')
  })

  it('opens the next window where the last one was, at its size', async () => {
    const { floating, created, send } = setup()
    await floating.float(fakeOwner(), 'a', fakePage() as never)
    created[0]!.bounds = { x: 100, y: 200, width: 640, height: 360 }
    created[0]!.emit('move')
    send({ kind: 'close' })
    await floating.float(fakeOwner(), 'a', fakePage() as never)
    expect(created[1]!.bounds).toEqual({ x: 100, y: 200, width: 640, height: 360 })
  })
})

describe('the bar', () => {
  // The floating window ends when the lock drops its page; a bar that is still there must not drive a video behind the lock screen.
  it('is not listened to while the application is locked, and the log says so', async () => {
    const { floating, send, flush } = setup()
    const page = fakePage()
    await floating.float(fakeOwner(), 't', page as never)
    let locked = true
    setLockService({ isAppLocked: () => locked } as never)
    try {
      send({ kind: 'toggle' })
      await flush()
      expect(page.floatingVideoCommand).not.toHaveBeenCalled()
      expect(console.warn).toHaveBeenCalledWith(`[lock] ignored ${Channel.floatingVideoAction}: the application is locked`)
      locked = false
      send({ kind: 'toggle' })
      await flush()
      expect(page.floatingVideoCommand).toHaveBeenCalledWith({ kind: 'toggle' })
    } finally {
      setLockService(null)
    }
  })

  it('is listened to only from its own surface, through its top frame, and only for what it may ask', async () => {
    const { floating, send, flush } = setup()
    const page = fakePage()
    await floating.float(fakeOwner(), 't', page as never)
    send({ kind: 'toggle' }, { id: 99_999, mainFrame: {} })
    send({ kind: 'toggle' }, undefined, true)
    send({ kind: 'volume', value: 9 })
    await flush()
    expect(page.floatingVideoCommand).not.toHaveBeenCalled()
    send({ kind: 'toggle' })
    await flush()
    expect(page.floatingVideoCommand).toHaveBeenCalledWith({ kind: 'toggle' })
  })

  it('cuts the tab’s sound (the sidebar follows) and gives it back, with the video’s own when it was silent', async () => {
    const { floating, send, flush } = setup()
    const page = fakePage()
    const owner = fakeOwner()
    await floating.float(owner, 't', page as never)
    send({ kind: 'watch', on: true })
    await flush()
    send({ kind: 'mute' })
    await flush()
    expect(owner.setTabMuted).toHaveBeenLastCalledWith('t', true)
    expect(page.floatingVideoCommand).not.toHaveBeenCalled()
    page.facts = recorded({ muted: true })
    send({ kind: 'mute' })
    await flush()
    expect(owner.setTabMuted).toHaveBeenLastCalledWith('t', false)
    expect(page.floatingVideoCommand).toHaveBeenCalledWith({ kind: 'unmute' })
  })

  it('never moves a live stream or a protected video in time', async () => {
    const { floating, send, flush } = setup()
    const page = fakePage({ facts: recorded({ live: true, duration: null }) })
    await floating.float(fakeOwner(), 't', page as never)
    send({ kind: 'watch', on: true })
    await flush()
    send({ kind: 'seek', seconds: 10 })
    await flush()
    expect(page.floatingVideoCommand).not.toHaveBeenCalled()
    page.facts = recorded()
    send({ kind: 'watch', on: false })
    send({ kind: 'watch', on: true })
    await flush()
    send({ kind: 'seek', seconds: -10 })
    await flush()
    expect(page.floatingVideoCommand).toHaveBeenCalledWith({ kind: 'seek', seconds: -10 })
  })

  it('passes a click on the progress bar (seekTo) and a speed (rate) to the page, and refuses a value out of bounds or not finite', async () => {
    const { floating, send, flush } = setup()
    const page = fakePage()
    await floating.float(fakeOwner(), 't', page as never)
    send({ kind: 'watch', on: true })
    await flush()
    send({ kind: 'seekTo', fraction: 0.25 })
    await flush()
    expect(page.floatingVideoCommand).toHaveBeenLastCalledWith({ kind: 'seekTo', fraction: 0.25 })
    send({ kind: 'rate', value: 1.5 })
    await flush()
    expect(page.floatingVideoCommand).toHaveBeenLastCalledWith({ kind: 'rate', value: 1.5 })
    page.floatingVideoCommand.mockClear()
    for (const raw of [{ kind: 'seekTo', fraction: 1.5 }, { kind: 'seekTo', fraction: -0.1 }, { kind: 'seekTo', fraction: Number.NaN }, { kind: 'seekTo', fraction: Number.POSITIVE_INFINITY }, { kind: 'seekTo', fraction: '0.5' }, { kind: 'rate', value: 0.1 }, { kind: 'rate', value: 3 }, { kind: 'rate', value: Number.NaN }, { kind: 'rate', value: Number.POSITIVE_INFINITY }, { kind: 'rate', value: '1' }]) {
      send(raw)
      await flush()
    }
    expect(page.floatingVideoCommand).not.toHaveBeenCalled()
  })

  it('does not jump to a point (seekTo) of a live stream, but still changes its speed', async () => {
    const { floating, send, flush } = setup()
    const page = fakePage({ facts: recorded({ live: true, duration: null }) })
    await floating.float(fakeOwner(), 't', page as never)
    send({ kind: 'watch', on: true })
    await flush()
    send({ kind: 'seekTo', fraction: 0.5 })
    await flush()
    expect(page.floatingVideoCommand).not.toHaveBeenCalled()
    send({ kind: 'rate', value: 2 })
    await flush()
    expect(page.floatingVideoCommand).toHaveBeenCalledWith({ kind: 'rate', value: 2 })
  })

  it('is sent what it shows: the site, the pin, the tab’s sound and the video', async () => {
    const { floating, send, flush, bars } = setup()
    await floating.float(fakeOwner(true), 't', fakePage() as never)
    send({ kind: 'watch', on: true })
    await flush()
    expect(bars[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.floatingVideoState, { site: 'twitch.tv', pinned: true, fullscreen: false, tabMuted: true, facts: recorded() })
    send({ kind: 'pin' })
    expect(bars[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.floatingVideoState, expect.objectContaining({ pinned: false }))
  })

  // The bar mounts after the first snapshot: what was sent when its page finished loading found nobody listening. Its first message is
  // `watch` off (it is not on screen yet), sent once it has subscribed, and no pointer ever moves over an automatic picture left alone.
  it('sends its state to the bar as soon as it has subscribed, without any movement of the pointer', async () => {
    const { floating, send, flush, bars } = setup()
    const page = fakePage()
    await floating.float(fakeOwner(), 't', page as never)
    bars[0]!.webContents.emit('did-finish-load')
    await flush()
    bars[0]!.webContents.send.mockClear()
    send({ kind: 'watch', on: false })
    await flush()
    expect(bars[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.floatingVideoState, expect.objectContaining({ facts: recorded() }))
  })

  it('goes on reading a video it has not read yet although the bar is hidden, and stops once it has, or once the video no longer floats', async () => {
    vi.useFakeTimers()
    try {
      const { floating, send, bars } = setup()
      const page = fakePage({ facts: null })
      await floating.float(fakeOwner(), 't', page as never)
      bars[0]!.webContents.emit('did-finish-load')
      send({ kind: 'watch', on: false })
      await vi.advanceTimersByTimeAsync(FLOATING_WATCH_MS * 3)
      page.facts = recorded({ currentTime: 42 })
      await vi.advanceTimersByTimeAsync(FLOATING_WATCH_MS)
      expect(bars[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.floatingVideoState, expect.objectContaining({ facts: recorded({ currentTime: 42 }) }))
      page.floatingVideoFacts.mockClear()
      await vi.advanceTimersByTimeAsync(FLOATING_WATCH_MS * 3)
      expect(page.floatingVideoFacts).not.toHaveBeenCalled()

      const unread = fakePage({ facts: null })
      await floating.float(fakeOwner(), 'u', unread as never)
      bars[1]!.webContents.emit('did-finish-load')
      await vi.advanceTimersByTimeAsync(FLOATING_WATCH_MS)
      send({ kind: 'close' })
      unread.floatingVideoFacts.mockClear()
      await vi.advanceTimersByTimeAsync(FLOATING_WATCH_MS * 3)
      expect(unread.floatingVideoFacts).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps showing the video it read last when a reading comes back empty, and says nothing is found only before the first one', async () => {
    const { floating, send, flush, bars } = setup()
    const page = fakePage({ facts: null })
    await floating.float(fakeOwner(), 't', page as never)
    send({ kind: 'watch', on: true })
    await flush()
    // Nothing read yet: the bar searches (facts null).
    expect(bars[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.floatingVideoState, expect.objectContaining({ facts: null }))
    page.facts = recorded({ currentTime: 42 })
    send({ kind: 'watch', on: false })
    send({ kind: 'watch', on: true })
    await flush()
    expect(bars[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.floatingVideoState, expect.objectContaining({ facts: recorded({ currentTime: 42 }) }))
    // The player swaps its element, or the page is too busy to answer for a moment: the picture is still playing, so the bar keeps its controls.
    page.facts = null
    send({ kind: 'watch', on: false })
    send({ kind: 'watch', on: true })
    await flush()
    expect(bars[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.floatingVideoState, expect.objectContaining({ facts: recorded({ currentTime: 42 }) }))
  })

  it('fills the usable area of the screen on the bar’s asking and gives the window back as it was: its place, its size and its proportions', async () => {
    const { floating, created, bars, send, flush } = setup()
    await floating.float(fakeOwner(), 't', fakePage() as never)
    const win = created[0]!
    const before = { ...win.bounds }
    send({ kind: 'fullscreen', on: true })
    expect(win.bounds).toEqual({ x: 0, y: 25, width: 1512, height: 920 })
    // The proportions are let go of while it fills the screen (a locked ratio would shrink it), and the view and the bar follow it.
    expect(win.setAspectRatio).toHaveBeenLastCalledWith(0)
    expect(bars[0]!.setBounds).toHaveBeenLastCalledWith({ x: 0, y: 0, width: 1512, height: 920 })
    expect(bars[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.floatingVideoState, expect.objectContaining({ fullscreen: true }))
    send({ kind: 'fullscreen', on: false })
    expect(win.bounds).toEqual(before)
    expect(win.setAspectRatio).toHaveBeenLastCalledWith(1280 / 720)
    expect(bars[0]!.webContents.send).toHaveBeenLastCalledWith(Channel.floatingVideoState, expect.objectContaining({ fullscreen: false }))
    await flush()
  })

  it('does not remember the screen-sized window for the next one, does not move it, and asks nothing twice', async () => {
    const { floating, created, send } = setup()
    await floating.float(fakeOwner(), 'a', fakePage() as never)
    const win = created[0]!
    const before = { ...win.bounds }
    send({ kind: 'fullscreen', on: true })
    send({ kind: 'fullscreen', on: true })
    expect(win.setBounds).toHaveBeenCalledTimes(1)
    send({ kind: 'drag', phase: 'start', x: 500, y: 400 })
    send({ kind: 'drag', phase: 'move', x: 460, y: 430 })
    expect(win.setPosition).not.toHaveBeenCalled()
    send({ kind: 'close' })
    await floating.float(fakeOwner(), 'a', fakePage() as never)
    expect(created[1]!.bounds).toEqual(before)
  })

  it('keeps the window’s own proportions for after when the page puts a video of other proportions in while it fills the screen', async () => {
    const { floating, created, send, flush } = setup()
    const page = fakePage()
    await floating.float(fakeOwner(), 't', page as never)
    const win = created[0]!
    send({ kind: 'fullscreen', on: true })
    page.facts = recorded({ width: 1000, height: 1000 })
    send({ kind: 'watch', on: true })
    await flush()
    expect(win.setAspectRatio).toHaveBeenCalledTimes(2)
    send({ kind: 'fullscreen', on: false })
    expect(win.setAspectRatio).toHaveBeenLastCalledWith(1)
  })

  it('moves the window with the pointer while the video is held, from where the window was, and never reads or drives the video for it', async () => {
    const { floating, created, send, flush } = setup()
    const page = fakePage()
    await floating.float(fakeOwner(), 't', page as never)
    const win = created[0]!
    const { x, y } = win.bounds
    send({ kind: 'drag', phase: 'start', x: 500, y: 400 })
    send({ kind: 'drag', phase: 'move', x: 460, y: 430 })
    expect(win.setPosition).toHaveBeenLastCalledWith(x - 40, y + 30)
    send({ kind: 'drag', phase: 'move', x: 520, y: 380 })
    // Always from where the window was when the drag began, not from the last move: a lost message does not shift the window.
    expect(win.setPosition).toHaveBeenLastCalledWith(x + 20, y - 20)
    send({ kind: 'drag', phase: 'end', x: 520, y: 380 })
    send({ kind: 'drag', phase: 'move', x: 900, y: 900 })
    await flush()
    expect(win.setPosition).toHaveBeenCalledTimes(2)
    expect(page.floatingVideoCommand).not.toHaveBeenCalled()
    expect(page.floatingVideoFacts).not.toHaveBeenCalled()
  })

  it('moves nothing for a drag that did not begin, nor for one of another surface', async () => {
    const { floating, created, send } = setup()
    await floating.float(fakeOwner(), 't', fakePage() as never)
    send({ kind: 'drag', phase: 'move', x: 10, y: 10 })
    send({ kind: 'drag', phase: 'start', x: 1, y: 1 }, { id: 9999, mainFrame: {} })
    send({ kind: 'drag', phase: 'move', x: 50, y: 50 })
    expect(created[0]!.setPosition).not.toHaveBeenCalled()
  })

  it('reads the video only while it is on screen', async () => {
    vi.useFakeTimers()
    try {
      const { floating, send } = setup()
      const page = fakePage()
      await floating.float(fakeOwner(), 't', page as never)
      await vi.advanceTimersByTimeAsync(FLOATING_WATCH_MS * 10)
      expect(page.floatingVideoFacts).not.toHaveBeenCalled()
      send({ kind: 'watch', on: true })
      await vi.advanceTimersByTimeAsync(FLOATING_WATCH_MS * 4)
      expect(page.floatingVideoFacts).toHaveBeenCalledTimes(5)
      // Told twice that it is on screen, it reads it at the same pace: one reading at a time.
      send({ kind: 'watch', on: true })
      expect(vi.getTimerCount()).toBe(1)
      send({ kind: 'watch', on: false })
      await vi.advanceTimersByTimeAsync(FLOATING_WATCH_MS * 10)
      expect(page.floatingVideoFacts).toHaveBeenCalledTimes(5)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the end of a floating video', () => {
  it('« Revenir à l’onglet »: the page is given back, the view goes back to its tab, which is shown in its window brought to the front', async () => {
    const { floating, send, windows, trusted, created, bars } = setup()
    const page = fakePage()
    const owner = fakeOwner()
    await floating.float(owner, 't', page as never)
    send({ kind: 'back' })
    expect(page.unstageFloatingVideo).toHaveBeenCalled()
    expect(page.loan.giveBack).toHaveBeenCalled()
    expect(created[0]!.destroyed).toBe(true)
    expect(bars[0]!.webContents.destroyed).toBe(true)
    expect(windows.has(FLOATING_WINDOW_ID)).toBe(false)
    expect(trusted.has(bars[0]!.webContents.id)).toBe(false)
    expect(owner.floatingChanged).toHaveBeenLastCalledWith('t', false)
    expect(owner.showTab).toHaveBeenCalledWith('t', true)
    expect(page.floatingVideoCommand).not.toHaveBeenCalledWith({ kind: 'pause' })
    expect(floating.floatingTab()).toBeNull()
  })

  // The tab shown again asks whether the window the automatic picture opened was closed: it must know first that this one was brought back.
  it('« Revenir à l’onglet » says the video was brought back before its tab is shown; the close button and ⌘W do not', async () => {
    const { floating, send, bars } = setup()
    const owner = fakeOwner()
    await floating.float(owner, 't', fakePage() as never)
    send({ kind: 'back' })
    expect(owner.broughtBack).toHaveBeenCalledWith('t')
    expect(owner.broughtBack.mock.invocationCallOrder[0]!).toBeLessThan(owner.showTab.mock.invocationCallOrder[0]!)
    owner.broughtBack.mockClear()
    await floating.float(owner, 't', fakePage() as never)
    send({ kind: 'close' })
    await floating.float(owner, 't', fakePage() as never)
    bars[2]!.webContents.emit('before-input-event', { preventDefault: vi.fn() }, { type: 'keyDown', meta: true, key: 'w' })
    expect(owner.broughtBack).not.toHaveBeenCalled()
  })

  it('off macOS Ctrl+W closes the window, and the Windows key does not', async () => {
    const { floating, bars } = setup(undefined, 'win32')
    await floating.float(fakeOwner(), 't', fakePage() as never)
    const meta = vi.fn()
    bars[0]!.webContents.emit('before-input-event', { preventDefault: meta }, { type: 'keyDown', meta: true, key: 'w' })
    expect(meta).not.toHaveBeenCalled()
    const control = vi.fn()
    bars[0]!.webContents.emit('before-input-event', { preventDefault: control }, { type: 'keyDown', control: true, key: 'w' })
    expect(control).toHaveBeenCalled()
  })

  it('the close button and ⌘W: the video is paused and its tab shown, its window left where it is', async () => {
    const { floating, send, bars } = setup()
    const page = fakePage()
    const owner = fakeOwner()
    await floating.float(owner, 't', page as never)
    send({ kind: 'close' })
    expect(page.floatingVideoCommand).toHaveBeenCalledWith({ kind: 'pause' })
    expect(owner.showTab).toHaveBeenCalledWith('t', false)

    const again = fakePage()
    await floating.float(owner, 't', again as never)
    const preventDefault = vi.fn()
    bars[1]!.webContents.emit('before-input-event', { preventDefault }, { type: 'keyDown', meta: true, key: 'w' })
    expect(preventDefault).toHaveBeenCalled()
    expect(again.loan.giveBack).toHaveBeenCalled()
    // Another key with ⌘ is the application's.
    const third = fakePage()
    await floating.float(owner, 't', third as never)
    const other = vi.fn()
    bars[2]!.webContents.emit('before-input-event', { preventDefault: other }, { type: 'keyDown', meta: true, key: 't' })
    expect(other).not.toHaveBeenCalled()
    expect(floating.floatingTab()).toBe('t')
  })

  it('a page that closes, crashes or goes to another document ends it without showing anything', async () => {
    for (const why of ['gone', 'crashed', 'navigated'] as const) {
      const { floating, created } = setup()
      const page = fakePage()
      const owner = fakeOwner()
      await floating.float(owner, 't', page as never)
      page.end(why)
      expect(created[0]!.destroyed, why).toBe(true)
      expect(owner.floatingChanged, why).toHaveBeenLastCalledWith('t', false)
      expect(owner.showTab, why).not.toHaveBeenCalled()
      expect(floating.floatingTab(), why).toBeNull()
    }
  })

  it('the tab taken to another window: its video goes back to it first, without showing it', async () => {
    const { floating } = setup()
    const page = fakePage()
    const owner = fakeOwner()
    await floating.float(owner, 't', page as never)
    floating.release('other')
    expect(floating.floatingTab()).toBe('t')
    floating.release('t')
    expect(page.loan.giveBack).toHaveBeenCalled()
    expect(owner.showTab).not.toHaveBeenCalled()
  })

  it('ends once: the window closing as it ends does not end it again', async () => {
    const { floating, send } = setup()
    const page = fakePage()
    const owner = fakeOwner()
    await floating.float(owner, 't', page as never)
    send({ kind: 'back' })
    expect(owner.floatingChanged).toHaveBeenCalledTimes(2)
    expect(page.loan.giveBack).toHaveBeenCalledTimes(1)
  })
})

describe('the place of the window across restarts', () => {
  /** What the settings would hold: the last place written, and each write. */
  function kept() {
    let value: { x: number; y: number; width: number; height: number } | null = null
    const set = vi.fn((place: NonNullable<typeof value>) => {
      value = place
    })
    return { get: () => value, set }
  }
  afterEach(() => vi.useRealTimers())

  it('takes back the size and the place after a restart', async () => {
    vi.useFakeTimers()
    const place = kept()
    const first = setup(place)
    await first.floating.float(fakeOwner(), 't', fakePage() as never)
    first.created[0]!.setBounds({ x: 100, y: 80, width: 640, height: 360 })
    first.floating.release()
    const second = setup(place)
    await second.floating.float(fakeOwner(), 't', fakePage() as never)
    expect(second.created[0]!.bounds).toEqual({ x: 100, y: 80, width: 640, height: 360 })
  })

  it('writes once per gesture, when the window has stopped', async () => {
    vi.useFakeTimers()
    const place = kept()
    const { floating, created } = setup(place)
    await floating.float(fakeOwner(), 't', fakePage() as never)
    for (let x = 100; x <= 300; x += 10) {
      created[0]!.setBounds({ x, y: 80, width: 480, height: 270 })
      vi.advanceTimersByTime(PLACE_SAVE_MS - 1)
    }
    expect(place.set).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(place.set.mock.calls).toEqual([[{ x: 300, y: 80, width: 480, height: 270 }]])
    // The video ends with nothing left to write.
    floating.release()
    expect(place.set).toHaveBeenCalledTimes(1)
  })
})

describe('one floating window at a time', () => {
  it('sends the call mini window back before a video floats, not when there is nothing to float', async () => {
    for (const [where, times] of [['page', 1], ['none', 0]] as const) {
      const beforeFloat = vi.fn()
      const floating = new FloatingVideo({ windows: new Map(), trusted: new Set(), createWindow: () => new FakeWindow({ x: 0, y: 0, width: 480, height: 270 }) as never, createBar: () => ({ webContents: new FakeContents(), setBounds: vi.fn() }) as never, workArea: () => ({ x: 0, y: 0, width: 1440, height: 900 }), beforeFloat })
      const owner = { showTab: vi.fn(), broughtBack: vi.fn(), tabMuted: () => false, setTabMuted: vi.fn(), floatingChanged: vi.fn(), siteOf: () => 'x', windowBounds: () => null }
      await floating.float(owner, 'tab', fakePage({ where }) as never)
      expect(beforeFloat, where).toHaveBeenCalledTimes(times)
    }
  })
})
