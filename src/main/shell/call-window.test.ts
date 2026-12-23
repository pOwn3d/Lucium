// The call mini window (call-window.ts) with a window and a page that are stand-ins: what it borrows and where it puts it, who may drive its band,
// the keys it keeps, the warning of a screen share, and every way it ends. Closing never touches the call. Nothing here opens a window.

import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'

vi.mock('electron', () => ({ ipcMain: { on: vi.fn() } }))

const { CallWindow, CALL_WINDOW_ID } = await import('./call-window')
const { setLockService } = await import('../lock-service')

let ids = 900

class FakeContents extends EventEmitter {
  readonly id = ++ids
  readonly mainFrame = { top: true }
  send = vi.fn()
  focus = vi.fn()
  isDestroyed = (): boolean => false
}

class FakeWindow extends EventEmitter {
  destroyed = false
  readonly webContents = new FakeContents()
  setAlwaysOnTop = vi.fn()
  setMinimumSize = vi.fn()
  setMaximumSize = vi.fn()
  setVisibleOnAllWorkspaces = vi.fn()
  showInactive = vi.fn()
  show = vi.fn()
  focus = vi.fn()
  moveTop = vi.fn()
  restore = vi.fn()
  isMinimized = (): boolean => false
  constructor(public bounds: { x: number; y: number; width: number; height: number }) {
    super()
  }
  isDestroyed = (): boolean => this.destroyed
  getBounds = () => this.bounds
  setBounds(bounds: { x: number; y: number; width: number; height: number }): void {
    this.bounds = bounds
  }
  getContentBounds = () => ({ x: 0, y: 0, width: this.bounds.width, height: this.bounds.height })
  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.emit('closed')
  }
}

type Why = 'gone' | 'crashed' | 'navigated'

function fakePage(lends = true) {
  let ended: ((why: Why) => void) | null = null
  let keys: ((input: unknown) => boolean) | null = null
  const loan = { place: vi.fn(), raise: vi.fn(), giveBack: vi.fn(), focus: vi.fn(), watchKeys: vi.fn((handler: (input: unknown) => boolean) => void (keys = handler)) }
  const page = {
    lendView: vi.fn((_id: string, onEnd: (why: Why) => void) => {
      if (!lends) return null
      ended = onEnd
      return loan
    }),
    // What would stop the call: the window must call none of it.
    destroy: vi.fn(),
    controlMedia: vi.fn(),
    floatingVideoCommand: vi.fn(),
    setMuted: vi.fn()
  }
  return { page, loan, end: (why: Why) => ended?.(why), press: (input: object) => keys!(input) }
}

const meta = { type: 'keyDown', key: 'w', meta: true, control: false, shift: false, alt: false }
const f6 = { ...meta, key: 'F6', meta: false }

function world(options: { sharing?: boolean; space?: string; scheme?: () => 'light' | 'dark' | undefined; bindings?: Record<string, string>; layout?: (code: string) => string | undefined } = {}) {
  const made: FakeWindow[] = []
  const windows = new Map<string, unknown>()
  const trusted = new Set<number>()
  let sharing = options.sharing === true
  let listener: (event: unknown, raw: unknown) => void = () => undefined
  const beforeOpen = vi.fn()
  const call = new CallWindow({
    windows: windows as never,
    trusted,
    platform: 'darwin',
    bindings: () => options.bindings,
    layout: () => options.layout,
    beforeOpen,
    createWindow: (bounds) => {
      const win = new FakeWindow(bounds)
      made.push(win)
      return win as never
    },
    workArea: () => ({ x: 0, y: 0, width: 1440, height: 900 }),
    ipc: { on: (channel, handler) => void (channel === Channel.callWindowAction && (listener = handler as never)) }
  })
  let session: { since: number; commands: { kind: 'mic' | 'camera' | 'hangup' }[] } | undefined
  const owner = {
    sessionOf: () => session,
    control: vi.fn(),
    showTab: vi.fn(),
    callChanged: vi.fn(),
    siteOf: () => 'zoom.us',
    spaceOf: () => options.space ?? 'work',
    schemeOf: () => options.scheme?.(),
    screenShared: () => sharing,
    windowBounds: () => null as { x: number; y: number; width: number; height: number } | null,
    sidebarRight: () => false,
    pageOf: () => ({ title: 'Team meeting', audible: true, muted: false }),
    toggleMute: vi.fn(),
    offerSite: vi.fn((): string | null => 'visio.example'),
    alwaysFloat: vi.fn()
  }
  const send = (raw: unknown, win = made.at(-1)!, frame?: unknown) => listener({ sender: { id: win.webContents.id, mainFrame: win.webContents.mainFrame }, senderFrame: frame ?? win.webContents.mainFrame }, raw)
  return { call, owner, made, windows, trusted, send, beforeOpen, share: () => void (sharing = true), inCall: (next: typeof session) => void (session = next), win: () => made.at(-1)! }
}

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  setLockService(null as never)
  vi.restoreAllMocks()
})

