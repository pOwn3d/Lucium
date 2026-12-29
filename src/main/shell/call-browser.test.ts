// The call mini window as a window of the browser runs it, on a stand-in of the class Browser: which tabs are offered, how « Image dans l'image »,
// the site's own button and leaving the tab treat a call, what File and the menu of a tab list. Nothing here opens a window.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { syncHost } from './sync-host.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const { setLockService } = await import('../lock-service')
const { webToolsFileItems } = await import('./web-tools-menu')
const { callMenuItems } = await import('./context-menu-tab')
const shell = methodsOf(Browser.prototype)

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  setLockService(null as never)
  vi.restoreAllMocks()
})

const TABS = [
  { id: 'meet', spaceId: 'work', title: 'Point', url: 'https://meet.google.com/abc' },
  { id: 'zoom', spaceId: 'home', title: 'Réunion', url: 'https://app.zoom.us/wc/1' },
  { id: 'video', spaceId: 'work', title: 'Vidéo', url: 'https://www.twitch.tv/x' },
  { id: 'secret', spaceId: 'work', title: 'Privé', url: 'https://meet.jit.si/y', private: true }
]

/** A window with a page for each of `TABS`; all but the video were given the camera. */
function windowWithCalls(options: { private?: boolean; out?: string | null; opens?: boolean } = {}) {
  const pages = new Map(TABS.map((tab) => [tab.id, { usesCapture: () => tab.id !== 'video', setPictureInPicture: vi.fn(async () => true), floatMainVideo: vi.fn(async () => ({ ok: true })) }]))
  const callWindow = { tab: () => options.out ?? null, open: vi.fn(() => options.opens !== false), show: vi.fn(), back: vi.fn() }
  const toasts: string[] = []
  const floating = { float: vi.fn(async () => ({ ok: true })), floatingTab: () => null }
  const own: Record<string, unknown> = {
    pages,
    store: { get: () => ({ tabs: TABS, settings: { sitePictureInPictureInLucium: true } }) },
    isPrivate: () => options.private === true,
    ownerOf: () => undefined,
    fullscreenTab: null,
    autoPip: { floatedByHand: vi.fn() },
    callWindow,
    floatingVideo: floating,
    showToast: (message: string) => void toasts.push(message),
    callOwner: () => ({ owner: true }),
    floatingOwner: () => ({ owner: true })
  }
  for (const name of ['callChoices', 'callEntry', 'pageMayGo', 'openCall', 'floatTabVideo', 'floatingVideoTab']) own[name] = shell[name]
  const fake = fakeBrowser(own)
  own['leader'] = fake.self
  own['group'] = new Set([fake.self])
  const call = <T,>(name: string, ...args: unknown[]) => shell[name]!.call(fake.self, ...args) as T
  return { call, own, pages, callWindow, floating, toasts, self: fake.self }
}

const ids = (w: ReturnType<typeof windowWithCalls>) => w.call<Array<{ tabId: string }>>('callChoices').map((choice) => choice.tabId)

describe('the calls that are offered', () => {
  it('are the tabs given the camera or the microphone, by title and site, never a private tab', () => {
    const w = windowWithCalls({ out: 'zoom' })
    expect(w.call('callChoices')).toEqual([
      { tabId: 'meet', label: 'Point — meet.google.com', out: false },
      { tabId: 'zoom', label: 'Réunion — app.zoom.us', out: true }
    ])
  })

  it('are none in a private window, which opens nothing', () => {
    const w = windowWithCalls({ private: true })
    expect(ids(w)).toEqual([])
    expect(w.call('openCall', 'meet')).toBe(false)
    expect(w.callWindow.open).not.toHaveBeenCalled()
  })

  it('leave out what a lock hides', () => {
    setLockService({ isAppLocked: () => false, isSpaceLocked: (space: string) => space === 'home' } as never)
    expect(ids(windowWithCalls())).toEqual(['meet'])
    setLockService({ isAppLocked: () => true, isSpaceLocked: () => false } as never)
    expect(ids(windowWithCalls())).toEqual([])
  })
})

