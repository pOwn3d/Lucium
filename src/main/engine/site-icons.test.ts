// The copies of the icons of sites the interface draws (site-icons.ts): downloaded once, in the profile that shows the icon, behind its blocker,
// bounded in size and in kind, and never for an icon nobody shows. Run against a fake session; the real path (the scheme, the session of the
// profile, what the interface asks) is in the engine check `smokeFavicons`.

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { FAVICON_FILE_MAX } from '@shared/favicon'
import type { SidebarState } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { iconSource, siteIconOwner, type SiteIconOwner } from '@shared/site-icon'
import { SiteIconStore } from './site-icon-store'
import { SiteIconCopies, type SiteIconDeps, type SiteIconLimits } from './site-icons'

const ICON = 'https://journal.example/favicon.png'
const PAGE = 'https://journal.example/article'
const OWNER: SiteIconOwner = { profileId: 'travail', pageUrl: PAGE }

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array<number>(40).fill(7)])
const png = (size: number): Uint8Array => {
  const bytes = new Uint8Array(size)
  bytes.set(PNG.subarray(0, 8))
  return bytes
}

const answer = (bytes: Uint8Array, type = 'image/png', status = 200): Response => new Response(new Uint8Array(bytes), { status, headers: { 'content-type': type } })
/** An answer that says nothing of its length and comes in pieces: the body has to be counted as it is read. */
const streamed = (chunks: Uint8Array[], type = 'image/png'): { response: Response; read: () => number } => {
  let read = 0
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = chunks[read]
      if (next === undefined) return controller.close()
      read++
      controller.enqueue(next)
    }
  })
  return { response: new Response(body, { status: 200, headers: { 'content-type': type } }), read: () => read }
}

interface Asked {
  profileId: string
  url: string
}

function world(options: { askAgain?: () => void; answers?: (url: string) => Response | Promise<Response>; blocked?: (iconUrl: string, pageUrl: string) => boolean; owner?: SiteIconDeps['owner']; limits?: Partial<SiteIconLimits>; disk?: SiteIconDeps['disk'] } = {}) {
  const asked: Asked[] = []
  const warnings: string[] = []
  const credentials: string[] = []
  const cacheOnly: boolean[] = []
  let now = 1_000_000
  const copies = new SiteIconCopies({
    fetch: async (profileId, url, _signal, credential, onlyCache) => {
      cacheOnly.push(onlyCache)
      asked.push({ profileId, url })
      credentials.push(credential)
      return (options.answers ?? (() => answer(PNG)))(url)
    },
    blocked: options.blocked ?? (() => false),
    owner: options.owner ?? (() => null),
    warn: (line) => void warnings.push(line),
    ...(options.askAgain ? { askAgain: options.askAgain } : {}),
    ...(options.disk ? { disk: options.disk } : {}),
    now: () => now,
    ...(options.limits ? { limits: options.limits } : {})
  })
  const get = (icon: string): Promise<Response> => copies.serve(iconSource(icon) as string)
  return { copies, asked, warnings, credentials, cacheOnly, get, later: (ms: number) => void (now += ms) }
}

const bytesOf = async (response: Response): Promise<number[]> => [...new Uint8Array(await response.arrayBuffer())]

