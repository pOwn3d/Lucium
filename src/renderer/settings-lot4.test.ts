// @vitest-environment happy-dom
// The gestures of the Settings window that only a mounted window shows: « Régler… » of the security check, the profile of the title bar and the two tabs
// of the shortcuts and the gestures.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { defaultSettings } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'

const context = { now: 1, newId: (() => { let n = 0; return () => `id${n++}` })() }
let snapshot: UiSnapshot
vi.mock('./api', () => ({ api: () => (window as unknown as { lucium: unknown }).lucium, useSnapshot: () => snapshot }))

import { button, click, installBridge, mount, settle, type Mounted } from './dom.test-support'
import { SettingsView } from './SettingsWindow'

let mounted: Mounted | null = null

async function open(hash: string, patch: object = {}, shown: object = {}): Promise<HTMLElement> {
  location.hash = hash
  let state = createInitialState(context)
  state = reduce(state, { type: 'settings/update', patch: { ...patch, profileNames: { work: 'Travail' } } }, context)
  snapshot = { state: { ...state, settings: { ...defaultSettings(), ...state.settings } }, extensions: [], downloads: [], runtime: { tabs: {} }, platform: 'darwin', ...shown } as unknown as UiSnapshot
  mounted = mount(createElement(SettingsView, { snapshot }))
  await settle()
  return mounted.container
}
const arrive = async (run: () => Promise<void>) => {
  await run()
  await settle(async () => void (await new Promise((done) => setTimeout(done, 20))))
}

beforeEach(() => {
  setLanguage('fr')
  installBridge({ dispatch: async () => undefined, scripts: async () => ({ scripts: [] }) })
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  location.hash = ''
})

describe('« Régler… » of the security check', () => {
  it('leads to the setting of the line', async () => {
    const window = await open('#protection/securitycheck', { httpsUpgrade: true, blockThirdPartyCookies: false })
    const fix = window.querySelector<HTMLButtonElement>(`[aria-label="${t('security-check.fix-name', { line: t('security-check.prot-cookies-off') })}"]`)!
    await arrive(() => click(fix))
    expect(location.hash).toBe('#protection')
    expect(window.querySelector('main [data-setting~="blockThirdPartyCookies"]')).not.toBeNull()
  })

  // These four wait in « Plus de réglages »: the fold has to open, or the page shows nothing to switch.
  it.each([
    ['httpsUpgrade', 'security-check.prot-https-off'],
    ['sendGpc', 'security-check.prot-gpc-off'],
    ['stripTrackingParams', 'security-check.prot-params-off'],
    ['reduceFingerprint', 'security-check.prot-fingerprint-off']
  ] as const)('shows the row of %s, out of any closed fold', async (key, line) => {
    const window = await open('#protection/securitycheck', { [key]: false })
    const fix = window.querySelector<HTMLButtonElement>(`[aria-label="${t('security-check.fix-name', { line: t(line) })}"]`)!
    await arrive(() => click(fix))
    const row = window.querySelector(`main .pref-row[data-setting~="${key}"], main .pref-row [data-setting~="${key}"]`)!
    expect(row).not.toBeNull()
    expect(row.closest('[hidden]')).toBeNull()
  })
})

describe('« Surveiller la page actuelle » of the pages watched', () => {
  it('asks the main process to watch the page on screen', async () => {
    const watch = vi.fn()
    installBridge({ dispatch: async () => undefined, scripts: async () => ({ scripts: [] }), watchCurrentPage: watch })
    const window = await open('#features/pagewatches', { pageWatch: true })
    await click(button(window, t('settings.surveiller-la-page-actuelle')))
    expect(watch).toHaveBeenCalledTimes(1)
  })

  // Nothing is watched from a private window (`watchPage`): the button would do nothing there.
  it('is not offered in a private window', async () => {
    const window = await open('#features/pagewatches', { pageWatch: true }, { private: true })
    expect(window.textContent).toContain(t('settings.aucune-page-surveillee-titre'))
    expect(window.textContent).not.toContain(t('settings.surveiller-la-page-actuelle'))
  })
})

describe('the profile in the title bar', () => {
  it('opens « Profils » on the profile picked', async () => {
    const window = await open('#tabs')
    await click(window.querySelector('.settings-profile button')!)
    const entry = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find((each) => each.textContent?.includes('Travail'))!
    await arrive(() => click(entry))
    expect(location.hash).toBe('#profiles')
    expect(window.querySelector('.profile-pick.current .profile-name')!.textContent).toContain('Travail')
  })
})

describe('« Clavier » and « Souris et gestes »', () => {
  it('goes from the shortcuts to the gestures by their tab', async () => {
    const window = await open('#keyboard/shortcuts', { mouseGestures: true })
    await arrive(() => click(button(window.querySelector('.input-tabs')!, t('settings.onglet-souris'))))
    expect(location.hash).toBe('#keyboard/gestureshapes')
    expect(window.textContent).toContain('↓ Vers le bas')
  })
})
