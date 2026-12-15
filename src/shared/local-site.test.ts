import { describe, expect, it } from 'vitest'
import strip from '../renderer/local-site.css?raw'
import { isDeveloperUrl } from './developer-mode'
import { isLocalSiteAction, isLocalSiteUrl, localStripAddress, localStripPresent, localStripShown, LOCAL_STRIP_GAP, LOCAL_STRIP_HEIGHT, stageAboveStrip } from './local-site'

describe('a local site', () => {
  it.each([
    'http://localhost/',
    'http://localhost:3000/app?x=1',
    'https://LOCALHOST:8443/',
    'http://localhost./',
    'http://127.0.0.1:5173/',
    'http://[::1]:8080/',
    'http://printer.local/',
    'https://shop.test:4430/cart',
    'http://api.shop.test/'
  ])('is %s', (url) => {
    expect(isLocalSiteUrl(url)).toBe(true)
  })

  it.each([
    'http://localhost.exemple.com/',
    'http://notlocalhost/',
    'http://localhost@exemple.com/',
    'http://exemple.com/localhost',
    'http://exemple.com/?u=http://localhost',
    'http://127.0.0.1.exemple.com/',
    'http://shop.local.exemple.com/',
    'http://shop.testing/',
    'http://mylocal/',
    'http://test/',
    'http://192.168.1.10/',
    'http://[::2]/',
    'file:///Users/x/index.html',
    'ws://localhost:3000/',
    'lucium://settings',
    'about:blank',
    'not an address'
  ])('is not %s', (url) => {
    expect(isLocalSiteUrl(url)).toBe(false)
  })
})

describe('the strip of a local site', () => {
  const shown = (url: string | null | undefined, developerHosts: string[] = [], enabled = true) => localStripShown({ enabled, url, developerHosts })

  it('shows on a local site and on a site added by hand, port and subdomains included', () => {
    expect(shown('http://localhost:3000/')).toBe(true)
    expect(shown('https://preprod.example.com/', ['example.com'])).toBe(true)
  })

  it('does not show elsewhere, nor on a page that is not a web page', () => {
    expect(shown('https://example.com/')).toBe(false)
    expect(shown('https://example.com.evil.org/', ['example.com'])).toBe(false)
    expect(shown('file:///tmp/a.html', ['localhost'])).toBe(false)
    expect(shown(null)).toBe(false)
    expect(shown(undefined)).toBe(false)
  })

  it('never shows once switched off', () => {
    expect(shown('http://localhost/', ['localhost'], false)).toBe(false)
  })

  it('adds nothing to the sites whose invalid certificate goes through: only a site added by hand is one', () => {
    for (const url of ['https://localhost/', 'https://127.0.0.1/', 'https://nas.local/', 'https://shop.test/']) {
      expect(shown(url), url).toBe(true)
      expect(isDeveloperUrl(url, []), url).toBe(false)
    }
  })

  it('is on screen for a tab on its own only: none in a split view, a floating video or a call mini window', () => {
    const tab = { id: 'a', url: 'http://localhost:3000/' }
    const settings = { localSiteStrip: true, developerHosts: [] }
    const present = (over: Partial<Parameters<typeof localStripPresent>[0]> = {}) => localStripPresent({ settings, splits: [], tab, runtime: undefined, ...over })
    expect(present()).toBe(true)
    expect(present({ splits: [{ tabIds: ['b', 'c'] }] })).toBe(true)
    expect(present({ splits: [{ tabIds: ['b', 'a'] }] })).toBe(false)
    expect(present({ runtime: { floating: true } })).toBe(false)
    expect(present({ runtime: { callOut: { onTop: false } } })).toBe(false)
    expect(present({ settings: { ...settings, localSiteStrip: false } })).toBe(false)
  })

  it('writes the whole address with its port, without the name and password before the host', () => {
    expect(localStripAddress('http://localhost:3000/a?b=1#c')).toBe('http://localhost:3000/a?b=1#c')
    expect(localStripAddress('http://admin:hunter2@localhost:3000/a')).toBe('http://localhost:3000/a')
    expect(localStripAddress('http://admin@localhost/')).toBe('http://localhost/')
  })

  it('takes its room off the foot of the page card, more when the interface is zoomed, never below nothing', () => {
    const stage = { x: 10, y: 40, width: 800, height: 600 }
    expect(stageAboveStrip(stage, 1)).toEqual({ ...stage, height: 600 - LOCAL_STRIP_HEIGHT - LOCAL_STRIP_GAP })
    expect(stageAboveStrip(stage, 2).height).toBe(600 - 2 * (LOCAL_STRIP_HEIGHT + LOCAL_STRIP_GAP))
    expect(stageAboveStrip({ height: 10 }, 1).height).toBe(0)
  })

  it('is 28 px tall (design handoff § 18.7): the stylesheet and the room the shell keeps say the same', () => {
    expect(LOCAL_STRIP_HEIGHT).toBe(28)
    expect(strip).toMatch(/\.local-strip \{[^}]*height: 28px/)
  })

  it('knows its four actions and no other', () => {
    for (const action of ['dev-tools', 'reload', 'clear-data', 'copy-address']) expect(isLocalSiteAction(action)).toBe(true)
    for (const other of ['open', '', 1, null, undefined, {}]) expect(isLocalSiteAction(other)).toBe(false)
  })
})
