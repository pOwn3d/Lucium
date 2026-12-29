// The place where the address is read (the toolbar, the pill of the sidebar when the toolbar is away, the header of the mini window) says whose page it is.
// Three rules, drawn with the real components, no window: the title, which the page writes, never stands there; a host too long for the room gives way by
// its subdomains and keeps its registrable domain; and a page that came without encryption is said « Non sécurisé » in words.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { RuntimeState, SidebarState, TabItem } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => new Proxy({}, { get: () => () => undefined }), useSnapshot: () => holder.snapshot }))

import { HostText } from './HostText'
import { Sidebar } from './Sidebar'
import { Toolbar } from './Toolbar'

const runtime: RuntimeState = { tabs: {}, canGoBack: false, canGoForward: false }
const FORGED = 'accounts.example.com'
const LONG = 'https://accounts.example.com.session-check.evil.example/login'

const tabOn = (url: string, title = 'Page'): TabItem => ({ id: 't', spaceId: 's', url, title, pinned: false, createdAt: 1, lastActiveAt: 2 })
const bar = (tab: TabItem, fullUrl = false, zoomMark?: string): string => renderToStaticMarkup(createElement(Toolbar, { space: { profileId: 'default' } as never, current: tab, runtime, sidebarVisible: true, fullUrl, draggable: false, ...(zoomMark ? { zoomMark } : {}) }))
/** The button of the address in the toolbar: its name and what it draws. */
const addressOf = (markup: string): string => /<button class="tb-url"[\s\S]*?<\/button>/.exec(markup)?.[0] ?? ''

function pill(url: string, title: string): string {
  const ctx = { now: 1, newId: (() => { let n = 0; return () => `id${++n}` })() }
  let state: SidebarState = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url, spaceId: state.spaces[0]!.id }, ctx)
  state = { ...state, tabs: state.tabs.map((tab) => ({ ...tab, title })) }
  state = reduce(state, { type: 'settings/update', patch: { showToolbar: false } }, ctx)
  const snapshot = { state, runtime, engine: {}, extensions: [], downloads: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false } as unknown as UiSnapshot
  return /<button class="url-pill"[\s\S]*?<\/button>/.exec(renderToStaticMarkup(createElement(Sidebar, { snapshot, space: state.spaces[0]! })))?.[0] ?? ''
}

beforeEach(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, lucium: {} })
  vi.stubGlobal('location', { hash: '' })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