describe('the copy of an icon the interface asks for', () => {
  it('is downloaded through the profile of the page that declared it, and served under the type its bytes are', async () => {
    const { copies, asked, get } = world({ answers: () => answer(PNG, 'application/octet-stream') })
    copies.declare(ICON, OWNER)
    const response = await get(ICON)
    expect(response.status).toBe(200)
    expect(asked).toEqual([{ profileId: 'travail', url: ICON }])
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await bytesOf(response)).toEqual([...PNG])
  })

  it('is downloaded once: the rows that ask together share one request, and those that ask later get the copy', async () => {
    const { copies, asked, get } = world()
    copies.declare(ICON, OWNER)
    const together = await Promise.all([get(ICON), get(ICON), get(ICON)])
    expect(together.map((response) => response.status)).toEqual([200, 200, 200])
    expect((await get(ICON)).status).toBe(200)
    expect(asked).toHaveLength(1)
  })

  it('is downloaded for an icon the state names (a tab restored and not loaded yet), in the profile the state gives', async () => {
    const { asked, get } = world({ owner: (iconUrl) => (iconUrl === ICON ? { profileId: 'default', pageUrl: PAGE } : null) })
    expect((await get(ICON)).status).toBe(200)
    expect(asked).toEqual([{ profileId: 'default', url: ICON }])
  })

  it('is not downloaded at all for an icon nobody shows: the interface cannot make the main process ask an address', async () => {
    const { asked, get, copies } = world()
    expect((await get('https://ailleurs.example/pixel.gif?id=42')).status).toBe(404)
    expect(asked).toEqual([])
    // Nothing is remembered of it either: once a page declares it, it is downloaded.
    copies.declare('https://ailleurs.example/pixel.gif?id=42', OWNER)
    expect((await get('https://ailleurs.example/pixel.gif?id=42')).status).toBe(200)
  })

  it('refuses a request that names no icon, without asking anyone', async () => {
    const { copies, asked } = world({ owner: () => OWNER })
    for (const request of ['lucium-icon://site/', 'lucium-icon://site/?u=file%3A%2F%2F%2Fetc%2Fpasswd', 'https://journal.example/favicon.png', 'lucium-icon://site/?u=data%3Aimage%2Fpng%3Bbase64%2CAAAA']) {
      expect((await copies.serve(request)).status, request).toBe(400)
    }
    expect(asked).toEqual([])
  })
})

describe('the blocker of the profile', () => {
  it('is asked first, with the page the icon is shown for, and an icon it stops is not downloaded', async () => {
    const judged: string[][] = []
    const { copies, asked, get } = world({
      blocked: (iconUrl, pageUrl) => {
        judged.push([iconUrl, pageUrl])
        return iconUrl.includes('traqueur')
      }
    })
    copies.declare('https://traqueur.example/p.gif', OWNER)
    copies.declare(ICON, OWNER)
    expect((await get('https://traqueur.example/p.gif')).status).toBe(404)
    expect((await get(ICON)).status).toBe(200)
    expect(judged).toEqual([
      ['https://traqueur.example/p.gif', PAGE],
      [ICON, PAGE]
    ])
    expect(asked).toEqual([{ profileId: 'travail', url: ICON }])
  })

  it('stops the icon when it fails, and the log says so without naming the address', async () => {
    const { copies, asked, warnings, get } = world({
      blocked: () => {
        throw new TypeError('the lists are not loaded')
      }
    })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
    expect(asked).toEqual([])
    expect(warnings).toEqual(['[icons] the blocker failed on an icon, so it is not downloaded (TypeError)'])
  })
})

const redirect = (to: string | null, status = 302): Response => new Response(null, { status, headers: to === null ? {} : { location: to } })

describe('the address an icon is asked at', () => {
  it('is never a host of the local network other than the page itself: nothing is asked', async () => {
    for (const lan of ['http://192.168.1.1/favicon.ico', 'https://10.0.0.5/f.png', 'https://172.16.3.4/f.png', 'https://169.254.1.1/f.png', 'https://127.0.0.1/f.png', 'https://localhost/f.png', 'https://[::1]/f.png']) {
      const { copies, asked, get, warnings } = world()
      copies.declare(lan, OWNER)
      expect((await get(lan)).status, lan).toBe(404)
      expect(asked, lan).toEqual([])
      expect(warnings.join('\n')).not.toContain(lan)
    }
  })

  it('is the host of the page when the page is itself on the local network', async () => {
    const lan = 'http://192.168.1.1/favicon.ico'
    const { copies, asked, get, credentials } = world()
    copies.declare(lan, { profileId: 'travail', pageUrl: 'http://192.168.1.1/admin' })
    expect((await get(lan)).status).toBe(200)
    expect(asked).toHaveLength(1)
    expect(credentials).toEqual(['include'])
  })
})

