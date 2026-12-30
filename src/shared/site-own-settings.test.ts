import { describe, expect, it } from 'vitest'
import { createInitialState, reduce } from './sidebar'
import { interfaceMayDispatch } from './ipc-policy'
import { stateCopyAfterErasing } from './session-backups'
import { sitesToClearOnClose, sitesToClearOnQuit } from './site-clear'
import { SITE_OWN_TABLES, countSiteSettings, settingsOfAllBut, settingsOfSite, withoutSiteSettings } from './site-own-settings'
import type { SidebarState } from './model'

const ctx = { now: 1, newId: () => 'id' }

/** A state where `a.example`, one of its subdomains and `b.example` each have an entry of every kind. */
function withChoices(): SidebarState {
  const base = createInitialState(ctx)
  const table = <T,>(value: T): Record<string, T> => ({ 'a.example': value, 'mail.a.example': value, 'b.example': value })
  return {
    ...base,
    settings: { ...base.settings, siteZoom: table(1.5), siteAutoplay: table('block'), siteLanguage: table('de'), siteReadableMode: table('dark'), cookieBannerSites: table('leave'), blockModeSites: table('off') } as unknown as SidebarState['settings'],
    sitePermissions: { '*': { notifications: 'deny' }, 'https://a.example': { camera: 'allow', geolocation: 'deny' }, 'https://mail.a.example': { camera: 'allow' }, 'https://b.example': { camera: 'deny' } },
    siteVisits: { 'https://a.example': 5, 'https://b.example': 6 }
  }
}
const hostsLeft = (state: SidebarState): string[][] => SITE_OWN_TABLES.map((key) => Object.keys(state.settings[key]))

describe('the settings of one site', () => {
  it('leave every table, the permissions and the days of visit, and nothing of another site moves', () => {
    const before = withChoices()
    const after = reduce(before, { type: 'site/forget-settings', host: 'a.example' }, ctx)
    for (const hosts of hostsLeft(after)) expect(hosts).toEqual(['mail.a.example', 'b.example'])
    expect(after.sitePermissions).toEqual({ '*': { notifications: 'deny' }, 'https://mail.a.example': { camera: 'allow' }, 'https://b.example': { camera: 'deny' } })
    expect(after.siteVisits).toEqual({ 'https://b.example': 6 })
    // All the rest is the same: only the tables of sites were rewritten.
    for (const key of Object.keys(before.settings) as Array<keyof typeof before.settings>) if (!(SITE_OWN_TABLES as readonly string[]).includes(key)) expect(after.settings[key]).toBe(before.settings[key])
  })

  it('take the subdomains when they were asked for', () => {
    const after = reduce(withChoices(), { type: 'site/forget-settings', host: 'a.example', subdomains: true }, ctx)
    for (const hosts of hostsLeft(after)) expect(hosts).toEqual(['b.example'])
    expect(Object.keys(after.sitePermissions)).toEqual(['*', 'https://b.example'])
  })

  it('are found from the address of the page, whose « www. » and port the tables do not keep', () => {
    expect(hostsLeft(reduce(withChoices(), { type: 'site/forget-settings', host: 'www.a.example' }, ctx))[0]).toEqual(['mail.a.example', 'b.example'])
    const local = withoutSiteSettings({ settings: { siteZoom: { localhost: 2 } }, sitePermissions: { 'http://localhost:3000': { camera: 'allow' }, 'http://localhost:4000': { camera: 'allow' } } }, settingsOfSite('localhost:3000', false))
    expect(local).toEqual({ settings: { siteZoom: {} }, sitePermissions: { 'http://localhost:4000': { camera: 'allow' } } })
  })

  it('are never confused with a name that only ends the same', () => {
    expect(settingsOfSite('a.example', true).table('nota.example')).toBe(false)
    expect(settingsOfSite('a.example', true).origin('https://nota.example')).toBe(false)
  })

  it('leave the very same state when there was none, and the interface cannot ask for it', () => {
    const state = withChoices()
    expect(reduce(state, { type: 'site/forget-settings', host: 'c.example' }, ctx)).toBe(state)
    expect(interfaceMayDispatch({ type: 'site/forget-settings', host: 'a.example' }, { profiles: [], retiredProfileIds: [] } as never)).toBe(false)
  })
})

describe('the settings of every site', () => {
  it('go but for the spared sites, their subdomains and the answers given for all sites', () => {
    const after = reduce(withChoices(), { type: 'site/forget-settings', keepHosts: ['a.example'] }, ctx)
    for (const hosts of hostsLeft(after)) expect(hosts).toEqual(['a.example', 'mail.a.example'])
    expect(Object.keys(after.sitePermissions)).toEqual(['*', 'https://a.example', 'https://mail.a.example'])
    expect(after.siteVisits).toEqual({ 'https://a.example': 5 })
  })

  it('are counted by choice and by site, the permissions with the tables', () => {
    expect(countSiteSettings(withChoices(), settingsOfSite('a.example', false))).toEqual({ choices: 8, sites: 1 })
    expect(countSiteSettings(withChoices(), settingsOfAllBut([]))).toEqual({ choices: 22, sites: 3 })
    expect(countSiteSettings(withChoices(), settingsOfAllBut(['a.example'])).sites).toBe(1)
    expect(countSiteSettings({ settings: 3, sitePermissions: [] }, settingsOfAllBut([]))).toEqual({ choices: 0, sites: 0 })
  })

  it('leave a copy of the state too, whose tabs stay', () => {
    const state = withChoices()
    const outcome = stateCopyAfterErasing(JSON.stringify(state), { kind: 'site-settings', keepHosts: ['b.example'] }, new Set())
    if (outcome.kind !== 'changed') throw new Error(outcome.kind)
    const copy = JSON.parse(outcome.text) as SidebarState
    for (const hosts of hostsLeft(copy)) expect(hosts).toEqual(['b.example'])
    expect(copy.tabs).toEqual(state.tabs)
    expect(stateCopyAfterErasing(outcome.text, { kind: 'site-settings', keepHosts: ['b.example'] }, new Set())).toEqual({ kind: 'unchanged' })
  })
})