describe('« Image dans l’image » on a tab in a call', () => {
  it('takes the whole page to the mini window, never one video of it', async () => {
    const w = windowWithCalls()
    expect(await w.call('floatTabVideo', 'meet')).toBe(true)
    expect(w.callWindow.open).toHaveBeenCalledWith({ owner: true }, 'meet', w.pages.get('meet'), true)
    expect(w.floating.float).not.toHaveBeenCalled()
  })

  it('floats the video of any other tab as before, and of a private tab, which never goes to the mini window', async () => {
    for (const tab of ['video', 'secret']) {
      const w = windowWithCalls()
      await w.call('floatTabVideo', tab)
      expect(w.floating.float, tab).toHaveBeenCalled()
      expect(w.callWindow.open, tab).not.toHaveBeenCalled()
    }
  })

  it('says so when the page cannot be lent', () => {
    const w = windowWithCalls({ opens: false })
    expect(w.call('openCall', 'meet')).toBe(false)
    expect(w.toasts).toEqual([t('call-window.echec')])
  })

  it('leaves the site’s own Picture in Picture button of a call to the system, which floats the video the site chose', async () => {
    const w = windowWithCalls()
    await w.call('takeSitePictureInPicture', 'meet')
    expect(w.pages.get('meet')!.setPictureInPicture).not.toHaveBeenCalled()
    expect(w.floating.float).not.toHaveBeenCalled()
    expect(w.callWindow.open).not.toHaveBeenCalled()
  })

  it('leaves HTML full screen before the page leaves its window', () => {
    const w = windowWithCalls()
    const left = vi.fn(async () => undefined)
    w.own['fullscreenTab'] = 'meet'
    w.own['leaveHtmlFullscreen'] = left
    w.call('openCall', 'meet')
    expect(left).toHaveBeenCalledWith('meet')
  })

  it('shows the window or brings the call back from the window of the tab', () => {
    const w = windowWithCalls({ out: 'meet' })
    w.call('floatingVideoTab', 'meet', 'show')
    expect(w.callWindow.show).toHaveBeenCalledWith(true)
    w.call('floatingVideoTab', 'meet', 'back')
    expect(w.callWindow.back).toHaveBeenCalledWith('meet')
  })
})

describe('what File and the menu of a tab offer', () => {
  const state = { tabs: [], settings: {} }
  const fileItems = (w: ReturnType<typeof windowWithCalls>, calls: unknown, isPrivate = false) =>
    webToolsFileItems({ browser: w.self as never, store: { get: () => state } as never, acc: () => undefined, page: null, facts: { calls } as never, private: isPrivate, report: () => () => undefined }).filter((item) => item.label === t('call-window.menu'))

  it('is nothing without a call, and nothing in a private window', () => {
    const w = windowWithCalls()
    expect(fileItems(w, undefined)).toEqual([])
    expect(fileItems(w, w.call('callChoices'), true)).toEqual([])
  })

  it('opens the only call directly, and lists several by name with the one that is out ticked', () => {
    const w = windowWithCalls({ out: 'zoom' })
    const open = vi.fn()
    const shown = vi.fn()
    w.own['openCall'] = open
    w.own['floatingVideoTab'] = shown
    const [direct] = fileItems(w, [{ tabId: 'meet', label: 'Point', out: false }])
    ;(direct!.click as () => void)()
    expect(open).toHaveBeenCalledWith('meet')
    const [list] = fileItems(w, [{ tabId: 'meet', label: 'A & B', out: false }, { tabId: 'zoom', label: 'Réunion', out: true }])
    const submenu = list!.submenu as Array<{ label: string; checked: boolean; click: () => void }>
    expect(submenu.map((item) => [item.label, item.checked])).toEqual([['A && B', false], ['Réunion', true]])
    submenu[1]!.click()
    expect(shown).toHaveBeenCalledWith('zoom', 'show')
  })

  it('offers a tab in a call the mini window, the one that is out the way back, and no other tab anything', () => {
    const w = windowWithCalls({ out: 'zoom' })
    const labels = (tab: string) => callMenuItems(w.self as never, tab).map((item) => item.label)
    expect(labels('meet')).toEqual([t('call-window.mettre')])
    expect(labels('zoom')).toEqual([t('call-window.ramener')])
    expect(labels('secret')).toEqual([])
  })

  it('offers any other web tab to take its page there, and the way back once it is out', () => {
    const labels = (w: ReturnType<typeof windowWithCalls>, tab: string) => callMenuItems(w.self as never, tab).map((item) => item.label)
    expect(labels(windowWithCalls(), 'video')).toEqual([t('call-window.mettre-page')])
    expect(labels(windowWithCalls({ out: 'video' }), 'video')).toEqual([t('call-window.ramener-page')])
  })

  it('takes a page without a camera or a microphone there, and keeps it out of the calls of File', () => {
    const w = windowWithCalls()
    expect(w.call('openCall', 'video')).toBe(true)
    expect(w.callWindow.open).toHaveBeenCalledWith({ owner: true }, 'video', w.pages.get('video'), true)
    expect(ids(w)).not.toContain('video')
  })

  it('refuses a private tab, a private window and a locked space', () => {
    const refused = (tab: string, options: { private?: boolean } = {}) => {
      const w = windowWithCalls(options)
      expect(callMenuItems(w.self as never, tab), tab).toEqual([])
      expect(w.call('openCall', tab), tab).toBe(false)
      expect(w.callWindow.open).not.toHaveBeenCalled()
    }
    refused('secret')
    refused('video', { private: true })
    setLockService({ isAppLocked: () => false, isSpaceLocked: (space: string) => space === 'work' } as never)
    refused('video')
    setLockService({ isAppLocked: () => true, isSpaceLocked: () => false } as never)
    refused('video')
  })

  it('says a page, not a call, cannot be lent', () => {
    const w = windowWithCalls({ opens: false })
    expect(w.call('openCall', 'video')).toBe(false)
    expect(w.toasts).toEqual([t('call-window.echec-page')])
  })
})

