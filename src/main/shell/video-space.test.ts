// The window of a full screen in its own Space (video-space.ts), with a fake window and a fake page: what opens it, and every way the page
// comes back to its tab. No Electron, no real window.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrowserWindow } from 'electron'
import { NOTICE_POINTER_MS, ownSpaceWanted, pointerAtTop, takesSpace } from '@shared/video-space'
import type { Page } from '../engine/types'
import { VIDEO_SPACE_WINDOW_ID, VideoSpace, type SpaceOwner } from './video-space'

class FakeWindow {
  listeners = new Map<string, Array<() => void>>()
  destroyed = false
  full = false
  asked: boolean[] = []
  children: unknown[] = []
  contentView = { addChildView: (view: unknown) => void this.children.push(view) }
  on(event: string, listener: () => void): void {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener])
  }
  once(event: string, listener: () => void): void {
    this.on(event, listener)
  }
  emit(event: string): void {
    for (const listener of this.listeners.get(event) ?? []) listener()
  }
  removeListener(event: string, listener: () => void): void {
    this.listeners.set(event, (this.listeners.get(event) ?? []).filter((each) => each !== listener))
  }
  show(): void {}
  getContentBounds = () => ({ x: 0, y: 0, width: 1600, height: 1000 })
  isDestroyed = () => this.destroyed
  isFullScreen = () => this.full
  setFullScreen(on: boolean): void {
    this.asked.push(on)
    this.full = on
  }
  destroy(): void {
    this.destroyed = true
  }
}

function rig() {
  const win = new FakeWindow()
  const main = new FakeWindow()
  const windows = new Map<string, BrowserWindow>()
  const giveBack = vi.fn()
  let lost: (why: 'gone' | 'crashed' | 'navigated') => void = () => undefined
  const page = { lendView: vi.fn((_id: string, ended: typeof lost) => ((lost = ended), { place: vi.fn(), focus: vi.fn(), giveBack })) }
  const follow = vi.fn((_tab: string | null) => null)
  const close = vi.fn()
  const pointer = { x: 500, y: 500 }
  const space = new VideoSpace({
    createWindow: () => win as unknown as BrowserWindow,
    windows,
    createNotice: () => ({ follow, close }),
    pointer: () => ({ at: pointer, display: { x: 0, y: 0, width: 1600 } })
  })
  const askOut = vi.fn(() => Promise.resolve())
  const owner: SpaceOwner = { win: main as unknown as BrowserWindow, urlOf: () => 'https://example.org/', askOut }
  const open = (tab = 'tab') => space.open(owner, tab, page as unknown as Page)
  return { space, win, main, windows, page, giveBack, follow, close, pointer, askOut, owner, open, lose: (why: 'gone' | 'crashed' | 'navigated') => lost(why) }
}