describe('the answers a container remembers', () => {
  /** Two containers that each answered for some of the sites, one of them only for `a.example`. */
  function withContainers(): SidebarState {
    const state = withChoices()
    const containers = [
      { id: 'work', name: 'Work', color: 'blue', permissions: { 'https://a.example': { geolocation: 'allow' }, 'https://b.example': { camera: 'deny' } } },
      { id: 'shop', name: 'Shop', color: 'red', permissions: { 'https://a.example': { camera: 'allow' } } },
      { id: 'bare', name: 'Bare', color: 'green' }
    ]
    return { ...state, settings: { ...state.settings, containers } as never }
  }
  const answers = (state: SidebarState): unknown[] => state.settings.containers.map((container) => container.permissions)

  it('go with the data of their site, from every container', () => {
    const after = reduce(withContainers(), { type: 'site/forget-settings', host: 'a.example' }, ctx)
    expect(answers(after)).toEqual([{ 'https://b.example': { camera: 'deny' } }, undefined, undefined])
    expect(after.settings.containers.map((container) => container.name)).toEqual(['Work', 'Shop', 'Bare'])
  })

  it('go with « Tout effacer », but for the spared sites', () => {
    expect(answers(reduce(withContainers(), { type: 'site/forget-settings', keepHosts: [] }, ctx))).toEqual([undefined, undefined, undefined])
    expect(answers(reduce(withContainers(), { type: 'site/forget-settings', keepHosts: ['a.example'] }, ctx))).toEqual([{ 'https://a.example': { geolocation: 'allow' } }, { 'https://a.example': { camera: 'allow' } }, undefined])
  })

  it('are counted with the others', () => {
    const plain = countSiteSettings(withChoices(), settingsOfSite('a.example', false))
    expect(countSiteSettings(withContainers(), settingsOfSite('a.example', false))).toEqual({ choices: plain.choices + 2, sites: 1 })
    const onlyThere = { settings: { containers: [{ permissions: { 'https://c.example': { camera: 'allow' } } }] } }
    expect(countSiteSettings(onlyThere, settingsOfAllBut([]))).toEqual({ choices: 1, sites: 1 })
  })

  it('leave a copy of the state too', () => {
    const outcome = stateCopyAfterErasing(JSON.stringify(withContainers()), { kind: 'site-settings', keepHosts: [] }, new Set())
    if (outcome.kind !== 'changed') throw new Error(outcome.kind)
    expect(answers(JSON.parse(outcome.text) as SidebarState)).toEqual([undefined, undefined, undefined])
  })

  it('leave the very same containers when none of their answers goes, and do not trip on a damaged copy', () => {
    const containers = [{ permissions: { 'https://b.example': { camera: 'deny' } } }, null, 3]
    const holder = { settings: { containers } }
    expect(withoutSiteSettings(holder, settingsOfSite('c.example', false))).toBe(holder)
    expect(countSiteSettings({ settings: { containers: 'damaged' } }, settingsOfAllBut([]))).toEqual({ choices: 0, sites: 0 })
  })
})

describe('an erasure nobody confirmed (a tab that closes, the quit)', () => {
  const listed = (types: string[]): SidebarState => {
    const base = createInitialState(ctx)
    const tab = { id: 't', spaceId: base.spaces[0]!.id, url: 'https://a.example/', title: '' }
    return { ...base, tabs: [tab as never], settings: { ...base.settings, siteDataTypes: types as never, siteDataClearOnCloseEnabled: true, siteDataClearOnQuit: true, siteDataClearOnQuitAll: false, siteDataClearOnClose: ['a.example'] } }
  }

  it('never takes the settings of the site, even ticked on the sheet', () => {
    const state = listed(['cookies', 'siteSettings'])
    expect(sitesToClearOnClose(state, { ...state, tabs: [] }, { private: false }).map((job) => job.request.types)).toEqual([['cookies']])
    expect(sitesToClearOnQuit(state, { private: false }).map((job) => job.request.types)).toEqual([['cookies']])
  })

  it('does not run at all when nothing else is ticked', () => {
    const state = listed(['siteSettings'])
    expect(sitesToClearOnClose(state, { ...state, tabs: [] }, { private: false })).toEqual([])
    expect(sitesToClearOnQuit(state, { private: false })).toEqual([])
  })
})
