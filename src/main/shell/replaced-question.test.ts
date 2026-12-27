// A question on screen that the user has not answered (a permission, a login a server asks for, the review of an extension, a passphrase) is not
// lost when another panel opens over it: it shows again when that panel closes, and whoever asked gets an answer. The real `openOverlay` and
// `closeOverlay` of the shell run on a stand-in for the window (browser-fake.test-support.ts).

import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce } from '@shared/sidebar'
import { PERMISSION_ARM_MS } from '@shared/permissions'
import type { OverlayRequest } from '@shared/ipc'
import type { AskSheetContent } from '@shared/ask-sheet'
import { PROMPT_CANCELLED } from '@shared/page-dialog'
import { methodsOf, overlayHost, showedPanel, type FakeBrowser } from './browser-fake.test-support'
import { yesOnSheet } from '../smoke-probe-kit'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const { setLockService } = await import('../lock-service')
const shell = methodsOf(Browser.prototype)

const REAL = ['openOverlay', 'closeOverlay', 'setAsideQuestion', 'askPermission', 'putPermission', 'answerPermission', 'answerPermissionFromPanel', 'askAuth', 'putAuth', 'answerAuth', 'askExtensionReview', 'answerExtensionReview', 'answerExtensionReviewFromPanel', 'askPassphrase', 'answerPassphrase', 'askLeave', 'answerLeave', 'askSheet', 'answerAsk', 'cancelAsk', 'askPrompt', 'showDialog', 'putDialog', 'answerDialog', 'refuseUnanswerable', 'whenOnScreen', 'waitsOffScreen', 'parkOffScreenQuestions'] as const

function windowWithQuestions(pilots: Record<string, { proxyPilot: { id: string; name: string } }> = {}, own: Record<string, unknown> = {}): { fake: FakeBrowser; call: <T>(name: string, ...args: unknown[]) => T; shown: () => OverlayRequest | null } {
  const fake = overlayHost(
    { profiles: pilots },
    {
      ownerOf: () => undefined,
      visibleIds: () => [],
      offScreenQuestions: new Map(),
      permissionQueue: [],
      permissionAnswers: new Map(),
      permissionPages: new Map(),
      permissionCounter: 0,
      authQueue: [],
      certificateQueue: [],
      certificateAnswers: new Map(),
      authAnswers: new Map(),
      authCounter: 0,
      dialogQueue: [],
      dialogAnswers: new Map(),
      reviewQueue: [],
      reviewAnswers: new Map(),
      reviewCounter: 0,
      reviewShown: new Map(),
      reviewProxy: new Map(),
      reviewArmed: null,
      passphraseQueue: [],
      passphraseAnswers: new Map(),
      passphraseCounter: 0,
      leaveAnswers: new Map(),
      leaveCounter: 0,
      askPending: null,
      askCounter: 0,
      dialogCounter: 0,
      win: Object.assign(new EventEmitter(), { isDestroyed: () => false, isVisible: () => true, isMinimized: () => false, focus: vi.fn(), contentView: { removeChildView: vi.fn() } }),
      pendingSplit: null,
      ...Object.fromEntries(REAL.map((name) => [name, shell[name]])),
      ...own
    }
  )
  const call = <T>(name: string, ...args: unknown[]): T => shell[name]!.call(fake.self, ...args) as T
  return { fake, call, shown: () => fake.self['overlayRequest'] as OverlayRequest | null }
}

const idOf = (request: OverlayRequest | null): string => (request as { request: { id: string } }).request.id

