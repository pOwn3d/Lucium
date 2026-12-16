// What the blocker does for the three choices of the cookie banners: what the banner lists cancel, what is hidden, and what the page guard is asked.

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BlockingService, type BlockedRequest, type BlockingSettings } from './service'

let dir: string
let service: BlockingService

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lucium-banners-'))
  // No list is ever installed: the built-in short list answers, as at the first launch.
  service = new BlockingService({ dir, fetch: () => Promise.reject(new Error('offline')), backend: () => Promise.reject(new Error('unused')), catalog: [] })
})
afterEach(() => {
  service.dispose()
  rmSync(dir, { recursive: true, force: true })
})

const settings = (patch: Partial<BlockingSettings> = {}): BlockingSettings => ({ blockAds: false, blockCookieBanners: true, refuseCookieBanners: true, cookieBannerSites: {}, blockCosmetic: true, blockExceptions: [], blockMode: 'standard', ...patch })
const request = (url: string, extra: Partial<BlockedRequest> = {}): BlockedRequest => ({ url, resourceType: 'script', pageUrl: 'https://news.test/', pageId: 'tab-1', ...extra })
const CMP = 'https://cdn.cookielaw.org/sdk.js'
const OTHER = 'https://cdn.sp-prod.net/wrapper.js'

describe('the requests of the consent platforms', () => {
  it('lets through, in « Refuser pour moi », the platforms that can be refused, and no other', () => {
    expect(service.filter(request(CMP), settings())).toBe(false)
    expect(service.filter(request(OTHER), settings())).toBe(true)
    expect(service.filter(request(CMP), settings({ refuseCookieBanners: false }))).toBe(true)
  })

  it('follows the choice of the site', () => {
    expect(service.filter(request(CMP), settings({ cookieBannerSites: { 'news.test': 'hide' } }))).toBe(true)
    expect(service.filter(request(OTHER), settings({ cookieBannerSites: { 'news.test': 'leave' } }))).toBe(false)
    expect(service.filter(request(OTHER), settings({ blockCookieBanners: false, cookieBannerSites: { 'news.test': 'hide' } }))).toBe(true)
  })
})

describe('the page', () => {
  it('asks the guard for what the choice says, and nothing on a site left alone or a page that is a consent form', () => {
    expect(service.bannerTask('https://news.test/', settings(), 'tab-1')).toBe('refuse')
    expect(service.bannerTask('https://news.test/', settings({ refuseCookieBanners: false }), 'tab-1')).toBe('hide')
    expect(service.bannerTask('https://news.test/', settings({ blockCookieBanners: false }), 'tab-1')).toBeNull()
    expect(service.bannerTask('https://news.test/', settings({ blockExceptions: ['news.test'] }), 'tab-1')).toBeNull()
    expect(service.bannerTask('https://consent.google.com/ml', settings(), 'tab-1')).toBeNull()
  })

  it('hides banners unless the choice is to leave them', () => {
    expect(service.cosmeticCss('https://news.test/', settings())).toContain('onetrust')
    expect(service.cosmeticCss('https://news.test/', settings({ cookieBannerSites: { 'news.test': 'leave' } }))).toBe('')
  })
})

describe('« Afficher le bandeau »', () => {
  it('leaves the banner of that page alone and forgets the answer once', () => {
    service.showBanner('tab-1', 'https://news.test/a')
    expect(service.bannerTask('https://news.test/a', settings(), 'tab-1')).toBe('forget')
    expect(service.bannerTask('https://news.test/b', settings(), 'tab-1')).toBeNull()
    expect(service.cosmeticCss('https://news.test/b', settings(), undefined, 'tab-1')).toBe('')
    expect(service.filter(request(OTHER), settings())).toBe(false)
    // Another tab keeps the usual choice.
    expect(service.bannerTask('https://news.test/a', settings(), 'tab-2')).toBe('refuse')
  })

  it('is over once the tab goes to another site', () => {
    service.showBanner('tab-1', 'https://news.test/a')
    service.filter(request('https://shop.test/', { resourceType: 'mainFrame', pageUrl: 'https://shop.test/' }), settings())
    expect(service.bannerTask('https://news.test/a', settings(), 'tab-1')).toBe('refuse')
  })
})