describe('opening the call mini window', () => {
  it('lends the whole page under the band, above the other windows, without taking the focus', () => {
    const w = world()
    const { page, loan } = fakePage()
    expect(w.call.open(w.owner, 'tab', page as never)).toBe(true)
    expect(w.beforeOpen).toHaveBeenCalled()
    expect(page.lendView).toHaveBeenCalledWith(CALL_WINDOW_ID, expect.any(Function))
    expect(loan.place).toHaveBeenCalledWith({ x: 0, y: 36, width: 480, height: 324 })
    expect(w.win().setAlwaysOnTop).toHaveBeenCalledWith(true, 'floating')
    expect(w.win().showInactive).toHaveBeenCalled()
    expect(w.win().focus).not.toHaveBeenCalled()
    expect(w.trusted.has(w.win().webContents.id)).toBe(true)
    expect(w.owner.callChanged).toHaveBeenCalledWith('tab', true)
    expect(w.call.tab()).toBe('tab')
  })

  it('says no, and leaves no window, when the page cannot be lent', () => {
    const w = world()
    expect(w.call.open(w.owner, 'tab', fakePage(false).page as never)).toBe(false)
    expect(w.win().destroyed).toBe(true)
    expect(w.windows.size).toBe(0)
    expect(w.owner.callChanged).not.toHaveBeenCalled()
    expect(w.call.tab()).toBeNull()
  })

  it('keeps one window: another call sends the first back to its tab, without showing it; the same call shows its window', () => {
    const w = world()
    const first = fakePage()
    w.call.open(w.owner, 'one', first.page as never)
    w.call.open(w.owner, 'one', first.page as never)
    expect(w.made).toHaveLength(1)
    expect(w.win().focus).toHaveBeenCalled()
    w.call.open(w.owner, 'two', fakePage().page as never)
    expect(first.loan.giveBack).toHaveBeenCalled()
    expect(w.owner.showTab).not.toHaveBeenCalled()
    expect(w.call.tab()).toBe('two')
  })

  it('opens again where the window was moved and resized', () => {
    const w = world()
    w.call.open(w.owner, 'tab', fakePage().page as never)
    w.win().bounds = { x: 10, y: 20, width: 700, height: 500 }
    w.win().emit('resize')
    w.call.release()
    w.call.open(w.owner, 'tab', fakePage().page as never)
    expect(w.win().bounds).toEqual({ x: 10, y: 20, width: 700, height: 500 })
  })
})