describe('a question on screen when another panel opens over it', () => {
  it('a permission comes back when the panel closes, and its answer reaches the page', async () => {
    const w = windowWithQuestions()
    const answer = w.call<Promise<boolean>>('askPermission', 'https://visio.example', 'media')
    expect(w.shown()?.panel).toBe('permission')
    const id = idOf(w.shown())
    w.call('openOverlay', { panel: 'commandbar' })
    expect(w.shown()?.panel).toBe('commandbar')
    w.call('closeOverlay')
    // The same question, not a new one.
    expect(w.shown()?.panel).toBe('permission')
    expect(idOf(w.shown())).toBe(id)
    w.call('answerPermission', id, true, false)
    expect(await answer).toBe(true)
  })

  it('a login a server asks for comes back as well: the page is not left waiting, and its next logins are asked', async () => {
    const w = windowWithQuestions()
    const request = { id: 'auth-1', host: 'intranet.example', realm: 'Zone', isProxy: false }
    const answer = w.call<Promise<unknown>>('askAuth', request, 'page-1')
    expect(w.shown()?.panel).toBe('auth')
    w.call('openOverlay', { panel: 'downloads' })
    w.call('closeOverlay')
    expect(w.shown()?.panel).toBe('auth')
    w.call('answerAuth', 'auth-1', { username: 'u', password: 'p' })
    expect(await answer).toEqual({ username: 'u', password: 'p' })
  })

  it('the review of an extension and a passphrase come back, each in its turn', async () => {
    const w = windowWithQuestions()
    const phrase = w.call<Promise<string | null>>('askPassphrase', 'Titre', 'Message')
    expect(w.shown()?.panel).toBe('passphrase')
    w.call('openOverlay', { panel: 'commandbar' })
    const review = w.call<Promise<boolean>>('askExtensionReview', { profileId: 'default', mode: 'install', extensionId: 'a'.repeat(32), review: {} })
    w.call('closeOverlay')
    // The review goes first (the order of `closeOverlay`), the passphrase after it: neither is lost.
    expect(w.shown()?.panel).toBe('extreview')
    w.call('answerExtensionReview', idOf(w.shown()), false)
    expect(await review).toBe(false)
    expect(w.shown()?.panel).toBe('passphrase')
    w.call('answerPassphrase', idOf(w.shown()), 'secret')
    expect(await phrase).toBe('secret')
  })

  it('« Quitter ce site ? » is answered as staying: it has no line to wait in', async () => {
    const w = windowWithQuestions()
    const answer = w.call<Promise<boolean>>('askLeave', 'page-1', 'site.example')
    expect(w.shown()?.panel).toBe('leave')
    w.call('openOverlay', { panel: 'commandbar' })
    expect(await answer).toBe(false)
    w.call('closeOverlay')
    expect(w.shown()).toBeNull()
  })

  it('a question whose page went while it waited behind the panel is not shown again', async () => {
    const w = windowWithQuestions()
    const answer = w.call<Promise<unknown>>('askAuth', { id: 'auth-1', host: 'intranet.example', realm: 'Zone', isProxy: false }, 'page-1')
    w.call('openOverlay', { panel: 'commandbar' })
    w.call('answerAuth', 'auth-1', null)
    expect(await answer).toBeNull()
    w.call('closeOverlay')
    expect(w.shown()).toBeNull()
    expect(showedPanel(w.fake, 'auth')).toBe(true)
  })
})

const question: AskSheetContent = { name: 'quit', tone: 'question', icon: 'window', title: 'Quitter ?', lines: [], bullets: false, buttons: ['Quitter', 'Annuler'], cancelId: 1, defaultId: 0 }
const cancelled = { response: 1, checked: false }

describe('a question of Lucium (⌘Q) when its panel goes', () => {
  it('is cancelled when the panel closes, and the question waiting behind it is shown and stays', async () => {
    const w = windowWithQuestions()
    const answered = w.call<Promise<unknown>>('askSheet', question)
    void w.call<Promise<boolean>>('askPermission', 'https://visio.example', 'media')
    w.call('closeOverlay')
    expect(await answered).toEqual(cancelled)
    expect(w.shown()?.panel).toBe('permission')
  })

  it('is cancelled when another panel replaces it: the question in line does not flash before that panel, and keeps its turn', async () => {
    const w = windowWithQuestions()
    const answered = w.call<Promise<unknown>>('askSheet', question)
    const allowed = w.call<Promise<boolean>>('askPermission', 'https://visio.example', 'media')
    w.call('openOverlay', { panel: 'commandbar' })
    expect(await answered).toEqual(cancelled)
    expect(w.shown()?.panel).toBe('commandbar')
    expect(showedPanel(w.fake, 'permission')).toBe(false)
    w.call('closeOverlay')
    expect(w.shown()?.panel).toBe('permission')
    w.call('answerPermission', idOf(w.shown()), true, false)
    expect(await allowed).toBe(true)
  })
})

