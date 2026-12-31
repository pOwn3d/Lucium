// @vitest-environment happy-dom
// « Vie privée et sécurité », the longest page of the Settings: its summary at the head, its two pages apart, and the answers kept site by site.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t, tp } from '@shared/i18n'
import { permissionName } from '@shared/permissions'
import { createInitialState } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import { profileLabel } from '@shared/profiles'
import { button, choose, click, mount, settle, type, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, bridge: {} as Record<string, (...args: never[]) => unknown> }))
vi.mock('./api', async (original) => ({ ...(await original<object>()), api: () => holder.bridge, useSnapshot: () => holder.snapshot }))

import { SettingsWindow } from './SettingsWindow'
import { siteAnswers } from './SitePermissionsSettings'

type Answers = Record<string, Record<string, 'allow' | 'deny'>>

let mounted: Mounted | null = null
let sent: unknown[]
let cleared: string[]

async function open(hash: string, sitePermissions: Answers = {}): Promise<HTMLElement> {
  location.hash = hash
  const state = { ...createInitialState({ now: 1, newId: () => 'id' }), sitePermissions }
  holder.snapshot = { state, extensions: [], downloads: [], platform: 'darwin' }
  mounted = mount(createElement(SettingsWindow))
  await settle()
  return mounted.container
}

beforeEach(() => {
  setLanguage('fr')
  sent = []
  cleared = []
  holder.bridge = new Proxy({ dispatch: (action: unknown) => (sent.push(action), Promise.resolve()), clearProfile: (id: string) => (cleared.push(id), Promise.resolve()) } as Record<string, unknown>, {
    get: (known, name: string) => known[name] ?? (name.startsWith('on') ? () => () => undefined : () => Promise.resolve(undefined))
  }) as never
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  location.hash = ''
})

const MANY: Answers = {
  'https://www.zebre.example': { geolocation: 'allow', notifications: 'deny', camera: 'allow', microphone: 'allow' },
  'https://b.example': { geolocation: 'allow', notifications: 'allow', camera: 'deny' },
  'https://www.a.example': { geolocation: 'deny', notifications: 'allow', midi: 'allow' }
}
const heads = (root: HTMLElement) => [...root.querySelectorAll('.site-permissions-head')].map((head) => head.querySelector('.site-permissions-name')!.textContent)

describe('the head of « Vie privée et sécurité »', () => {
  it('has a chip for each section of the page, and none for a page a section already leads to', async () => {
    const root = await open('#protection')
    const chips = [...root.querySelectorAll('.settings-summary button')].map((chip) => chip.textContent)
    const titles = [...root.querySelectorAll<HTMLElement>('main .pref-section[id] > h3 .pref-title')].filter((title) => !title.closest('.more-settings')).map((title) => title.textContent)
    expect(titles.length).toBeGreaterThan(3)
    expect(chips).toEqual(titles)
  })

  it('takes the focus to the section of a chip', async () => {
    const root = await open('#protection')
    await click(button(root.querySelector('.settings-summary')!, t('settings.section-reseau')))
    expect(document.activeElement?.tagName).toBe('H3')
    expect(document.activeElement?.textContent).toContain(t('settings.section-reseau'))
  })

  it('has no summary on the other pages', async () => {
    expect((await open('#tabs')).querySelector('.settings-summary')).toBeNull()
  })

  it('clears the data from its head, after a question, and says how it went', async () => {
    const root = await open('#protection')
    await click(button(root.querySelector('.settings-pane-head')!, t('settings.effacer-les-donnees')))
    expect(cleared).toEqual([])
    await click(button(document.body, t('settings.confirmer-l-effacement')))
    await settle()
    expect(cleared).toHaveLength(1)
    expect(root.querySelector('.settings-toast')!.textContent).toBe(t('settings-profiles.donnees-du-profil-label-effacees', { label: profileLabel((holder.snapshot as { state: SidebarState }).state.settings, cleared[0]!) }))
  })
})

