// The sheet « … demande un certificat » in the window: when it opens, what « sans redemander » may do, and what an answer must be to count. The real
// methods of the shell run on a stand-in for the window (browser-fake.test-support.ts).

import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CertificateVerdict, OfferedCertificate, RememberedCertificate } from '@shared/client-certificate'
import type { OverlayRequest } from '@shared/ipc'
import { PERMISSION_ARM_MS } from '@shared/permissions'
import { methodsOf, overlayHost, type FakeBrowser } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const { watchClientCertificates } = await import('./certificates')
const shell = methodsOf(Browser.prototype)

const REAL = ['openOverlay', 'closeOverlay', 'setAsideQuestion', 'askClientCertificate', 'putCertificate', 'answerClientCertificate', 'settleCertificate', 'cancelCertificateOf', 'refuseUnanswerable', 'whenOnScreen', 'waitsOffScreen', 'parkOffScreenQuestions', 'adoptPage', 'adoptCertificatesOf', 'keepCertificateQuestion'] as const

const offered = (fingerprint: string): OfferedCertificate => ({ fingerprint, subjectName: `name of ${fingerprint}`, issuerName: 'CA', serialNumber: '1', validStart: 0, validExpiry: 4_000_000_000 })
const CERTIFICATES = [offered('one'), offered('two')]
const SITE = 'intranet.example'

function windowWith(options: { tab?: Record<string, unknown>; kept?: RememberedCertificate[]; isPrivate?: boolean; panel?: boolean } = {}) {
  const fake: FakeBrowser = overlayHost(
    { profiles: {} },
    {
      ownerOf: () => undefined,
      isPrivate: () => options.isPrivate === true,
      hasPermissionPanel: () => options.panel !== false,
      visibleIds: () => ['page-1'],
      offScreenQuestions: new Map(),
      permissionQueue: [],
      authQueue: [],
      certificateQueue: [],
      certificateAnswers: new Map(),
      certificateCounter: 0,
      certificateShown: null,
      dialogQueue: [],
      reviewQueue: [],
      passphraseQueue: [],
      showToast: vi.fn(),
      win: Object.assign(new EventEmitter(), { isDestroyed: () => false, isVisible: () => true, isMinimized: () => false, focus: vi.fn(), contentView: { removeChildView: vi.fn() } }),
      pendingSplit: null,
      ...Object.fromEntries(REAL.map((name) => [name, shell[name]]))
    }
  )
  const state = fake.self['store'] as { get(): Record<string, unknown> }
  const before = state.get()
  const dispatch = vi.fn()
  Object.assign(fake.self, {
    dispatch,
    store: { get: () => ({ ...before, tabs: [{ id: 'page-1', ...options.tab }, { id: 'page-2', url: 'https://intranet.example/' }], clientCertificates: options.kept ?? [] }) }
  })
  const call = <T>(name: string, ...args: unknown[]): T => shell[name]!.call(fake.self, ...args) as T
  const ask = (pageId = 'page-1', signal?: AbortSignal) => call<Promise<CertificateVerdict> | null>('askClientCertificate', pageId, SITE, CERTIFICATES, signal)
  const shown = () => fake.self['overlayRequest'] as Extract<OverlayRequest, { panel: 'clientcert' }> | null
  const answer = (fingerprint: string | null, remember: boolean) => call('answerClientCertificate', shown()!.request.id, fingerprint, remember)
  return { call, ask, shown, answer, dispatch, self: fake.self }
}