describe('« Vider le cache » when its question goes', () => {
  it('asks again after the panel of the site took its place and was closed with Escape', async () => {
    let n = 0
    const ctx = { now: 1, newId: () => `id${++n}` }
    const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://site.example/page' }, ctx)
    const cleared = vi.fn(async () => [])
    const w = windowWithQuestions({}, {
      store: { get: () => state },
      followPaneFocus: () => undefined,
      engineOf: () => ({ clearSiteData: cleared, countProfileData: async () => ({ cacheBytes: 1024 }) }),
      profileCacheBytes: shell['profileCacheBytes'],
      runtime: { tabs: {} },
      cacheAsking: false,
      confirmClearSiteCache: shell['confirmClearSiteCache'],
      markCache: () => undefined,
      withPaneAnchor: (request: OverlayRequest) => request,
      atShield: (request: OverlayRequest) => request
    })
    const first = w.call<Promise<void>>('clearSiteCacheAndReload')
    // The cache is measured before the question opens.
    await vi.waitFor(() => expect(w.shown()?.panel).toBe('ask'))
    w.call('openOverlay', { panel: 'site' })
    await first
    w.call('closeOverlay')
    void w.call<Promise<void>>('clearSiteCacheAndReload')
    await vi.waitFor(() => expect(w.shown()?.panel).toBe('ask'))
    expect(cleared).not.toHaveBeenCalled()
  })
})

// The interface of a locked window has no channel to answer (shared/lock.ts, OPEN_WHILE_LOCKED): a question drawn there would cover the field of the
// phrase and hear nobody.
describe.each([
  ['the application is locked', {}, true],
  ['the private window is locked', { isWindowLocked: () => true }, false]
])('a question asked while %s', (_name, own, app) => {
  afterEach(() => setLockService(null))
  const locked = () => {
    if (app) setLockService({ isAppLocked: () => true, isSpaceLocked: () => false, lockedSpaces: () => [] } as never)
    return windowWithQuestions({}, own)
  }

  it('is left to the box of the system when it is one of Lucium (⌘Q)', () => {
    const w = locked()
    expect(w.call('askSheet', question)).toBeNull()
    expect(w.shown()).toBeNull()
  })

  it.each([
    ['a permission', (w: ReturnType<typeof windowWithQuestions>) => w.call<Promise<unknown>>('askPermission', 'https://visio.example', 'media'), false],
    ['a login', (w: ReturnType<typeof windowWithQuestions>) => w.call<Promise<unknown>>('askAuth', { id: 'auth-1', host: 'intranet.example', realm: 'Zone', isProxy: false }, 'page-1'), null],
    ['the review of an extension', (w: ReturnType<typeof windowWithQuestions>) => w.call<Promise<unknown>>('askExtensionReview', { profileId: 'default', mode: 'install', extensionId: 'a'.repeat(32), review: {} }), false],
    ['a passphrase', (w: ReturnType<typeof windowWithQuestions>) => w.call<Promise<unknown>>('askPassphrase', 'Titre', 'Message'), null],
    ['a box of the page', (w: ReturnType<typeof windowWithQuestions>) => w.call<Promise<unknown>>('askPrompt', 'page-1', { kind: 'confirm', site: 'a.example', message: 'Sûr ?' }, new AbortController().signal), PROMPT_CANCELLED]
  ])('%s is refused at once, and nothing is drawn', async (_what, ask, refusal) => {
    const w = locked()
    expect(await ask(w)).toEqual(refusal)
    expect(w.shown()).toBeNull()
    expect(w.fake.names()).not.toContain('overlay.webContents.send')
  })
})