describe('leaving the tab of a listed site', () => {
  async function leaving(options: { sites?: string[]; out?: string; floating?: string; private?: boolean; capture?: boolean; lends?: boolean; pip?: boolean; calls?: boolean; privateTab?: boolean; lock?: boolean } = {}) {
    const left = { hide: vi.fn(), focus: vi.fn(), setPictureInPicture: vi.fn(async () => true), usesCapture: () => options.capture === true }
    const arrived = { hide: vi.fn(), focus: vi.fn(), setPictureInPicture: vi.fn(async () => false) }
    const done: string[] = []
    const host = syncHost(['https://app.zoom.us/wc/1', 'https://journal.example/'], (tab, pages) => void pages.set(tab.id, tab.url.includes('zoom') ? left : arrived))
    const [first, second] = host.state().tabs.map((tab) => tab.id) as [string, string]
    host.pages.set(first, left)
    host.pages.set(second, arrived)
    const base = host.state()
    host.fake.self['store'] = { get: () => ({ ...base, tabs: base.tabs.map((tab) => (tab.id === first && options.privateTab ? { ...tab, private: true } : tab)), settings: { ...base.settings, mediaPlayer: true, autoPictureInPicture: options.pip !== false, autoPictureInPictureCalls: options.calls !== false, miniWindowSites: options.sites ?? ['zoom.us'] } }) }
    if (options.lock) setLockService({ isAppLocked: () => false, isSpaceLocked: () => true } as never)
    Object.assign(host.fake.self, {
      shownTabId: first,
      visible: new Set([first]),
      committed: new Set([first]),
      runtime: { tabs: { [first]: { loading: false, audible: true, muted: false, awake: true } } },
      leader: {
        releasePrivateContext: () => undefined, heldTabs: new Set(),
        group: new Set([host.fake.self]),
        callWindow: { tab: () => options.out ?? null, show: () => undefined },
        floatingVideo: { floatingTab: () => options.floating ?? null },
        autoPip: { allows: () => true, floated: vi.fn(), returning: () => null }
      },
      isPrivate: () => options.private === true,
      pageMayGo: shell['pageMayGo'],
      callChoices: shell['callChoices'],
      openListedPage: shell['openListedPage'],
      openCall: (tabId: string, quiet: boolean) => {
        done.push(`mini ${tabId === first} ${quiet}`)
        return options.lends !== false
      },
      floatWatchedVideo: async () => (done.push('picture'), true),
      openMediaPlayer: () => void done.push('player'),
      engine: { activatePage: () => undefined }
    })
    shell['sync']!.call(host.fake.self)
    await Promise.resolve()
    return done
  }

  it('opens the mini window by itself, without a word if it cannot, and neither picture nor player', async () => {
    expect(await leaving()).toEqual(['mini true true'])
    expect(await leaving({ capture: true })).toEqual(['mini true true'])
  })

  it('takes a call in progress to the mini window, listed or not', async () => {
    expect(await leaving({ sites: [], capture: true })).toEqual(['mini true true'])
  })

  it('takes no unlisted call when either setting is off', async () => {
    expect(await leaving({ sites: [], capture: true, calls: false })).toEqual(['player'])
    expect(await leaving({ sites: [], capture: true, pip: false })).toEqual(['player'])
  })

  it('takes no call of a private window, a private tab or a locked space, nor over what already floats', async () => {
    for (const refused of [{ private: true }, { privateTab: true }, { lock: true }, { out: 'other' }, { floating: 'other' }]) {
      expect(await leaving({ sites: [], capture: true, ...refused }), JSON.stringify(refused)).toEqual(['player'])
      setLockService(null as never)
    }
  })

  it('leaves a site that is not listed to the automatic picture, as before', async () => {
    expect(await leaving({ sites: [] })).toEqual(['picture'])
    expect(await leaving({ sites: ['example.org'] })).toEqual(['picture'])
  })

  it('opens nothing over what already floats, nor for a private window', async () => {
    expect(await leaving({ out: 'other' })).toEqual(['player'])
    expect(await leaving({ floating: 'other' })).toEqual(['picture'])
    expect(await leaving({ private: true })).toEqual(['picture'])
  })

  it('gives the sound back to the media player when the page cannot be lent', async () => {
    expect(await leaving({ lends: false })).toEqual(['mini true true', 'player'])
  })
})