describe('ending the call mini window', () => {
  function opened(options: Parameters<typeof world>[0] = {}) {
    const w = world(options)
    const p = fakePage()
    w.call.open(w.owner, 'tab', p.page as never)
    return { ...w, ...p }
  }
  const nothingStopped = (o: ReturnType<typeof opened>) => {
    expect(o.loan.giveBack).toHaveBeenCalledTimes(1)
    expect(o.win().destroyed).toBe(true)
    expect(o.windows.size).toBe(0)
    expect(o.trusted.size).toBe(0)
    expect(o.owner.callChanged).toHaveBeenLastCalledWith('tab', false)
    for (const stop of [o.page.destroy, o.page.controlMedia, o.page.floatingVideoCommand, o.page.setMuted]) expect(stop).not.toHaveBeenCalled()
  }

  it('closes without switching tabs and without touching the call', () => {
    const o = opened()
    o.send({ kind: 'close' })
    nothingStopped(o)
    expect(o.owner.showTab).not.toHaveBeenCalled()
  })

  it('goes back to the tab and raises its window on « Revenir à l’onglet »', () => {
    const o = opened()
    o.send({ kind: 'back' })
    nothingStopped(o)
    expect(o.owner.showTab).toHaveBeenCalledWith('tab', true)
  })

  it('ends when the page closes, crashes or goes elsewhere, and when the system closes the window', () => {
    for (const end of [(o: ReturnType<typeof opened>) => o.end('gone'), (o: ReturnType<typeof opened>) => o.end('crashed'), (o: ReturnType<typeof opened>) => o.end('navigated'), (o: ReturnType<typeof opened>) => void o.win().emit('close')]) {
      const o = opened()
      end(o)
      nothingStopped(o)
    }
  })

  it('goes back behind a lock that hides its space, and stays for another one', () => {
    const o = opened({ space: 'work' })
    o.call.releaseLocked((space) => space === 'home')
    expect(o.call.tab()).toBe('tab')
    o.call.releaseLocked((space) => space === 'work')
    nothingStopped(o)
  })

  it('keeps ⌘W for itself on the band and on the page, so that it never reaches the tab behind', () => {
    const onPage = opened()
    expect(onPage.press(meta)).toBe(true)
    nothingStopped(onPage)
    const onBand = opened()
    const event = { preventDefault: vi.fn() }
    onBand.win().webContents.emit('before-input-event', event, meta)
    expect(event.preventDefault).toHaveBeenCalled()
    nothingStopped(onBand)
  })

  it('goes from the band to the page and back with F6, and leaves the other keys alone', () => {
    const o = opened()
    o.win().webContents.emit('before-input-event', { preventDefault: vi.fn() }, f6)
    expect(o.loan.focus).toHaveBeenCalled()
    expect(o.press(f6)).toBe(true)
    expect(o.win().webContents.focus).toHaveBeenCalled()
    expect(o.press({ ...meta, key: 'Escape', meta: false })).toBe(false)
    expect(o.call.tab()).toBe('tab')
  })
})

describe('the band of the call mini window', () => {
  function opened(options: Parameters<typeof world>[0] = {}) {
    const w = world(options)
    const p = fakePage()
    w.call.open(w.owner, 'tab', p.page as never)
    return { ...w, ...p }
  }

  it('is the only one listened to, through its top frame, while Lucium is not locked', () => {
    const o = opened()
    o.send({ kind: 'close' }, new FakeWindow({ x: 0, y: 0, width: 1, height: 1 }))
    o.send({ kind: 'close' }, o.win(), { top: false })
    setLockService({ isAppLocked: () => true } as never)
    o.send({ kind: 'close' })
    expect(o.call.tab()).toBe('tab')
    setLockService(null as never)
    o.send({ kind: 'hang-up' })
    expect(o.call.tab()).toBe('tab')
    o.send({ kind: 'close' })
    expect(o.call.tab()).toBeNull()
  })

  it('warns once a screen is shared, moving the page down, until « Compris »', () => {
    const o = opened()
    o.send({ kind: 'ready' })
    expect(o.win().webContents.send).toHaveBeenLastCalledWith(Channel.callWindowState, { site: 'zoom.us', warning: false })
    o.share()
    o.call.shareChanged()
    expect(o.win().webContents.send).toHaveBeenLastCalledWith(Channel.callWindowState, { site: 'zoom.us', warning: true })
    expect(o.loan.place).toHaveBeenLastCalledWith({ x: 0, y: 80, width: 480, height: 280 })
    o.send({ kind: 'dismiss-warning' })
    expect(o.win().webContents.send).toHaveBeenLastCalledWith(Channel.callWindowState, { site: 'zoom.us', warning: false })
    expect(o.loan.place).toHaveBeenLastCalledWith({ x: 0, y: 36, width: 480, height: 324 })
  })
})