describe('« Autoriser » clicked as the bubble appears', () => {
  afterEach(() => vi.useRealTimers())

  it('is not an answer: the question stays on screen, and the same click counts once the bubble has been there long enough to be seen', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const w = windowWithQuestions()
    let answered: boolean | null = null
    void w.call<Promise<boolean>>('askPermission', 'https://visio.example', 'media').then((allow) => (answered = allow))
    const id = idOf(w.shown())
    vi.setSystemTime(1_000_000 + PERMISSION_ARM_MS - 1)
    w.call('answerPermissionFromPanel', id, true, true)
    await Promise.resolve()
    expect(answered).toBeNull()
    expect(w.shown()?.panel).toBe('permission')
    vi.setSystemTime(1_000_000 + PERMISSION_ARM_MS)
    w.call('answerPermissionFromPanel', id, true, false)
    await Promise.resolve()
    expect(answered).toBe(true)
    expect(w.shown()).toBeNull()
  })

  it('a refusal is taken at once', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const w = windowWithQuestions()
    const answer = w.call<Promise<boolean>>('askPermission', 'https://visio.example', 'media')
    w.call('answerPermissionFromPanel', idOf(w.shown()), false, false)
    expect(await answer).toBe(false)
  })

  it('the delay starts again when the question comes back after another panel', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const w = windowWithQuestions()
    let answered: boolean | null = null
    void w.call<Promise<boolean>>('askPermission', 'https://visio.example', 'media').then((allow) => (answered = allow))
    const id = idOf(w.shown())
    vi.setSystemTime(1_010_000)
    w.call('openOverlay', { panel: 'commandbar' })
    w.call('closeOverlay')
    w.call('answerPermissionFromPanel', id, true, false)
    await Promise.resolve()
    expect(answered).toBeNull()
  })

  it('the answer the interface sends goes through that delay, and nothing else answers for it', () => {
    const source = readFileSync(fileURLToPath(new URL('./ipc.ts', import.meta.url)), 'utf8')
    const handler = source.slice(source.indexOf('(Channel.answerPermission,'))
    expect(handler.slice(0, 200)).toContain('browser.answerPermissionFromPanel(id, allow === true, remember === true)')
  })
})