describe('a tab left or chosen while it is in a call', () => {
  function leaving(options: { inCall?: boolean; out?: 'left' | 'arrived' | 'elsewhere' } = {}) {
    const left = { hide: vi.fn(), focus: vi.fn(), setPictureInPicture: vi.fn(async () => true), usesCapture: () => options.inCall === true }
    const arrived = { hide: vi.fn(), focus: vi.fn(), setPictureInPicture: vi.fn(async () => false) }
    const done: string[] = []
    const host = syncHost(['https://meet.google.com/abc', 'https://journal.example/'], (tab, pages) => void pages.set(tab.id, tab.url.includes('meet') ? left : arrived))
    const [first, second] = host.state().tabs.map((tab) => tab.id) as [string, string]
    host.pages.set(first, left)
    host.pages.set(second, arrived)
    const base = host.state()
    const out = options.out === 'left' ? first : options.out === 'arrived' ? second : options.out === 'elsewhere' ? 'other' : null
    host.fake.self['store'] = { get: () => ({ ...base, settings: { ...base.settings, mediaPlayer: true, autoPictureInPicture: true } }) }
    Object.assign(host.fake.self, {
      shownTabId: first,
      visible: new Set([first]),
      committed: new Set([first]),
      runtime: { tabs: { [first]: { loading: false, audible: true, muted: false, awake: true } } },
      leader: { releasePrivateContext: () => undefined, heldTabs: new Set(), callWindow: { tab: () => out, show: (focus: boolean) => void done.push(`show ${focus}`) }, autoPip: { allows: () => true, floated: vi.fn(), returning: () => null } },
      callChoices: () => [],
      floatWatchedVideo: async () => (done.push('picture'), true),
      openMediaPlayer: () => void done.push('player'),
      engine: { activatePage: () => undefined }
    })
    shell['sync']!.call(host.fake.self)
    return done
  }

  it('floats nothing by itself: the media player stays for its sound', () => {
    expect(leaving()).toEqual(['picture'])
    expect(leaving({ inCall: true })).toEqual(['player'])
  })

  it('floats no other tab by itself while a call is in the mini window, which would send the call back', () => {
    expect(leaving({ out: 'elsewhere' })).toEqual(['player'])
  })

  it('opens neither picture nor player for the tab whose call is out', () => {
    expect(leaving({ out: 'left' })).toEqual([])
  })

  it('brings the mini window forward, without the focus, when its tab is chosen', () => {
    expect(leaving({ out: 'arrived' })).toContain('show false')
  })
})

