// The copies of the icons of sites, in the engine: which session an icon is asked with and what goes with the request, what the blocker of the
// pages says of it, what the copies are given, and the session that serves them. The methods run on stand-ins of the engine. The rules of the
// copies themselves: site-icons.test.ts. The same in a real Electron: `smokeFavicons`.

import { describe, expect, it, vi } from 'vitest'
import { ICON_SCHEME, iconSource, type SiteIconOwner } from '@shared/site-icon'
import { standIn } from '../stand-in.test-support'

const handled: Array<{ scheme: string; handler: (request: { url: string }) => unknown }> = []
vi.mock('electron', async () =>
  (await import('./electron-page.test-support')).electronStub({
    session: { defaultSession: { protocol: { handle: (scheme: string, handler: (request: { url: string }) => unknown) => void handled.push({ scheme, handler }) } } },
    app: { getPath: () => '/nowhere' }
  })
)
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const { EphemeralScope } = await import('./ephemeral-scope')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>
const scopeMethods = EphemeralScope.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const ICON = 'https://journal.example/favicon.png'
const PAGE = 'https://journal.example/article'

describe('the request of an icon', () => {
  function profiles() {
    const asked: Array<{ profileId: string; url: string; init: Record<string, unknown> }> = []
    const made: string[] = []
    const engine = standIn('engine', {
      ensureProfile: (profileId: string) => {
        made.push(profileId)
        return { session: { fetch: async (url: string, init: Record<string, unknown>) => (asked.push({ profileId, url, init }), new Response(null, { status: 204 })) } }
      }
    })
    return { engine, asked, made }
  }

  it('goes through the session of the profile that shows the icon, with its cookies and without a Referer', async () => {
    const { engine, asked } = profiles()
    const signal = AbortSignal.timeout(1000)
    await methods['fetchSiteIcon']!.call(engine, 'travail', ICON, signal, 'include', false)
    expect(asked).toHaveLength(1)
    expect(asked[0]).toMatchObject({ profileId: 'travail', url: ICON })
    expect(asked[0]!.init).toMatchObject({ credentials: 'include', redirect: 'manual', referrerPolicy: 'no-referrer', signal })
    expect(asked[0]!.init).not.toHaveProperty('cache')
  })

  it('carries no cookie when the copies say so, and never follows a redirection by itself', async () => {
    const { engine, asked } = profiles()
    await methods['fetchSiteIcon']!.call(engine, 'travail', ICON, AbortSignal.timeout(1000), 'omit', false)
    expect(asked[0]!.init).toMatchObject({ credentials: 'omit', redirect: 'manual' })
  })

  it('stays in the cache of the session when the copies say so, in a form a `Request` accepts', async () => {
    const { engine, asked } = profiles()
    await methods['fetchSiteIcon']!.call(engine, 'travail', ICON, AbortSignal.timeout(1000), 'omit', true)
    const { signal: _signal, ...init } = asked[0]!.init
    expect(new Request(ICON, init as RequestInit).cache).toBe('only-if-cached')
  })

  it('is refused for a profile whose name could not be one: no session is made for it', async () => {
    const { engine, asked, made } = profiles()
    for (const odd of ['../../Library', 'persist:autre', '', 'a'.repeat(33)]) {
      await expect(methods['fetchSiteIcon']!.call(engine, odd, ICON, AbortSignal.timeout(1000), 'include'), odd).rejects.toThrow('unknown profile')
    }
    expect(made).toEqual([])
    expect(asked).toEqual([])
  })
})

describe('the blocker of the pages, asked about an icon', () => {
  const blocked = (requestBlocker: unknown): boolean => methods['siteIconBlocked']!.call(standIn('engine', { requestBlocker }), ICON, PAGE) as boolean

  it('judges it as a picture the page that shows it would load', () => {
    const blocker = vi.fn(() => false)
    expect(blocked(blocker)).toBe(false)
    expect(blocker.mock.calls).toEqual([[{ url: ICON, resourceType: 'image', pageUrl: PAGE, pageId: null, documentUrl: PAGE, method: 'GET' }]])
  })

  it('stops it when the blocker cancels it, and when it would send it to a stand-in', () => {
    expect(blocked(() => true)).toBe(true)
    expect(blocked(() => ({ redirect: 'lucium-stand-in://x/1x1.gif' }))).toBe(true)
  })

  it('lets it through while no blocker is set', () => {
    expect(blocked(null)).toBe(false)
  })
})