describe('the cookies of an icon request, and the network', () => {
  it('are not sent for a tab no page of this launch has shown: only the state names its icon', async () => {
    const { get, credentials } = world({ owner: () => OWNER })
    await get(ICON)
    expect(credentials).toEqual(['omit'])
  })

  it('is not used at all for that tab: only the cache of the profile is asked, and no line says a failure when it has nothing', async () => {
    const { copies, get, cacheOnly, warnings } = world({ owner: () => OWNER, answers: () => Promise.reject(new Error('ERR_CACHE_MISS')) })
    expect((await get(ICON)).status).toBe(404)
    expect([cacheOnly, warnings]).toEqual([[true], []])
    copies.declare(ICON, OWNER)
    await get(ICON)
    expect(cacheOnly).toEqual([true, false])
    expect(warnings).toHaveLength(1)
  })

  it('are sent once the page has shown it, and a refusal met without them is not held against the icon', async () => {
    const { copies, get, credentials } = world({ owner: () => OWNER, answers: () => answer(PNG, 'image/png', 401) })
    await get(ICON)
    copies.declare(ICON, OWNER)
    await get(ICON)
    expect(credentials).toEqual(['omit', 'include'])
  })

  it('a page that shows the icon while the request without them runs gets it in that same answer, asked again with them', async () => {
    let declare = (): void => {}
    let refusals = 1
    const { copies, get, credentials } = world({
      owner: () => OWNER,
      answers: () => {
        declare()
        return refusals-- > 0 ? answer(PNG, 'image/png', 401) : answer(PNG)
      }
    })
    declare = () => copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(200)
    expect(credentials).toEqual(['omit', 'include'])
  })

  it('the interface is told to ask again once, and only when it was refused without them', async () => {
    let told = 0
    const { copies, get } = world({ owner: () => OWNER, askAgain: () => void told++, answers: () => answer(PNG, 'image/png', 401) })
    copies.declare('https://journal.example/autre.png', OWNER)
    await get(ICON)
    expect(told).toBe(0)
    copies.declare(ICON, OWNER)
    copies.declare(ICON, OWNER)
    expect(told).toBe(1)
    // A refusal met with the cookies is the site's answer: declaring the icon again asks nothing of the interface.
    await get(ICON)
    copies.declare(ICON, OWNER)
    expect(told).toBe(1)
  })

  it('the interface is still told after data were erased between the refusal and the page', async () => {
    let told = 0
    const { copies, get } = world({ owner: () => OWNER, askAgain: () => void told++, answers: () => answer(PNG, 'image/png', 401) })
    await get(ICON)
    void copies.clear()
    copies.declare(ICON, OWNER)
    expect(told).toBe(1)
  })

  it('go to the host of the page and to no other host, a sub-domain or another port included', async () => {
    for (const [icon, expected] of [
      [ICON, 'include'],
      ['https://static.journal.example/f.png', 'omit'],
      ['https://cdn.example/f.png', 'omit'],
      ['https://journal.example:8443/f.png', 'omit']
    ] as const) {
      const { copies, get, credentials } = world()
      copies.declare(icon, OWNER)
      expect((await get(icon)).status, icon).toBe(200)
      expect(credentials, icon).toEqual([expected])
    }
  })
})