describe('the shortcuts of the menus pressed in the mini window', () => {
  it('keeps ⌘R from the menus without ending the window, and closes on the shortcut given to « Archiver l’onglet »', () => {
    const w = world({ bindings: { closeTab: 'CmdOrCtrl+E' } })
    const { page, press } = fakePage()
    w.call.open(w.owner, 'tab', page as never)
    expect(press({ ...meta, key: 'r' })).toBe(true)
    expect(w.call.tab()).toBe('tab')
    // Kept, and nothing else: the keyboard stays where it was.
    expect(w.win().webContents.focus).not.toHaveBeenCalled()
    expect(press({ ...meta, key: 'e' })).toBe(true)
    expect(w.call.tab()).toBeNull()
  })
})

describe('the layout of the keyboard', () => {
  it('is what the keys pressed in the mini window are read with', () => {
    // A French keyboard: the key of a US « = » gives « - ». Read by its place, ⌘E+this key would be another shortcut.
    const w = world({ bindings: { closeTab: 'CmdOrCtrl+-' }, layout: (code) => (code === 'Equal' ? '-' : undefined) })
    const { page, press } = fakePage()
    w.call.open(w.owner, 'tab', page as never)
    expect(press({ ...meta, key: 'Dead', code: 'Equal' })).toBe(true)
    expect(w.call.tab()).toBeNull()
  })
})

describe('the commands of a call under the page (planche A03)', () => {
  it('keeps their room only for a call with gestures, and passes only those the site offers', () => {
    const w = world()
    const { page, loan } = fakePage()
    w.call.open(w.owner, 'tab', page as never)
    w.inCall({ since: 1, commands: [{ kind: 'mic' }] })
    w.call.sessionChanged('another')
    expect(loan.place).toHaveBeenLastCalledWith({ x: 0, y: 36, width: 480, height: 324 })
    w.call.sessionChanged('tab')
    expect(loan.place).toHaveBeenLastCalledWith({ x: 0, y: 36, width: 480, height: 264 })
    w.send({ kind: 'control', control: 'hangup' })
    expect(w.owner.control).not.toHaveBeenCalled()
    w.send({ kind: 'control', control: 'mic' })
    expect(w.owner.control).toHaveBeenCalledWith('tab', 'mic')
  })
})