describe('the place of the address', () => {
  it('never shows the title of a page that has no host: it shows what the address says', () => {
    for (const [url, shown] of [['about:blank', 'about:blank'], ['file:///Users/moi/page.html', t('url.fichier-name', { name: 'page.html' })], ['data:text/html,x', 'data:']] as const) {
      const address = addressOf(bar(tabOn(url, FORGED)))
      expect(address, url).not.toContain(FORGED)
      expect(address, url).toContain(`<span class="tb-host">${shown}</span>`)
      expect(address, url).toContain(`aria-label="${t('toolbar.modify-address', { host: shown })}"`)
      // The reducer opens no tab on a `data:` address: the pill is read for the two others.
      if (url.startsWith('data:')) continue
      const inPill = pill(url, FORGED)
      expect(inPill, url).not.toContain(FORGED)
      expect(inPill, url).toContain(`>${shown}</button>`)
    }
  })

  // The chef's request (LUC-1118): the field has the whole room of the bar, with a path or with a host alone.
  it('never bounds the width of the field, in the stylesheet', () => {
    const sheet = readFileSync(new URL('./toolbar.css', import.meta.url), 'utf8')
    const rules = sheet.match(/[^{}]*\.tb-address(?:-inner)?(?![-\w])[^{}]*\{[^}]*\}/g) ?? []
    expect(rules.length).toBeGreaterThan(1)
    for (const rule of rules) if (!/ \.tb-/.test(rule.split('{')[0]!)) expect(rule.split('{')[1]).not.toContain('max-width')
  })

  it('draws a long host in two parts, the registrable domain in the one that does not give way', () => {
    const split = '<span class="host-sub">accounts.example.com.session-check.</span><span class="host-domain">evil.example</span>'
    expect(addressOf(bar(tabOn(LONG)))).toContain(`<span class="host-split tb-host">${split}</span>`)
    expect(addressOf(bar(tabOn(LONG), true))).toContain(`<span class="host-split tb-host">${split}</span><span class="tb-rest">/login</span>`)
    expect(pill(LONG, 'Page')).toContain(`<span class="host-split">${split}</span>`)
    expect(renderToStaticMarkup(createElement(HostText, { host: 'exemple.fr', className: 'la-host' }))).toBe('<span class="host-split la-host"><span class="host-domain">exemple.fr</span></span>')
  })

  it('lets the subdomains shrink and never the domain, in the stylesheet', () => {
    const sheet = readFileSync(new URL('./host-text.css', import.meta.url), 'utf8')
    expect(sheet).toMatch(/\.host-sub \{[^}]*flex: 0 1 auto;[^}]*text-overflow: ellipsis/)
    expect(sheet).toMatch(/\.host-domain \{[^}]*flex: none;/)
  })

  it('keeps the host in the header of the mini window at every width, and takes it from the address alone', () => {
    const sheet = readFileSync(new URL('./little.css', import.meta.url), 'utf8')
    for (const rule of sheet.match(/@container la[^{]*\{[^}]*\{[^}]*\}/g) ?? []) expect(rule).not.toMatch(/\.la-host[^{]*\{[^}]*display: none/)
    const source = readFileSync(new URL('./littlearc.tsx', import.meta.url), 'utf8')
    expect(source).toContain('const host = state ? webHost || addressLabel(state.url) : \'\'')
    expect(source).toContain('<HostText host={webHost} className="la-host" />')
    expect(source).not.toMatch(/hostOf\(state\.url\) \|\| state\.title/)
  })

  // The chef's request (LUC-1133): the shield is the last thing of the field. The warning of a page that is not secure stays before the address.
  it('ends the field with the shield, after the zoom and the copy button, and starts it with the warning of a page that is not secure', () => {
    const SITE = 'class="tb-button tb-control"'
    const https = bar(tabOn('https://exemple.fr/'), false, '125 %')
    expect(https).not.toContain('tb-conn')
    expect(https.split(SITE)).toHaveLength(2)
    // The zoom is in the field, before the copy button, and no more in the group of the buttons after the field.
    expect(https.indexOf('class="tb-zoom"')).toBeGreaterThan(https.indexOf('class="tb-url"'))
    expect(https.indexOf('class="tb-zoom"')).toBeLessThan(https.indexOf('class="tb-link"'))
    expect(https.indexOf(SITE)).toBeGreaterThan(https.indexOf('class="tb-link"'))
    expect(https.indexOf(SITE)).toBeLessThan(https.indexOf('class="tb-right"'))
    const http = bar(tabOn('http://nas.local/'))
    expect(http).toContain('<span class="tb-conn warning" aria-hidden="true">')
    expect(http.split(SITE)).toHaveLength(2)
    expect(http.indexOf(SITE)).toBeLessThan(http.indexOf('class="tb-url"'))
    for (const url of ['about:blank', 'file:///Users/moi/page.html', 'http://localhost:3000/']) expect(bar(tabOn(url)), url).not.toContain('tb-conn')
  })

  // A private page in a narrow field has no room for the mask, the zoom and the shield: the zoom gives way (⌘0 and the menu keep it). Measured: they need 129 px.
  it('takes the mark of the zoom out of a narrow field before the shield can be pushed out of it, in the stylesheet', () => {
    const sheet = readFileSync(new URL('./toolbar.css', import.meta.url), 'utf8')
    expect(sheet).toMatch(/@container address \(max-width: 140px\) \{\s*html\.private \.tb-address-inner \.tb-zoom, \.tb-address-inner:has\(\.tb-chip\.on\) \.tb-zoom \{ display: none; \}\s*\}/)
    // Without the mask the zoom stays, down to the width where it no longer fits either.
    expect(sheet).toMatch(/@container address \(max-width: 100px\) \{\s*\.tb-address-inner \.tb-zoom \{ display: none; \}\s*\}/)
    // Narrower still (the menu button of Windows and Linux takes its room), the mask and the shield do not fit: the mask leaves the eye, not the screen reader.
    expect(sheet).toMatch(/@container address \(max-width: 80px\) \{\s*\.tb-address-inner \.tb-chip \{ position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset\(50%\); \}\s*\}/)
  })

  it('says « Non sécurisé » in words in the toolbar for a page that came over http, and for no other', () => {
    const chip = `<span class="tb-insecure" title="${t('toolbar.connexion-http-sans-chiffrement')}">${t('toolbar.non-securise')}</span>`
    for (const url of ['http://exemple.fr/', 'HTTP://EXEMPLE.FR/', 'view-source:http://exemple.fr/']) expect(bar(tabOn(url)), url).toContain(chip)
    for (const url of ['https://exemple.fr/', 'file:///Users/moi/page.html', 'about:blank']) expect(bar(tabOn(url)), url).not.toContain('tb-insecure')
    // A page this very machine serves in plain http crosses no network: the words in red above every page being built would cry wolf.
    for (const url of ['http://localhost:3000/', 'http://127.0.0.1:8080/a', 'http://[::1]:5173/', 'http://app.localhost/']) expect(bar(tabOn(url)), url).not.toContain('tb-insecure')
    // The local network is a network: a page of another machine of it is said.
    for (const url of ['http://192.168.1.20/', 'http://nas.local/', 'http://localhost.evil.example/']) expect(bar(tabOn(url)), url).toContain(chip)
  })
})