describe('the redirections of an icon', () => {
  const FIRST = 'https://cdn.example/f.png'

  it('are not followed to a host of the local network: the target is never asked, and the log does not name it', async () => {
    const target = 'http://192.168.1.1/admin/logo.png'
    const { copies, asked, get, warnings } = world({ answers: (url) => (url === FIRST ? redirect(target) : answer(PNG)) })
    copies.declare(FIRST, OWNER)
    expect((await get(FIRST)).status).toBe(404)
    expect(asked.map((entry) => entry.url)).toEqual([FIRST])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).not.toContain('192.168')
  })

  it('are followed to a public host, and each hop has its own cookies: the page host keeps them, a third party gets none', async () => {
    const back = 'https://journal.example/real.png'
    const { copies, asked, get, credentials } = world({ answers: (url) => (url === FIRST ? redirect(back) : answer(PNG)) })
    copies.declare(FIRST, OWNER)
    expect((await get(FIRST)).status).toBe(200)
    expect(asked.map((entry) => entry.url)).toEqual([FIRST, back])
    expect(credentials).toEqual(['omit', 'include'])
  })

  it('are followed through a relative Location', async () => {
    const { copies, asked, get } = world({ answers: (url) => (url === ICON ? redirect('/other.png', 301) : answer(PNG)) })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(200)
    expect(asked.map((entry) => entry.url)).toEqual([ICON, 'https://journal.example/other.png'])
  })

  it('stop at the fourth hop: nothing is served and the log says why', async () => {
    const { copies, asked, get, warnings } = world({ answers: (url) => redirect(`${url}x`) })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
    expect(asked).toHaveLength(4)
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('redirects')
  })

  it('are three at most: the third hop still gives the icon', async () => {
    let calls = 0
    const { copies, get } = world({ answers: (url) => (++calls <= 3 ? redirect(`${url}x`) : answer(PNG)) })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(200)
    expect(calls).toBe(4)
  })

  it('are refused without a target', async () => {
    const { copies, get } = world({ answers: () => redirect(null) })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
  })

  it('are judged by the blocker at each hop', async () => {
    const back = 'https://tracker.example/real.png'
    const { copies, asked, get } = world({ answers: (url) => (url === FIRST ? redirect(back) : answer(PNG)), blocked: (iconUrl) => iconUrl === back })
    copies.declare(FIRST, OWNER)
    expect((await get(FIRST)).status).toBe(404)
    expect(asked.map((entry) => entry.url)).toEqual([FIRST])
  })

  it('may not downgrade an https page to an http picture', async () => {
    const { copies, asked, get } = world({ answers: (url) => (url === FIRST ? redirect('http://cdn.example/f.png') : answer(PNG)) })
    copies.declare(FIRST, OWNER)
    expect((await get(FIRST)).status).toBe(404)
    expect(asked).toHaveLength(1)
  })
})

describe('what comes back for an icon', () => {
  it('must be a picture: the error page a site sends with a 200 is not served', async () => {
    const { copies, get } = world({ answers: () => answer(new TextEncoder().encode('<!doctype html><html><body>Introuvable</body></html>'), 'text/html') })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
  })

  it('must be a picture whatever type the site gives it: markup sent as image/png is not served', async () => {
    const { copies, get } = world({ answers: () => answer(new TextEncoder().encode('<script>alert(1)</script>'.padEnd(64, ' ')), 'image/png') })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
  })

  it('must not be contradicted by the type the site gives: a picture sent as a page, or a vector picture sent as text, is not served', async () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7"/></svg>')
    const sent: Record<string, Response> = { 'https://a.example/i': answer(PNG, 'text/html'), 'https://b.example/i': answer(svg, 'text/plain'), 'https://c.example/i': answer(svg, 'image/svg+xml') }
    const { copies, get } = world({ answers: (url) => sent[url]! })
    for (const address of Object.keys(sent)) copies.declare(address, { profileId: 'travail', pageUrl: address })
    expect((await get('https://a.example/i')).status).toBe(404)
    expect((await get('https://b.example/i')).status).toBe(404)
    const vector = await get('https://c.example/i')
    expect(vector.status).toBe(200)
    expect(vector.headers.get('content-type')).toBe('image/svg+xml')
  })

  it('must answer with a success: a 404 or a 500 with a picture in it is not an icon', async () => {
    const { copies, get } = world({ answers: () => answer(PNG, 'image/png', 404) })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
  })

  it('is refused past the size an icon may have, by the length the server declares', async () => {
    let cancelled = false
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled = true
      }
    })
    const { copies, get } = world({ answers: () => new Response(body, { status: 200, headers: { 'content-type': 'image/png', 'content-length': String(FAVICON_FILE_MAX + 1) } }) })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
    // Nothing of the body was read.
    expect(cancelled).toBe(true)
  })

  it('is refused past that size when the server declares no length, and the rest of the body is not read', async () => {
    const chunk = png(100_000)
    const big = streamed([chunk, chunk, chunk, chunk, chunk, chunk])
    const { copies, get } = world({ answers: () => big.response })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
    // 262 144 bytes are passed within the third chunk. A stream holds one chunk ahead of its reader, so the fourth was made; the last two never are.
    expect(big.read()).toBe(4)
  })

  it('is served at exactly the largest size', async () => {
    const { copies, get } = world({ answers: () => answer(png(FAVICON_FILE_MAX)) })
    copies.declare(ICON, OWNER)
    const response = await get(ICON)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-length')).toBe(String(FAVICON_FILE_MAX))
  })

  it('may not be an http picture for an https page, whoever named it', async () => {
    const { copies, asked, get } = world()
    copies.declare('http://journal.example/favicon.png', OWNER)
    expect((await get('http://journal.example/favicon.png')).status).toBe(404)
    expect(asked).toEqual([])
  })
})