describe('what the mini window is given of the tab’s window', () => {
  function owner(sharing: boolean) {
    const own: Record<string, unknown> = {
      runtime: { tabs: { tab: { loading: false } } },
      win: { isDestroyed: () => false },
      layout: vi.fn(),
      publish: vi.fn(),
      callsListener: vi.fn(),
      markCall: shell['markCall']
    }
    const fake = fakeBrowser(own)
    own['leader'] = fake.self
    own['group'] = new Set([{ pages: new Map([['a', { sharesScreen: () => false }]]) }, { pages: new Map([['b', { sharesScreen: () => sharing }]]) }])
    return { own, given: shell['callOwner']!.call(fake.self) as import('./call-window').CallOwner }
  }

  it('marks the tab, rebuilds the menus, and takes the mark off when the call comes back', () => {
    const { own, given } = owner(false)
    given.callChanged('tab', true)
    expect((own['runtime'] as { tabs: Record<string, { callOut?: unknown }> }).tabs['tab']!.callOut).toBeDefined()
    expect(own['callsListener']).toHaveBeenCalled()
    given.callChanged('tab', false)
    expect((own['runtime'] as { tabs: Record<string, object> }).tabs['tab']).not.toHaveProperty('callOut')
  })

  it('offers the site of a page once, and adds it to the list on « Toujours »', () => {
    const { own, given } = owner(false)
    const settings = { miniWindowSites: [] as string[], miniWindowAsked: [] as string[] }
    own['store'] = { get: () => ({ tabs: [{ id: 'tab', url: 'https://visio.example/room', title: 'Room' }], settings }) }
    own['ownerOf'] = () => undefined
    own['dispatch'] = (action: { patch: object }) => void Object.assign(settings, action.patch)
    expect(given.offerSite('tab')).toBe('visio.example')
    expect(settings.miniWindowAsked).toEqual(['visio.example'])
    expect(given.offerSite('tab')).toBeNull()
    expect(settings.miniWindowSites).toEqual([])
    given.alwaysFloat('visio.example')
    given.alwaysFloat('visio.example')
    expect(settings.miniWindowSites).toEqual(['visio.example'])
  })

  it('marks a page that is in no call as a page', () => {
    const { own, given } = owner(false)
    own['pages'] = new Map([['tab', { usesCapture: () => false }]])
    given.callChanged('tab', true)
    expect((own['runtime'] as { tabs: Record<string, { callOut?: { page?: boolean } }> }).tabs['tab']!.callOut!.page).toBe(true)
  })

  it('says a screen is shared when any page of the group shares one', () => {
    expect(owner(false).given.screenShared()).toBe(false)
    expect(owner(true).given.screenShared()).toBe(true)
  })
})

describe('a call that is out when its tab is locked or leaves its window', () => {
  it('goes back behind the lock', () => {
    setLockService({ isAppLocked: () => false, isSpaceLocked: (space: string) => space === 'home' } as never)
    const asked: boolean[] = []
    const fake = fakeBrowser({})
    fake.self['leader'] = { callWindow: { releaseLocked: (hidden: (space: string) => boolean) => void asked.push(hidden('home'), hidden('work')) } }
    shell['releaseLockedCall']!.call(fake.self)
    expect(asked).toEqual([true, false])
  })

  it('is given back before its page moves to another window', async () => {
    const { pageRelays } = await import('./browser-base')
    const order: string[] = []
    const page = { moveToWindow: () => (order.push('move'), true), watchKeys: () => undefined }
    pageRelays.set(page as never, () => undefined)
    const mine = fakeBrowser({ store: { root: () => ({ get: () => ({ tabs: [{ id: 'tab', spaceId: 's', url: 'https://meet.google.com/a' }] }) }) }, pages: new Map(), creating: new Set(), engine: 'e', isPrivate: () => false, sessionKeyOf: () => 'profile:default', leader: { callWindow: { release: (id: string) => void order.push(`release ${id}`) } }, options: { windowId: 2 }, runtime: { tabs: {} } })
    const owner = fakeBrowser({ pages: new Map([['tab', page]]), creating: new Set(), fullscreenTab: null, engine: 'e', isPrivate: () => false, pageSession: new Map([['tab', 'profile:default']]), runtime: { tabs: {} } })
    shell['adoptPage']!.call(mine.self, owner.self, 'tab')
    expect(order).toEqual(['release tab', 'move'])
  })
})