describe('what the copies are given of the engine', () => {
  type Deps = { fetch(profileId: string, url: string, signal: AbortSignal, credentials: 'include' | 'omit', cacheOnly: boolean): unknown; blocked(iconUrl: string, pageUrl: string): boolean; owner(iconUrl: string, profileId?: string): SiteIconOwner | null }

  it('is the session of the profile, the blocker of the pages, and what the shell says of the state', () => {
    const calls: unknown[][] = []
    const engine = standIn('engine', {
      fetchSiteIcon: (...args: unknown[]) => (calls.push(['fetch', ...args]), 'answer'),
      siteIconBlocked: (...args: unknown[]) => (calls.push(['blocked', ...args]), true),
      siteIconOwners: null as ((iconUrl: string) => SiteIconOwner | null) | null
    })
    const deps = methods['siteIconDeps']!.call(engine) as Deps
    const signal = AbortSignal.timeout(1000)
    expect(deps.fetch('travail', ICON, signal, 'omit', true)).toBe('answer')
    expect(deps.blocked(ICON, PAGE)).toBe(true)
    expect(calls).toEqual([
      ['fetch', 'travail', ICON, signal, 'omit', true],
      ['blocked', ICON, PAGE]
    ])
    // Until the shell says who shows an icon, nobody does.
    expect(deps.owner(ICON)).toBeNull()
    methods['setSiteIconOwners']!.call(engine, (iconUrl: string, profileId = 'travail') => (iconUrl === ICON ? { profileId, pageUrl: PAGE } : null))
    // The erasure of a history asks inside one profile.
    expect(deps.owner(ICON, 'perso')).toEqual({ profileId: 'perso', pageUrl: PAGE })
    expect(deps.owner(ICON)).toEqual({ profileId: 'travail', pageUrl: PAGE })
    expect(deps.owner('https://ailleurs.example/a.png')).toBeNull()
    methods['setSiteIconOwners']!.call(engine, null)
    expect(deps.owner(ICON)).toBeNull()
  })

  it('tells every window that listens, with the number of times so far, and none that stopped', () => {
    const engine = standIn('engine', { siteIconRetries: 0, siteIconListeners: new Set() })
    const deps = methods['siteIconDeps']!.call(engine) as { askAgain(): void }
    const first: number[] = []
    const second: number[] = []
    const stop = methods['onSiteIconsAgain']!.call(engine, (count: number) => void first.push(count)) as () => void
    methods['onSiteIconsAgain']!.call(engine, (count: number) => void second.push(count))
    deps.askAgain()
    stop()
    deps.askAgain()
    expect(first).toEqual([1])
    expect(second).toEqual([1, 2])
  })

  it('takes the bytes a lookup already read as the copy of the icon', () => {
    const kept: unknown[][] = []
    const engine = standIn('engine', { siteIcons: { keep: (...args: unknown[]) => (kept.push(args), true) } })
    const bytes = Uint8Array.from([1, 2, 3])
    expect(methods['keepSiteIcon']!.call(engine, ICON, bytes, 'image/png')).toBe(true)
    expect(kept).toEqual([[ICON, bytes, 'image/png']])
  })
})

describe('the copies of the icons when history is forgotten', () => {
  it('are asked of the engine, with the limit of the purge', async () => {
    const asked: unknown[][] = []
    const engine = standIn('engine', { siteIcons: { forgetHistory: async (...args: unknown[]) => void asked.push(args) } })
    await (methods['forgetSiteIcons']!.call(engine, 'travail', 2000) as Promise<void>)
    expect(asked).toEqual([['travail', 2000]])
  })
})

describe('the scheme of the copies', () => {
  it('is served in the session of the interface, from the copies of the engine, by the address of the request', async () => {
    handled.length = 0
    const served: string[] = []
    const engine = standIn('engine', { siteIcons: { serve: async (request: string) => (served.push(request), new Response(null, { status: 404 })) } })
    methods['serveSiteIcons']!.call(engine)
    expect(handled.map((entry) => entry.scheme)).toEqual([ICON_SCHEME])
    const request = iconSource(ICON) as string
    const answer = (await handled[0]!.handler({ url: request })) as Response
    expect(served).toEqual([request])
    expect(answer.status).toBe(404)
  })
})

describe('a private context', () => {
  // A stand-in with nothing in it: whatever the methods touched of the scope or of the engine behind it would throw.
  it('says who shows no icon, and keeps no bytes: nothing of it reaches the copies of the engine', () => {
    const scope = standIn('scope', {})
    expect(scopeMethods['setSiteIconOwners']!.call(scope, () => ({ profileId: 'default', pageUrl: PAGE }))).toBeUndefined()
    expect(scopeMethods['keepSiteIcon']!.call(scope, ICON, Uint8Array.from([1]), 'image/png')).toBe(false)
    expect(scopeMethods['forgetSiteIcons']!.call(scope, 'default')).toBeInstanceOf(Promise)
  })
})