describe('an icon that gives nothing', () => {
  it('is left alone for a while, then asked again', async () => {
    let ready = false
    const { copies, asked, get, later } = world({ answers: () => (ready ? answer(PNG) : answer(PNG, 'image/png', 503)), limits: { retryAfterMs: 60_000 } })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
    expect((await get(ICON)).status).toBe(404)
    expect(asked).toHaveLength(1)
    ready = true
    later(59_000)
    expect((await get(ICON)).status).toBe(404)
    later(2000)
    expect((await get(ICON)).status).toBe(200)
    expect(asked).toHaveLength(2)
  })

  it('costs the row its picture when the site cannot be reached, and the log names the kind of failure only', async () => {
    const { copies, warnings, get } = world({
      answers: () => {
        throw new TypeError('net::ERR_NAME_NOT_RESOLVED https://journal.example/favicon.png')
      }
    })
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(404)
    expect(warnings).toEqual(['[icons] an icon could not be downloaded (TypeError)'])
    expect(warnings.join(' ')).not.toContain('journal.example')
  })

  it('is not downloaded when the state cannot be asked who shows it, and the log says so', async () => {
    const { asked, warnings, get } = world({
      owner: () => {
        throw new RangeError('the state is being replaced')
      }
    })
    expect((await get(ICON)).status).toBe(404)
    expect(asked).toEqual([])
    expect(warnings).toEqual(['[icons] the state could not be asked who shows an icon, so it is not downloaded (RangeError)'])
  })
})