/** The view is back and the window is gone, out of full screen first. */
function expectGivenBack(r: ReturnType<typeof rig>): void {
  expect(r.giveBack).toHaveBeenCalledOnce()
  expect(r.close).toHaveBeenCalled()
  expect(r.space.tab()).toBeNull()
  r.win.emit('leave-full-screen')
  expect(r.win.destroyed).toBe(true)
  expect(r.windows.has(VIDEO_SPACE_WINDOW_ID)).toBe(false)
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('when a page takes a Space of its own', () => {
  it('is prepared only on macOS with the setting on; an old state without it is off', () => {
    expect(ownSpaceWanted(true, 'darwin')).toBe(true)
    expect(ownSpaceWanted(false, 'darwin')).toBe(false)
    expect(ownSpaceWanted(undefined, 'darwin')).toBe(false)
    expect(ownSpaceWanted(true, 'win32')).toBe(false)
  })

  it('is taken over only for a prepared page on show that is nowhere else', () => {
    const facts = { ownSpace: true, shown: true, inCallWindow: false, floating: false }
    expect(takesSpace(facts)).toBe(true)
    for (const change of [{ ownSpace: false }, { shown: false }, { inCallWindow: true }, { floating: true }]) expect(takesSpace({ ...facts, ...change })).toBe(false)
  })

  it('lends the view to a window that goes full screen', () => {
    const r = rig()
    expect(r.open()).toBe(true)
    expect(r.page.lendView).toHaveBeenCalledWith(VIDEO_SPACE_WINDOW_ID, expect.any(Function))
    expect(r.windows.get(VIDEO_SPACE_WINDOW_ID)).toBe(r.win)
    expect(r.win.asked).toEqual([true])
    expect(r.space.tab()).toBe('tab')
  })

  it('leaves no listener on the browser window, however many times', () => {
    const r = rig()
    for (let i = 0; i < 12; i++) {
      r.open()
      r.space.release('tab')
    }
    expect(r.main.listeners.get('closed') ?? []).toHaveLength(0)
  })

  it('watches the pointer only while a page is in the window', () => {
    const r = rig()
    expect(vi.getTimerCount()).toBe(0)
    r.open()
    expect(vi.getTimerCount()).toBe(1)
    r.space.release('tab')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('holds one page at a time, and leaves nothing behind when the view cannot be lent', () => {
    const r = rig()
    r.open()
    expect(r.open('other')).toBe(false)
    expect(r.page.lendView).toHaveBeenCalledOnce()
    const refused = rig()
    refused.page.lendView.mockReturnValueOnce(null as never)
    expect(refused.open()).toBe(false)
    expect(refused.win.destroyed).toBe(true)
    expect(refused.windows.size).toBe(0)
  })
})

describe('every way the page comes back to its tab', () => {
  it('the page left full screen (Escape, its own button)', () => {
    const r = rig()
    r.open()
    r.win.emit('enter-full-screen')
    r.space.release('other')
    expect(r.giveBack).not.toHaveBeenCalled()
    r.space.release('tab')
    expect(r.win.destroyed).toBe(false)
    expectGivenBack(r)
  })

  it('left before macOS finished the way in: the window leaves full screen once it got there', () => {
    const r = rig()
    r.open()
    r.space.release('tab')
    expect(r.win.asked).toEqual([true])
    r.win.emit('enter-full-screen')
    expect(r.win.asked).toEqual([true, false])
    r.win.emit('leave-full-screen')
    expect(r.win.destroyed).toBe(true)
  })

  it('the system took the window out of full screen: the page is asked out, and taken back even if it does not answer', async () => {
    const r = rig()
    r.open()
    r.win.emit('enter-full-screen')
    r.win.full = false
    r.win.emit('leave-full-screen')
    expect(r.askOut).toHaveBeenCalledWith('tab')
    await vi.advanceTimersByTimeAsync(0)
    expect(r.giveBack).toHaveBeenCalledOnce()
    expect(r.win.destroyed).toBe(true)
  })

  it('the window is closed (⌘Q too): the page is asked out and given back', () => {
    const r = rig()
    r.open()
    r.win.emit('close')
    expect(r.askOut).toHaveBeenCalledWith('tab')
    expect(r.giveBack).toHaveBeenCalledOnce()
  })

  it('something else takes the page or the screen', () => {
    const r = rig()
    r.open()
    r.win.emit('enter-full-screen')
    r.space.dismiss()
    expect(r.askOut).toHaveBeenCalledWith('tab')
    expectGivenBack(r)
  })

  it('the browser window of the tab is closed', () => {
    const r = rig()
    r.open()
    r.win.emit('enter-full-screen')
    r.main.emit('closed')
    expectGivenBack(r)
  })

  it('the page is gone, crashed or went to another document', () => {
    for (const why of ['gone', 'crashed', 'navigated'] as const) {
      const r = rig()
      r.open()
      r.win.emit('enter-full-screen')
      r.lose(why)
      expectGivenBack(r)
    }
  })

  it('the tab is no longer on show in its window', async () => {
    const r = rig()
    r.open()
    r.space.sync(r.owner, new Set(['tab']))
    r.space.sync({ ...r.owner, win: new FakeWindow() as unknown as BrowserWindow }, new Set())
    expect(r.askOut).not.toHaveBeenCalled()
    r.space.sync(r.owner, new Set(['other']))
    await vi.advanceTimersByTimeAsync(0)
    expect(r.askOut).toHaveBeenCalledWith('tab')
    expect(r.giveBack).toHaveBeenCalledOnce()
  })
})

describe('the notice', () => {
  it('comes back once each time the pointer reaches the top of the screen', () => {
    expect(pointerAtTop({ x: 10, y: 1 }, { x: 0, y: 0, width: 100 })).toBe(true)
    expect(pointerAtTop({ x: 10, y: 3 }, { x: 0, y: 0, width: 100 })).toBe(false)
    expect(pointerAtTop({ x: 200, y: 0 }, { x: 0, y: 0, width: 100 })).toBe(false)
    const r = rig()
    r.open()
    const restarts = () => r.follow.mock.calls.filter(([tab]) => tab === null).length
    vi.advanceTimersByTime(NOTICE_POINTER_MS * 2)
    expect(restarts()).toBe(0)
    r.pointer.y = 0
    vi.advanceTimersByTime(NOTICE_POINTER_MS * 4)
    expect(restarts()).toBe(1)
    r.pointer.y = 400
    vi.advanceTimersByTime(NOTICE_POINTER_MS)
    r.pointer.y = 0
    vi.advanceTimersByTime(NOTICE_POINTER_MS)
    expect(restarts()).toBe(2)
    r.space.release('tab')
    r.pointer.y = 400
    vi.advanceTimersByTime(NOTICE_POINTER_MS * 2)
    expect(restarts()).toBe(2)
  })
})
