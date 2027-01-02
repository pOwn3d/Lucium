// The browser window's side of a full screen in its own Space (browser-pages.ts): which report of a page the window of its own takes over, and
// that a page that does not answer is taken back from there, not by taking the browser window out of its own full screen.
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ screen: {}, shell: {}, app: { isPackaged: false, getPath: () => '/nowhere', getVersion: () => '0' } }))

const { BrowserPages } = await import('./browser-pages')
const pages = BrowserPages.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

function shell(over: { ownSpace?: boolean; shown?: boolean; held?: string | null; opens?: boolean } = {}) {
  const space = { tab: () => over.held ?? null, open: vi.fn(() => over.opens ?? true), release: vi.fn() }
  const self = {
    leader: { videoSpace: space, callWindow: null, floatingVideo: null },
    pages: new Map([['tab', { ownSpace: over.ownSpace ?? true, evaluate: () => Promise.reject(new Error('gone')) }]]),
    visible: new Set(over.shown === false ? [] : ['tab']),
    spaceOwner: () => ({}),
    layout: vi.fn(),
    publish: vi.fn(),
    win: { isDestroyed: () => false, isFullScreen: () => true, setFullScreen: vi.fn() }
  }
  return { self, space }
}

describe('a page that goes into full screen', () => {
  it('goes to its own window when it was made for it and is on show', () => {
    const { self, space } = shell()
    expect(pages['spaceFullscreen']!.call(self, 'tab', true)).toBe(true)
    expect(space.open).toHaveBeenCalledOnce()
    expect(self.layout).toHaveBeenCalledOnce()
  })

  it('is left to the browser window otherwise: nothing changes without the setting', () => {
    for (const over of [{ ownSpace: false }, { shown: false }, { opens: false }]) {
      const { self } = shell(over)
      expect(pages['spaceFullscreen']!.call(self, 'tab', true)).toBe(false)
      expect(self.layout).not.toHaveBeenCalled()
    }
  })

  it('gets its view back when it leaves, and only the page the window holds', () => {
    const held = shell({ held: 'tab' })
    expect(pages['spaceFullscreen']!.call(held.self, 'tab', false)).toBe(true)
    expect(held.space.release).toHaveBeenCalledWith('tab')
    const other = shell({ held: 'other' })
    expect(pages['spaceFullscreen']!.call(other.self, 'tab', false)).toBe(false)
    expect(other.space.release).not.toHaveBeenCalled()
  })

  it('that does not answer is taken back from its window, the browser window keeping its full screen', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { self, space } = shell({ held: 'tab' })
    await pages['leaveHtmlFullscreen']!.call(self, 'tab')
    expect(space.release).toHaveBeenCalledWith('tab')
    expect(self.win.setFullScreen).not.toHaveBeenCalled()
  })
})

describe('a private window', () => {
  const prepares = (isPrivate: boolean): unknown => {
    const self = { isPrivate: () => isPrivate, store: { get: () => ({ settings: { fullscreenOwnSpace: true } }) } }
    return pages['preparesOwnSpace']!.call(self)
  }

  it('never prepares its pages: they keep the usual full screen', () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')
    expect(prepares(false)).toBe(true)
    expect(prepares(true)).toBe(false)
  })
})

describe('a prepared page that stays in the browser window', () => {
  function windowWith(full: boolean, ownSpace = true) {
    const win = { full, asked: [] as boolean[], isFullScreen: () => win.full, isDestroyed: () => false, once: () => {}, on: () => {}, setFullScreen: (on: boolean) => ((win.full = on), win.asked.push(on)) }
    const self = { win, pages: new Map([['tab', { ownSpace }]]), followedFullscreen: false }
    return { self, follow: (tab: string | null) => pages['followOwnSpacePage']!.call(self, tab) }
  }

  it('takes the window full screen with it, and gives it back', () => {
    const { self, follow } = windowWith(false)
    follow('tab')
    follow(null)
    expect(self.win.asked).toEqual([true, false])
  })

  it('leaves alone a window that was full screen already, and a page not prepared', () => {
    const already = windowWith(true)
    already.follow('tab')
    already.follow(null)
    expect(already.self.win.asked).toEqual([])
    const plain = windowWith(false, false)
    plain.follow('tab')
    plain.follow(null)
    expect(plain.self.win.asked).toEqual([])
  })

  it('is followed at each report of a page, and when the page is destroyed', async () => {
    const source = (await import('node:fs')).readFileSync((await import('node:path')).join(__dirname, 'browser-pages.ts'), 'utf8')
    expect(source).toContain('this.followOwnSpacePage(step.tab)')
    expect(source).toContain('this.followOwnSpacePage(null)')
    expect(source).toContain('...(this.preparesOwnSpace() ? { ownSpace: true } : {})')
  })
})

describe('the other parts of the browser window and a page in its own Space', () => {
  // These lines run inside the layout and the wiring of the windows, which need a whole shell: they are read from the source.
  const read = async (file: string): Promise<string> => (await import('node:fs')).readFileSync((await import('node:path')).join(__dirname, file), 'utf8')

  it('ask the page out when its tab leaves the screen, and neither float it, move it nor let it sleep', async () => {
    const layout = await read('browser-layout.ts')
    expect(layout).toContain('this.leader.videoSpace?.sync(this.spaceOwner(), nextVisible)')
    expect(layout).toContain('this.leader.videoSpace?.tab() !== previous')
    expect(await read('browser-pages.ts')).toContain('this.leader.videoSpace?.tab() === id) return false')
    expect(await read('browser-sleep.ts')).toContain('this.leader.videoSpace?.tab() === id')
  })

  it('give the page back before the floating video or the mini window of a call takes it', async () => {
    expect((await read('own-windows-wiring.ts')).match(/videoSpace\.dismiss\(\)/g)).toHaveLength(2)
  })
})