const seen = () => vi.advanceTimersByTime(PERMISSION_ARM_MS)

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the certificate sheet', () => {
  it('opens over the tab with the site and the certificates, and gives back the chosen one', async () => {
    const w = windowWith()
    const verdict = w.ask()!
    expect(w.shown()?.panel).toBe('clientcert')
    expect(w.shown()?.request).toMatchObject({ site: SITE, canRemember: true })
    seen()
    w.answer('two', false)
    await expect(verdict).resolves.toEqual({ fingerprint: 'two' })
    expect(w.dispatch).not.toHaveBeenCalled()
  })

  it('keeps the choice only when the box is ticked', async () => {
    const w = windowWith()
    void w.ask()
    seen()
    w.answer('one', true)
    expect(w.dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'client-certificate/remember', site: SITE, fingerprint: 'one', name: 'name of one' })
  })

  it('ignores a « Continuer » that comes before the sheet was seen, but takes a refusal at once', async () => {
    const early = windowWith()
    void early.ask()
    early.answer('one', false)
    expect(early.shown()?.panel).toBe('clientcert')
    const refused = windowWith()
    const verdict = refused.ask()!
    refused.answer(null, false)
    await expect(verdict).resolves.toBe('none')
  })

  it('ignores a certificate that was not offered', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const w = windowWith()
    void w.ask()
    seen()
    w.answer('another', true)
    expect(w.shown()?.panel).toBe('clientcert')
    expect(w.dispatch).not.toHaveBeenCalled()
  })

  it('presents none when the sheet is closed without an answer', async () => {
    const w = windowWith()
    const verdict = w.ask()!
    w.call('closeOverlay')
    await expect(verdict).resolves.toBe('none')
  })

  it('comes back when another panel took its place', async () => {
    const w = windowWith()
    void w.ask()
    w.call('openOverlay', { panel: 'downloads' })
    w.call('closeOverlay')
    expect(w.shown()?.panel).toBe('clientcert')
  })

  it('goes with its page, without a word to the server', async () => {
    const w = windowWith()
    const verdict = w.ask()!
    w.call('cancelCertificateOf', 'page-1')
    await expect(verdict).resolves.toBe('gone')
    expect(w.shown()).toBeNull()
  })

  it('is withdrawn, shown or not, when another page of the site was answered', async () => {
    const w = windowWith()
    const controller = new AbortController()
    const verdict = w.ask('page-1', controller.signal)!
    expect(w.shown()?.panel).toBe('clientcert')
    controller.abort()
    await expect(verdict).resolves.toBe('gone')
    expect(w.shown()).toBeNull()
  })

  it('goes over the page on screen that asks for a site a tab behind it asked for first', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const w = windowWith()
    const host = new EventEmitter()
    watchClientCertificates(host, { ask: (contents, _site, _certificates, signal) => w.ask((contents as { id: string }).id, signal), tell: () => true })
    const session = {}
    const callbacks = ['page-2', 'page-1'].map((id) => {
      const callback = vi.fn()
      host.emit('select-client-certificate', { preventDefault: () => undefined }, { id, session }, `${SITE}:443`, CERTIFICATES, callback)
      return callback
    })
    expect(w.shown()?.panel).toBe('clientcert')
    seen()
    w.answer('two', false)
    await vi.advanceTimersByTimeAsync(0)
    for (const callback of callbacks) expect(callback).toHaveBeenCalledExactlyOnceWith(CERTIFICATES[1])
    expect(w.shown()).toBeNull()
  })

  // The tab goes to another window with its page: the request it made is still waiting for its answer.
  it('goes with its tab to the window the page is taken to, and is answered there', async () => {
    const { pageRelays } = await import('./browser-base')
    const page = { moveToWindow: () => true, watchKeys: () => undefined }
    pageRelays.set(page as never, () => undefined)
    const from = windowWith()
    const to = windowWith()
    Object.assign(from.self, { pages: new Map([['page-1', page]]), creating: new Set(), fullscreenTab: null, engine: 'the engine', pageSession: new Map([['page-1', 'profile:default']]), runtime: { tabs: {} }, dropPageState: (id: string) => from.call('cancelCertificateOf', id) })
    Object.assign(to.self, {
      store: { root: () => ({ get: () => ({ tabs: [{ id: 'page-1', spaceId: 's', url: 'https://intranet.example/' }] }) }), get: (to.self['store'] as { get(): unknown }).get },
      pages: new Map(),
      pageSession: new Map(),
      creating: new Set(),
      engine: 'the engine',
      sessionKeyOf: () => 'profile:default',
      leader: {},
      options: { windowId: 2 },
      runtime: { tabs: {} },
      idleSince: new Map(),
      mediaPlayers: [],
      pageEvents: () => ({}),
      guardPage: () => undefined,
      internalPages: { reconcile: () => undefined }
    })
    Object.assign(from.self, { committed: new Set(), frozen: new Set(), autoFrozen: new Set(), colorUnread: new Set(), privatePages: new Set(), mediaPlayers: [], ...Object.fromEntries(['pageContainer', 'pageAutoplay', 'siteMute', 'autoplayRebuiltAt', 'volatileZoom'].map((name) => [name, new Map()])) })
    const verdict = from.ask()!
    expect(to.call('adoptPage', from.self, 'page-1')).toBe(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(from.shown()).toBeNull()
    expect(to.shown()?.request.site).toBe(SITE)
    seen()
    to.answer('two', false)
    await expect(verdict).resolves.toEqual({ fingerprint: 'two' })
  })

  it('is not shown for a page that has no panel', () => {
    expect(windowWith({ panel: false }).ask()).toBeNull()
  })
})

describe('« sans redemander »', () => {
  const kept = [{ site: SITE, fingerprint: 'two', name: 'name of two' }]

  it('answers without a sheet with the kept certificate', async () => {
    const w = windowWith({ kept })
    await expect(w.ask()).resolves.toEqual({ fingerprint: 'two' })
    expect(w.shown()).toBeNull()
  })

  it.each([
    ['a private tab', { tab: { private: true } }],
    ['a private window', { isPrivate: true }],
    ['a container', { tab: { container: 'c1' } }]
  ])('uses nothing kept and offers no box in %s', (_name, options) => {
    const w = windowWith({ ...options, kept })
    void w.ask()
    expect(w.shown()?.request.canRemember).toBe(false)
    seen()
    w.answer('one', true)
    expect(w.dispatch).not.toHaveBeenCalled()
  })
})