describe('the sheet of a permission an extension asks for', () => {
  afterEach(() => vi.useRealTimers())

  const ask = (w: ReturnType<typeof windowWithQuestions>, mode: 'optional' | 'install', shown?: () => void) => w.call<Promise<boolean>>('askExtensionReview', { profileId: 'default', mode, extensionId: 'a'.repeat(32), review: {}, ...(shown ? { shown } : {}) })

  it('says when it is put on screen, each time, and not while it waits behind another panel', () => {
    const w = windowWithQuestions()
    w.call('openOverlay', { panel: 'commandbar' })
    const shown = vi.fn()
    void ask(w, 'optional', shown)
    expect(shown).not.toHaveBeenCalled()
    w.call('closeOverlay')
    expect(w.shown()?.panel).toBe('extreview')
    expect(shown).toHaveBeenCalledTimes(1)
    w.call('openOverlay', { panel: 'commandbar' })
    w.call('closeOverlay')
    expect(shown).toHaveBeenCalledTimes(2)
  })

  it('takes no yes as it appears, and takes it once it has been there long enough to be seen', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const w = windowWithQuestions()
    let answered: boolean | null = null
    void ask(w, 'optional').then((allow) => (answered = allow))
    const id = idOf(w.shown())
    vi.setSystemTime(1_000_000 + PERMISSION_ARM_MS - 1)
    w.call('answerExtensionReviewFromPanel', id, true)
    await Promise.resolve()
    expect(answered).toBeNull()
    expect(w.shown()?.panel).toBe('extreview')
    vi.setSystemTime(1_000_000 + PERMISSION_ARM_MS)
    w.call('answerExtensionReviewFromPanel', id, true)
    await Promise.resolve()
    expect(answered).toBe(true)
  })

  it('lets the yes of the engine check through: given at once it is ignored, given again after the delay it is taken', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const w = windowWithQuestions()
    let answered: boolean | null = null
    void ask(w, 'optional').then((allow) => (answered = allow))
    const id = idOf(w.shown())
    const onScreen = (): boolean => w.shown()?.panel === 'extreview'
    // The channel of the sheet, which the early yes and the click of the button both end in: its answer goes to the shell as the panel's.
    const yes = async (): Promise<boolean> => {
      if (!onScreen()) return false
      w.call('answerExtensionReviewFromPanel', id, true)
      return true
    }
    const given = await yesOnSheet({ early: yes, yes, onScreen }, (ms) => vi.advanceTimersByTimeAsync(ms))
    expect(given).toEqual({ earlyIgnored: true, clicked: true })
    expect(answered).toBe(true)
    // The engine suite gives its yes this way: the early one past the greyed button, so that the shell's own guard is what ignores it.
    const suite = readFileSync(fileURLToPath(new URL('../smoke-probes-ext.ts', import.meta.url)), 'utf8')
    expect(suite).toContain('yesOnSheet({ early: earlyYes, yes: armedYes,')
    expect(suite).toContain('window.lucium.answerExtensionReview(${JSON.stringify(id)}, true)')
    expect(suite).not.toContain("await clickSheet('Autoriser')")
  })

  it('takes a refusal at once, and leaves the sheet of an installation as it was', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const w = windowWithQuestions()
    const refused = ask(w, 'optional')
    w.call('answerExtensionReviewFromPanel', idOf(w.shown()), false)
    expect(await refused).toBe(false)
    const installed = ask(w, 'install')
    w.call('answerExtensionReviewFromPanel', idOf(w.shown()), true)
    expect(await installed).toBe(true)
  })

  it('takes no early yes on a second request either: each sheet has its own delay', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const w = windowWithQuestions()
    const first = ask(w, 'optional')
    vi.setSystemTime(1_000_000 + PERMISSION_ARM_MS)
    w.call('answerExtensionReviewFromPanel', idOf(w.shown()), true)
    expect(await first).toBe(true)
    vi.setSystemTime(1_010_000)
    let answered: boolean | null = null
    void ask(w, 'optional').then((allow) => (answered = allow))
    vi.setSystemTime(1_010_000 + PERMISSION_ARM_MS - 1)
    w.call('answerExtensionReviewFromPanel', idOf(w.shown()), true)
    await Promise.resolve()
    expect(answered).toBeNull()
    expect(w.shown()?.panel).toBe('extreview')
  })

  it('starts the delay again when the sheet comes back after another panel', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    const w = windowWithQuestions()
    let answered: boolean | null = null
    void ask(w, 'optional').then((allow) => (answered = allow))
    const id = idOf(w.shown())
    vi.setSystemTime(1_010_000)
    w.call('openOverlay', { panel: 'commandbar' })
    w.call('closeOverlay')
    w.call('answerExtensionReviewFromPanel', id, true)
    await Promise.resolve()
    expect(answered).toBeNull()
    expect(idOf(w.shown())).toBe(id)
  })

  it('asked through another window, it is put in the window of the page, which still says when it is on screen', async () => {
    const main = windowWithQuestions()
    const owner = windowWithQuestions()
    main.fake.self['ownerOf'] = () => owner.fake.self
    const shown = vi.fn()
    const answer = main.call<Promise<boolean>>('askExtensionReview', { profileId: 'default', mode: 'optional', extensionId: 'a'.repeat(32), review: {}, pageId: 'page-1', shown })
    expect(main.shown()).toBeNull()
    expect(owner.shown()?.panel).toBe('extreview')
    expect(shown).toHaveBeenCalledTimes(1)
    owner.call('answerExtensionReview', idOf(owner.shown()), false)
    expect(await answer).toBe(false)
  })

  const VPN = 'a'.repeat(32)
  const install = (w: ReturnType<typeof windowWithQuestions>, allowProxy: () => void) => w.call<Promise<boolean>>('askExtensionReview', { profileId: 'default', mode: 'install', extensionId: VPN, review: {}, allowProxy })
  const offerOf = (request: OverlayRequest | null): unknown => (request as { request: { proxy?: unknown } }).request.proxy

  it('hands the proxy over only for a yes with the box ticked, given once the sheet was seen', async () => {
    vi.useFakeTimers({ now: 1_000_000 })
    for (const [allow, ticked, handed] of [[true, true, 1], [true, false, 0], [false, true, 0]] as const) {
      vi.setSystemTime(1_000_000)
      const w = windowWithQuestions()
      const allowProxy = vi.fn()
      const answer = install(w, allowProxy)
      expect(offerOf(w.shown())).toEqual({ heldBy: null })
      const id = idOf(w.shown())
      w.call('answerExtensionReviewFromPanel', id, true, true)
      expect(allowProxy).not.toHaveBeenCalled()
      vi.setSystemTime(1_000_000 + PERMISSION_ARM_MS)
      w.call('answerExtensionReviewFromPanel', id, allow, ticked)
      expect(await answer).toBe(allow)
      expect(allowProxy).toHaveBeenCalledTimes(handed)
    }
  })

  it('offers nothing while another extension drives the proxy of the profile, and takes no yes for it', async () => {
    const w = windowWithQuestions({ default: { proxyPilot: { id: 'b'.repeat(32), name: 'Autre VPN' } } })
    const allowProxy = vi.fn()
    const answer = install(w, allowProxy)
    expect(offerOf(w.shown())).toEqual({ heldBy: 'Autre VPN' })
    w.call('answerExtensionReviewFromPanel', idOf(w.shown()), true, true)
    expect(await answer).toBe(true)
    expect(allowProxy).not.toHaveBeenCalled()
  })

  it('offers it in the window of the page when another window was asked', async () => {
    const main = windowWithQuestions()
    const owner = windowWithQuestions()
    main.fake.self['ownerOf'] = () => owner.fake.self
    void main.call('askExtensionReview', { profileId: 'default', mode: 'install', extensionId: VPN, review: {}, pageId: 'page-1', allowProxy: () => undefined })
    expect(offerOf(owner.shown())).toEqual({ heldBy: null })
  })

  it('is written to the profile the sheet was about, as the switch of the details writes it', () => {
    const source = readFileSync(fileURLToPath(new URL('./browser.ts', import.meta.url)), 'utf8')
    const hook = source.slice(source.indexOf('onExtensionProxyAllowed('))
    expect(hook.slice(0, 220)).toContain("type: 'extension/set-proxy-control', profileId, extensionId, name, allowed: true")
  })

  it('blinks the mark when the proxy fails, and takes the proxy back from an error page', () => {
    const source = readFileSync(fileURLToPath(new URL('./browser.ts', import.meta.url)), 'utf8')
    expect(source.slice(source.indexOf('onProxyFailure(')).slice(0, 120)).toContain('blinkProxyMark(profileId)')
    expect(source.slice(source.indexOf('onProxyStop(')).slice(0, 180)).toContain("type: 'extension/set-proxy-control', profileId, extensionId, allowed: false")
  })

  it('is what the answer of the interface goes through', () => {
    const source = readFileSync(fileURLToPath(new URL('./ipc.ts', import.meta.url)), 'utf8')
    const handler = source.slice(source.indexOf('(Channel.answerExtensionReview,'))
    expect(handler.slice(0, 220)).toContain('browser.answerExtensionReviewFromPanel(id, allow, proxy === true)')
  })
})
