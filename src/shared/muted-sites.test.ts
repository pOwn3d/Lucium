import { describe, expect, it } from 'vitest'
import { cleanSiteMuted, siteMuteRuleOf, siteMuteStep, withSiteMuted } from './muted-sites'
import { createPrivateState, inheritedSettings, privateAction } from './private-window'
import { guestInherited } from './guest-window'
import { createInitialState, reduce, type Action, type Ctx } from './sidebar'
import type { SidebarState } from './model'

let n = 0
const ctx: Ctx = { now: 1, newId: () => `id${++n}` }
const run = (state: SidebarState, ...actions: Action[]) => actions.reduce((s, a) => reduce(s, a, ctx), state)

describe('the sites whose sound is cut', () => {
  it('covers a host, with or without www, and its subdomains, not a look-alike nor an address with no host', () => {
    const list = ['example.com']
    for (const url of ['https://example.com/', 'http://WWW.example.com/a', 'https://music.example.com/']) expect(siteMuteRuleOf(list, url), url).toBe('example.com')
    for (const url of ['https://notexample.com/', 'https://example.org/', 'file:///example.com', 'about:blank', 'pas une adresse']) expect(siteMuteRuleOf(list, url), url).toBeNull()
  })

  it('adds a host once, under its canonical key, and refuses what is no web host', () => {
    const on = withSiteMuted([], 'https://www.Example.com/x', true)
    expect(on).toEqual(['example.com'])
    expect(withSiteMuted(on, 'example.com', true)).toEqual(['example.com'])
    for (const bad of ['pas un hôte', 'file:///tmp/a', 4, undefined]) expect(withSiteMuted(on, bad, true)).toEqual(on)
  })

  it('gives a page its sound back even when a parent domain muted it, and leaves the other sites alone', () => {
    const list = ['example.com', 'music.example.com', 'other.example']
    expect(withSiteMuted(list, 'https://music.example.com/', false)).toEqual(['other.example'])
    expect(withSiteMuted(list, 'example.com', false)).toEqual(['music.example.com', 'other.example'])
  })

  it('keeps a saved list clean and bounded', () => {
    expect(cleanSiteMuted(['WWW.a.example', 'a.example', 7, '__proto__', 'pas un hôte'])).toEqual(['a.example'])
    expect(cleanSiteMuted({ 'a.example': true })).toEqual([])
    expect(cleanSiteMuted(Array.from({ length: 600 }, (_, i) => `s${i}.example`))).toHaveLength(500)
  })
})

describe('what a page does when its address or the list changes', () => {
  it('mutes on a covered site and gives the sound back when it leaves it', () => {
    const on = siteMuteStep(undefined, 'a.example', false)
    expect(on).toEqual({ held: { rule: 'a.example', lift: true }, muted: true })
    expect(siteMuteStep(on.held, null, true)).toEqual({ held: undefined, muted: false })
  })

  it('leaves alone a page that stays on the same site, so that a tab unmuted by hand stays so', () => {
    const held = { rule: 'a.example', lift: false }
    expect(siteMuteStep(held, 'a.example', false)).toEqual({ held })
    expect(siteMuteStep(undefined, null, true)).toEqual({ held: undefined })
  })

  it('does not give back a sound the person cut themselves', () => {
    const on = siteMuteStep(undefined, 'a.example', true)
    expect(on.held).toEqual({ rule: 'a.example', lift: false })
    expect(siteMuteStep(on.held, null, true)).toEqual({ held: undefined })
  })

  it('mutes again on another covered site, and still gives the sound back afterwards', () => {
    expect(siteMuteStep({ rule: 'a.example', lift: false }, 'b.example', false)).toEqual({ held: { rule: 'b.example', lift: true }, muted: true })
    expect(siteMuteStep({ rule: 'a.example', lift: true }, 'b.example', true)).toEqual({ held: { rule: 'b.example', lift: true }, muted: true })
  })
})

describe('the choice in the state', () => {
  const base = () => createInitialState(ctx)

  it('is kept by the reducer, taken back, and cleaned when the settings are replaced', () => {
    const on = run(base(), { type: 'mute/site', site: 'https://a.example/x', muted: true })
    expect(on.settings.siteMuted).toEqual(['a.example'])
    expect(run(on, { type: 'mute/site', site: 'a.example', muted: false }).settings.siteMuted).toEqual([])
    expect(run(on, { type: 'mute/site', site: 'a.example', muted: true })).toBe(on)
    expect(run(base(), { type: 'settings/update', patch: { siteMuted: ['WWW.b.example', 'b.example', 'x y'] } }).settings.siteMuted).toEqual(['b.example'])
  })

  it('takes nothing from a private tab, and only a real true mutes', () => {
    const state = run(base(), { type: 'tab/open', url: 'https://secret.example/', private: true })
    const tabId = state.tabs[0]!.id
    expect(run(state, { type: 'mute/site', site: 'secret.example', muted: true, tabId }).settings.siteMuted).toEqual([])
    expect(run(state, { type: 'mute/site', site: 'a.example', muted: 'yes' as unknown as boolean }).settings.siteMuted).toEqual([])
  })

  it('does not follow into a private window, which has a list of its own, nor into a guest window', () => {
    const main = run(base(), { type: 'mute/site', site: 'a.example', muted: true })
    const own = createPrivateState(main, ctx)
    expect(own.settings.siteMuted).toEqual([])
    expect(inheritedSettings(main.settings)).not.toHaveProperty('siteMuted')
    expect(guestInherited(main.settings)).not.toHaveProperty('siteMuted')
    const action: Action = { type: 'mute/site', site: 'b.example', muted: true }
    expect(privateAction(action)).toBe(action)
    expect(run(own, action).settings.siteMuted).toEqual(['b.example'])
  })
})