describe('a page that is in no call (board L04)', () => {
  const state = (w: ReturnType<typeof world>) => w.win().webContents.send.mock.calls.at(-1)![1] as { page?: boolean; title?: string; ask?: string }
  function floated(byHand = true, asked: string | null = 'visio.example') {
    const w = world()
    w.owner.offerSite.mockReturnValue(asked)
    const made = fakePage()
    Object.assign(made.page, { usesCapture: () => false })
    w.call.open(w.owner as never, 'tab', made.page as never, byHand)
    w.send({ kind: 'ready' })
    return { ...w, ...made }
  }

  it('has its own sizes: 420 wide, from 320 to 640', () => {
    const o = floated()
    expect(o.win().bounds).toMatchObject({ width: 420, height: 276 })
    expect(o.win().setMinimumSize).toHaveBeenCalledWith(320, 220)
    expect(o.win().setMaximumSize).toHaveBeenCalledWith(640, 900)
  })

  it('opens in a bottom corner of the window of its tab, away from the sidebar', () => {
    for (const [sidebarRight, x] of [[false, 100 + 1000 - 420 - 16], [true, 100 + 16]] as const) {
      const w = world()
      w.owner.windowBounds = () => ({ x: 100, y: 50, width: 1000, height: 700 })
      w.owner.sidebarRight = () => sidebarRight
      const { page } = fakePage()
      Object.assign(page, { usesCapture: () => false })
      w.call.open(w.owner as never, 'tab', page as never)
      expect(w.win().bounds, String(sidebarRight)).toMatchObject({ x, y: 50 + 700 - 276 - 16 })
    }
  })

  it('names the page, asks « Toujours pour ce site ? » under it, and lays nothing over the page', () => {
    const o = floated()
    expect(state(o)).toMatchObject({ page: true, title: 'Team meeting', ask: 'visio.example' })
    expect(o.loan.place).toHaveBeenLastCalledWith({ x: 0, y: 40, width: 420, height: 276 - 40 - 44 })
  })

  it('« Toujours » adds the site, « Non merci » does not; both take the question away, once', () => {
    const yes = floated()
    yes.send({ kind: 'always' })
    yes.send({ kind: 'always' })
    expect(yes.owner.alwaysFloat.mock.calls).toEqual([['visio.example']])
    expect(state(yes).ask).toBeUndefined()
    expect(yes.loan.place).toHaveBeenLastCalledWith({ x: 0, y: 40, width: 420, height: 236 })
    const no = floated()
    no.send({ kind: 'no-thanks' })
    no.send({ kind: 'always' })
    expect(no.owner.alwaysFloat).not.toHaveBeenCalled()
    expect(state(no).ask).toBeUndefined()
  })

  it('asks nothing when nobody asked for the window, nor for a call', () => {
    const quiet = floated(false)
    expect(quiet.owner.offerSite).not.toHaveBeenCalled()
    expect(state(quiet).ask).toBeUndefined()
    const w = world()
    const { page } = fakePage()
    w.call.open(w.owner as never, 'tab', page as never)
    expect(w.owner.offerSite).not.toHaveBeenCalled()
    expect(w.win().setMaximumSize).not.toHaveBeenCalled()
  })

  it('takes the sizes of a call once the page is given the camera or the microphone (a waiting room)', () => {
    for (const change of ['shareChanged', 'sessionChanged'] as const) {
      const o = floated()
      o.win().bounds = { x: 900, y: 600, width: 320, height: 220 }
      Object.assign(o.page, { usesCapture: () => true })
      o.call[change]('tab')
      expect(o.win().setMinimumSize, change).toHaveBeenLastCalledWith(360, 270)
      // No maximum any more (0, 0 lifts it), and a window under the new minimum grows, inside the screen.
      expect(o.win().setMaximumSize, change).toHaveBeenLastCalledWith(0, 0)
      expect(o.win().bounds, change).toEqual({ x: 900, y: 600, width: 360, height: 270 })
    }
  })

  it('cuts and gives back the sound of its tab', () => {
    const o = floated()
    o.send({ kind: 'mute' })
    expect(o.owner.toggleMute).toHaveBeenCalledWith('tab')
  })
})

describe('the appearance of the space of the tab, on the band', () => {
  const told = (w: ReturnType<typeof world>): unknown[] => w.win().webContents.send.mock.calls.filter(([channel]) => channel === Channel.callWindowState).map(([, state]) => (state as { scheme?: string }).scheme)

  it('is told to the band, and told again only when it changes during the call', () => {
    let scheme: 'light' | 'dark' | undefined = 'dark'
    const w = world({ scheme: () => scheme })
    w.call.open(w.owner, 'tab', fakePage().page as never)
    w.send({ kind: 'ready' })
    expect(told(w).at(-1)).toBe('dark')
    const before = told(w).length
    w.call.themeChanged()
    expect(told(w)).toHaveLength(before)
    scheme = 'light'
    w.call.themeChanged()
    expect(told(w).at(-1)).toBe('light')
    scheme = undefined
    w.call.themeChanged()
    expect(told(w).at(-1)).toBeUndefined()
    expect(told(w)).toHaveLength(before + 2)
  })
})