describe('the copies kept', () => {
  const icon = (n: number): string => `https://site${n}.example/favicon.png`

  it('are bounded in number: the one asked least lately goes first, and is downloaded again if a row shows it', async () => {
    const { copies, asked, get } = world({ limits: { copies: 2 } })
    for (const n of [1, 2, 3]) copies.declare(icon(n), OWNER)
    await get(icon(1))
    await get(icon(2))
    // The first is asked again: the second is now the oldest.
    await get(icon(1))
    await get(icon(3))
    expect(copies.stats().copies).toBe(2)
    await get(icon(1))
    expect(asked.map((request) => request.url)).toEqual([icon(1), icon(2), icon(3)])
    await get(icon(2))
    expect(asked).toHaveLength(4)
  })

  it('are bounded in bytes', async () => {
    const { copies, get } = world({ answers: () => answer(png(1000)), limits: { bytes: 2500 } })
    for (const n of [1, 2, 3]) copies.declare(icon(n), OWNER)
    for (const n of [1, 2, 3]) await get(icon(n))
    expect(copies.stats()).toMatchObject({ copies: 2, bytes: 2000 })
  })

  it('are all forgotten when data are erased, and a page still on screen asks for its own again with its cookies', async () => {
    const { copies, asked, credentials, get } = world()
    copies.declare(ICON, OWNER)
    await get(ICON)
    void copies.clear()
    expect(copies.stats()).toMatchObject({ copies: 0, bytes: 0, declared: 1, failed: 0 })
    expect((await get(ICON)).status).toBe(200)
    expect(asked).toHaveLength(2)
    expect(credentials).toEqual(['include', 'include'])
  })

  it('a deleted profile is asked nothing more, for a page that had declared an icon either', async () => {
    const { copies, asked, get } = world()
    copies.declare(ICON, OWNER)
    copies.declare('https://journal.example/perso.png', { profileId: 'perso', pageUrl: PAGE })
    void copies.clear('travail', { deleted: true })
    expect((await get(ICON)).status).toBe(404)
    expect((await get('https://journal.example/perso.png')).status).toBe(200)
    expect(asked.map((entry) => entry.profileId)).toEqual(['perso'])
  })

  it('take the bytes a lookup of the application already read, and ask the site nothing more', async () => {
    const { copies, asked, get } = world()
    expect(copies.keep(ICON, PNG, 'image/png')).toBe(true)
    const response = await get(ICON)
    expect(response.status).toBe(200)
    expect(await bytesOf(response)).toEqual([...PNG])
    expect(asked).toEqual([])
    // Not bytes that are no picture, nor an address an icon cannot have.
    expect(copies.keep('https://autre.example/a.png', new TextEncoder().encode('<html>'.padEnd(40, ' ')), 'image/png')).toBe(false)
    expect(copies.keep('file:///tmp/a.png', PNG, 'image/png')).toBe(false)
    expect(copies.stats().copies).toBe(1)
  })

  it('are a copy indeed: the bytes handed over can change afterwards without changing what is served', async () => {
    const { copies, get } = world()
    const handed = new Uint8Array(PNG)
    copies.keep(ICON, handed, 'image/png')
    handed.fill(0)
    expect(await bytesOf(await get(ICON))).toEqual([...PNG])
  })
})

describe('many icons asked at once (a window restored with its tabs)', () => {
  it('are downloaded a few at a time, and all of them in the end', async () => {
    let active = 0
    let most = 0
    const { copies, get } = world({
      limits: { concurrency: 2 },
      answers: async () => {
        active++
        most = Math.max(most, active)
        await new Promise((resolve) => setTimeout(resolve, 2))
        active--
        return answer(PNG)
      }
    })
    const icons = Array.from({ length: 9 }, (_, n) => `https://site${n}.example/favicon.png`)
    for (const address of icons) copies.declare(address, OWNER)
    const statuses = (await Promise.all(icons.map(get))).map((response) => response.status)
    expect(statuses).toEqual(new Array(9).fill(200))
    expect(most).toBe(2)
  })

  it('past the icons that may wait, an icon is not drawn this time and is asked again at the next demand', async () => {
    const gates: Array<() => void> = []
    const { copies, asked, get } = world({ limits: { concurrency: 1, waiting: 1 }, answers: () => new Promise<Response>((resolve) => gates.push(() => resolve(answer(PNG)))) })
    const icons = [0, 1, 2].map((n) => `https://site${n}.example/favicon.png`)
    for (const address of icons) copies.declare(address, OWNER)
    const pending = icons.map(get)
    await new Promise((resolve) => setTimeout(resolve, 0))
    // The third found no place to wait.
    expect((await pending[2]!).status).toBe(404)
    gates.shift()!()
    await new Promise((resolve) => setTimeout(resolve, 0))
    gates.shift()!()
    expect((await Promise.all(pending.slice(0, 2))).map((response) => response.status)).toEqual([200, 200])
    const again = get(icons[2]!)
    await new Promise((resolve) => setTimeout(resolve, 0))
    gates.shift()!()
    expect((await again).status).toBe(200)
    expect(asked).toHaveLength(3)
  })
})