describe('the sleep of a tab whose call is out', () => {
  it('counts it as on screen, so that not even « Mettre en veille » hangs up', () => {
    const fake = fakeBrowser({ runtime: { tabs: {} }, group: new Set(), pages: new Map(), idleSince: new Map() })
    fake.self['leader'] = { downloadSources: new Map(), floatingVideo: null, callWindow: { tab: () => 'meet' } }
    const facts = (id: string) => shell['sleepFacts']!.call(fake.self, id) as { floating: boolean }
    expect(facts('meet').floating).toBe(true)
    expect(facts('other').floating).toBe(false)
  })
})

describe('what the page of a call that is out asks the user', () => {
  /** The window of the tab, minimized, and what it does, in order. */
  function asked(out: string | null) {
    const done: string[] = []
    const win = { isDestroyed: () => false, isMinimized: () => true, restore: () => void done.push('restore'), show: () => void done.push('show'), focus: () => void done.push('focus') }
    const own: Record<string, unknown> = {
      win,
      ownerOf: () => undefined,
      store: { get: () => ({ tabs: TABS }) },
      dispatch: (action: { type: string; id: string }) => void done.push(`${action.type}:${action.id}`),
      openOverlay: (overlay: { panel: string }) => {
        done.push(`panel:${overlay.panel}`)
        own['overlayRequest'] = overlay
      },
      overlayRequest: null,
      whenOnScreen: (_pageId: string, show: () => void) => show(),
      shareQuestions: { add: () => ({ id: 'share-1' }), cancel: () => undefined },
      leaveAnswers: new Map(),
      leaveCounter: 0,
      permissionAnswers: new Map(),
      permissionPages: new Map(),
      permissionQueue: [],
      permissionCounter: 0,
      dialogAnswers: new Map(),
      dialogQueue: [],
      dialogCounter: 0,
      authAnswers: new Map(),
      authQueue: []
    }
    for (const name of ['revealCallOf', 'askShare', 'askLeave', 'askPermission', 'askPrompt', 'askAuth', 'putPermission', 'putDialog', 'showDialog', 'putAuth']) own[name] = shell[name]
    const fake = fakeBrowser(own)
    own['leader'] = { callWindow: { tab: () => out } }
    const self = fake.self
    self['waitsOffScreen'] = () => false
    const ask: Record<string, () => unknown> = {
      share: () => shell['askShare']!.call(self, 'meet', { site: 'meet.google.com', choices: [], lastId: null, audioRequested: false, platform: 'darwin' }),
      leave: () => shell['askLeave']!.call(self, 'meet', 'meet.google.com'),
      permission: () => shell['askPermission']!.call(self, 'https://meet.google.com', 'notifications', 'meet'),
      dialog: () => shell['askPrompt']!.call(self, 'meet', { kind: 'confirm', message: 'ok?', origin: 'https://meet.google.com' }, new AbortController().signal),
      auth: () => shell['askAuth']!.call(self, { id: 'auth-1' }, 'meet')
    }
    return { done, ask }
  }

  it.each(['share', 'leave', 'permission', 'dialog', 'auth'])('shows the tab and brings its window forward before the panel (%s)', (panel) => {
    const w = asked('meet')
    void w.ask[panel]!()
    expect(w.done).toEqual(['restore', 'show', 'focus', 'tab/select:meet', `panel:${panel}`])
  })

  it('moves no window for a page whose call is not out', () => {
    const w = asked('zoom')
    void w.ask['share']!()
    expect(w.done).toEqual(['panel:share'])
  })
})

describe('the full screen button of a call that is out', () => {
  it('takes the page out of full screen: the window of its tab does not go full screen without it', () => {
    const leave = vi.fn(async () => undefined)
    const layout = vi.fn()
    const fake = fakeBrowser({ fullscreenTab: null, visible: new Set(['meet', 'video']), leaveHtmlFullscreen: leave, layout, publish: vi.fn() })
    fake.self['leader'] = { callWindow: { tab: () => 'meet' } }
    shell['htmlFullscreen']!.call(fake.self, 'meet', true)
    expect(leave).toHaveBeenCalledWith('meet')
    expect(fake.self['fullscreenTab']).toBeNull()
    expect(layout).not.toHaveBeenCalled()
    shell['htmlFullscreen']!.call(fake.self, 'video', true)
    expect(fake.self['fullscreenTab']).toBe('video')
    expect(leave).toHaveBeenCalledTimes(1)
  })
})