describe('the two buttons that clear the data', () => {
  it('have one name, the head and the row asking the same question, and « Effacer » alone is the one of a period', async () => {
    const root = await open('#protection')
    const named = [...root.querySelectorAll<HTMLButtonElement>('main button')].filter((one) => one.textContent === t('settings.effacer-les-donnees'))
    expect(named.map((one) => one.closest('[data-search]')?.getAttribute('data-search') ?? 'head')).toEqual(['head', 'clearProfileData'])
    for (const one of named) {
      await click(one)
      expect(document.body.textContent).toContain(t('settings-profiles.effacer-les-donnees-de-navigation-2'))
      await click(button(document.body, t('settings.confirmer-l-effacement')))
      await settle()
    }
    expect(cleared).toHaveLength(2)
    expect(cleared[0]).toBe(cleared[1])
    const period = [...root.querySelectorAll('main button')].filter((one) => one.textContent === t('history-days.effacer-periode-bouton'))
    expect(period.map((one) => one.closest('[data-search]')?.getAttribute('data-search'))).toEqual(['clearHistoryRange'])
  })
})

describe('the answers kept for the sites', () => {
  it('are grouped by site, by name without « www. », each site with its count', async () => {
    const root = await open('#protection/permissions', MANY)
    expect(heads(root)).toEqual(['www.a.example', 'b.example', 'www.zebre.example'])
    expect(root.querySelector('.site-permissions-head')!.textContent).toContain(tp('settings.autorisations-du-site', 3))
    expect(root.querySelectorAll('.site-permission')).toHaveLength(10)
  })

  it('have a search field from ten answers on, by site or by permission', async () => {
    const root = await open('#protection/permissions', MANY)
    const field = root.querySelector<HTMLInputElement>('.site-permissions-search input')!
    await settle(() => type(field, 'ZEBRE'))
    expect(heads(root)).toEqual(['www.zebre.example'])
    expect(root.querySelectorAll('.site-permission')).toHaveLength(4)
    await settle(() => type(field, permissionName('camera')))
    expect(heads(root)).toEqual(['b.example', 'www.zebre.example'])
    expect(root.querySelectorAll('.site-permission')).toHaveLength(2)
    await settle(() => type(field, 'rien de tel'))
    expect(root.textContent).toContain(t('settings.aucun-site-ne-correspond', { query: 'rien de tel' }))
  })

  it('have no field while the list is short', async () => {
    const root = await open('#protection/permissions', { 'https://b.example': { geolocation: 'allow' } })
    expect(root.querySelector('.site-permissions-search')).toBeNull()
  })

  it('are changed one by one, and forgotten site by site with a way back', async () => {
    const root = await open('#protection/permissions', MANY)
    await choose(root, t('site-panel.reponse-pour-ce-site-name', { name: `b.example, ${permissionName('camera')}` }), 'allow')
    expect(sent).toEqual([{ type: 'permission/set', origin: 'https://b.example', permission: 'camera', decision: 'allow' }])
    sent = []
    await click(root.querySelectorAll<HTMLElement>('.site-permissions-head button')[1]!)
    expect(sent).toEqual(['geolocation', 'notifications', 'camera'].map((permission) => ({ type: 'permission/set', origin: 'https://b.example', permission, decision: null })))
    expect(root.querySelector('.settings-toast')!.textContent).toContain('Autorisations de b.example oubliées')
    sent = []
    await click(button(root.querySelector('.settings-toast')!, t('settings.annuler')))
    expect(sent).toEqual([['geolocation', 'allow'], ['notifications', 'allow'], ['camera', 'deny']].map(([permission, decision]) => ({ type: 'permission/set', origin: 'https://b.example', permission, decision })))
  })

  it('forget every answer of a site, those a search hides too', async () => {
    const root = await open('#protection/permissions', MANY)
    await settle(() => type(root.querySelector<HTMLInputElement>('.site-permissions-search input')!, permissionName('midi')))
    await click(root.querySelector<HTMLElement>('.site-permissions-head button')!)
    expect(sent).toHaveLength(3)
  })

  it('say the scheme of a site that is not on https', () => {
    expect(siteAnswers({ 'http://local.example': { geolocation: 'allow' } })[0]!.site).toBe('http://local.example')
  })
})