describe('the copies kept from one run to the next', () => {
  const roots: string[] = []
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  })
  const WEEK = 7 * 86_400_000
  /** A run of Lucium over the same folder: its own memory, its own copies. */
  const runs = () => {
    const root = mkdtempSync(join(tmpdir(), 'lucium-site-icons-'))
    roots.push(root)
    const disk = new SiteIconStore({ storageOf: (id) => join(root, id), shown: () => true, warn: () => undefined })
    /** Waits for the writes asked so far. */
    const settled = () => disk.erase('nobody')
    return { disk, settled, run: (options: Parameters<typeof world>[0] = {}) => world({ owner: () => OWNER, disk, ...options }) }
  }

  it('an icon already received is drawn at the next launch for a tab asleep, and nothing is asked', async () => {
    const { run, settled } = runs()
    const first = run()
    first.copies.declare(ICON, OWNER)
    await first.get(ICON)
    await settled()
    const next = run()
    expect(await bytesOf(await next.get(ICON))).toEqual([...PNG])
    // However old it is: only a page that loads is a reason to ask.
    const later = run()
    later.later(10 * WEEK)
    expect((await later.get(ICON)).status).toBe(200)
    expect([next.asked, later.asked]).toEqual([[], []])
  })

  it('is asked again once the copy is old and a page shows it, and the old one is kept when the site does not answer', async () => {
    const { run, settled } = runs()
    const first = run()
    first.copies.declare(ICON, OWNER)
    await first.get(ICON)
    await settled()
    const fresh = run()
    fresh.copies.declare(ICON, OWNER)
    await fresh.get(ICON)
    expect(fresh.asked).toEqual([])
    const old = run({ answers: () => answer(PNG, 'image/png', 500) })
    old.later(WEEK + 1)
    // Drawn while the tab slept, then its page loads.
    await old.get(ICON)
    old.copies.declare(ICON, OWNER)
    expect((await old.get(ICON)).status).toBe(200)
    expect([old.asked.length, old.cacheOnly]).toEqual([1, [false]])
  })

  it('goes with the data of its site or of its profile, and stays with those of another site', async () => {
    const { run, settled } = runs()
    const first = run()
    first.copies.declare(ICON, OWNER)
    await first.get(ICON)
    await settled()
    await first.copies.clear('travail', { goes: (host) => host === 'autre.example' })
    expect((await run({ answers: () => Promise.reject(new Error('no')) }).get(ICON)).status).toBe(200)
    await first.copies.clear('travail', { goes: (host) => host === 'journal.example' })
    expect((await run({ answers: () => Promise.reject(new Error('no')) }).get(ICON)).status).toBe(404)
  })

  it('goes with the history of its page unless the state still shows it there, and a purge leaves the recent ones', async () => {
    const root = mkdtempSync(join(tmpdir(), 'lucium-site-icons-'))
    roots.push(root)
    const disk = new SiteIconStore({ storageOf: (id) => join(root, id), shown: () => true, warn: () => undefined })
    const bytes = PNG
    const icon = (host: string, savedAt = 1000) => ({ address: `https://${host}/i.png`, pageHost: host, savedAt, bytes })
    // Shown on its own page; shown by another page than the one the copy remembers; named by nothing; and recent.
    for (const copy of [icon('shown.example'), { ...icon('cdn.example'), pageHost: 'visited.example' }, icon('closed.example'), icon('recent.example', 5000)]) await disk.write('travail', copy)
    const owner = (url: string): SiteIconOwner | null => {
      if (url === 'https://shown.example/i.png') return { profileId: 'travail', pageUrl: 'https://shown.example/page' }
      return url === 'https://cdn.example/i.png' ? { profileId: 'travail', pageUrl: 'https://kept.example/' } : null
    }
    const left = async (): Promise<boolean[]> => Promise.all(['shown', 'cdn', 'closed', 'recent'].map(async (name) => (await disk.read('travail', `https://${name}.example/i.png`)) !== null))
    const { copies } = world({ disk, owner })
    await copies.forgetHistory('travail', 2000)
    expect(await left()).toEqual([true, true, false, true])
    await copies.forgetHistory('travail')
    expect(await left()).toEqual([true, true, false, false])
    expect((await disk.read('travail', 'https://cdn.example/i.png'))?.pageHost).toBe('kept.example')
  })

  it('stays while anything of the profile shows it, on whatever host, under the host of what shows it', async () => {
    const { disk } = runs()
    const CDN = 'https://cdn.example/i.png'
    const SHOP = 'https://www.shop.example/i.png'
    const OTHER = 'https://other.example/i.png'
    const BOOKMARKED = 'https://read.example/i.png'
    const copy = (address: string, pageHost: string) => ({ address, pageHost, savedAt: 1000, bytes: PNG })
    // A shared CDN icon copied on the second favourite; a favourite whose page redirected to www; an icon only another profile shows, on the same host; a bookmark, which has no profile.
    for (const saved of [copy(CDN, 'two.example'), copy(SHOP, 'www.shop.example'), copy(OTHER, 'other.example'), copy(BOOKMARKED, 'gone.example')]) await disk.write('travail', saved)
    let ids = 0
    const state = createInitialState({ now: 0, newId: () => `id-${++ids}` })
    const favourite = (id: string, url: string, faviconUrl: string, profileId: string) => ({ id, url, title: id, faviconUrl, profileId })
    const shown: SidebarState = {
      ...state,
      favorites: [favourite('one', 'https://one.example/', CDN, 'travail'), favourite('two', 'https://two.example/', CDN, 'travail'), favourite('shop', 'https://shop.example/', SHOP, 'travail'), favourite('other', 'https://other.example/', OTHER, 'perso')],
      bookmarks: [{ id: 'b', url: 'https://read.example/page', title: 'b', faviconUrl: BOOKMARKED, tags: [], addedAt: 0 }]
    }
    const { copies } = world({ disk, owner: (iconUrl, profileId) => siteIconOwner(iconUrl, [shown], profileId) })
    await copies.forgetHistory('travail')
    const hosts = await Promise.all([CDN, SHOP, OTHER, BOOKMARKED].map(async (address) => (await disk.read('travail', address))?.pageHost))
    // The names of two.example and www.shop.example, visited and now forgotten, are no longer in the files.
    expect(hosts).toEqual(['one.example', 'shop.example', undefined, 'read.example'])
    expect((await disk.read('travail', CDN))?.bytes).toEqual(Buffer.from(PNG))
  })

  it('that a download under way at the erasure of the history brings back is not written', async () => {
    const { run, disk, settled } = runs()
    let forget = (): void => {}
    const { copies, get } = run({ answers: () => (forget(), answer(PNG)) })
    forget = () => void copies.forgetHistory('travail')
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(200)
    await settled()
    expect(await disk.read('travail', ICON)).toBeNull()
  })

  it('what the cache or the disk was giving while the data were erased is not kept', async () => {
    const { run, disk, settled } = runs()
    const first = run()
    first.copies.declare(ICON, OWNER)
    await first.get(ICON)
    await settled()
    const reading = run({ answers: () => Promise.reject(new Error('no')) })
    const answered = reading.get(ICON)
    await reading.copies.clear('travail')
    expect((await answered).status).toBe(404)
    let erase = (): void => {}
    const cached = run({ answers: () => (erase(), answer(PNG)) })
    erase = () => void cached.copies.clear('travail')
    expect((await cached.get(ICON)).status).toBe(404)
    await settled()
    expect(await disk.read('travail', ICON)).toBeNull()
  })

  it('a site that answers after the erasure leaves no copy, neither in memory nor on the disk', async () => {
    const { run, disk, settled } = runs()
    let erase = (): void => {}
    const { copies, get } = run({ answers: () => (erase(), answer(PNG)) })
    erase = () => void copies.clear('travail')
    copies.declare(ICON, OWNER)
    expect((await get(ICON)).status).toBe(200)
    await settled()
    expect([copies.stats().copies, await disk.read('travail', ICON)]).toEqual([0, null])
  })

  it('takes the bytes of a lookup once the state names who shows them', async () => {
    const { run, disk, settled } = runs()
    let owner: SiteIconOwner | null = null
    const { copies, get } = run({ owner: () => owner })
    copies.keep(ICON, PNG, 'image/png')
    await settled()
    expect(await disk.read('travail', ICON)).toBeNull()
    owner = OWNER
    await get(ICON)
    await settled()
    expect((await disk.read('travail', ICON))?.pageHost).toBe('journal.example')
  })
})
