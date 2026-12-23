// Switching off the extension that routes a profile takes the pages back to the person's own road: the window says it, whoever asked (the Extensions
// page, the menu of the icon, the Settings). The real `Browser.dispatch` runs on a stand-in for the window, over the real reducer.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import type { ExtensionInfo } from '@shared/ipc'
import { t } from '@shared/i18n'
import { ToastClock } from '@shared/toast'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const { ExtensionActions } = await import('./extension-actions')
const shell = methodsOf(Browser.prototype)

const ctx = { now: 1, newId: () => 'x' }
const VPN = 'a'.repeat(32)
const OTHER = 'b'.repeat(32)
// The name read on a real profile: long enough to push the end of a one-line notice out of the window.
const LONG = 'Surfshark Chrome VPN extension — fast, private, and free to start'
const allow: Action = { type: 'extension/set-proxy-control', profileId: 'default', extensionId: VPN, name: 'Surf VPN', allowed: true }
const connect: Action = { type: 'extension/set-proxy-route', profileId: 'default', extensionId: VPN, route: { server: 'fr.proxy.example:443', bypass: [] } }
const enabled = (value: boolean, extensionId = VPN): Action => ({ type: 'extension/set-enabled', profileId: 'default', extensionId, enabled: value })

/** A window over the state `before` leaves; `send` runs the real dispatch, `toasts` what the person was told. */
function windowAfter(before: Action[]) {
  let state: SidebarState = before.reduce((current, action) => reduce(current, action, ctx), createInitialState(ctx))
  const toasts: string[] = []
  const said: Array<{ link?: string; whole?: boolean; exactly?: number }> = []
  const store = { get: () => state, dispatch: (action: Action) => void (state = reduce(state, action, ctx)), root: () => store }
  const fake = fakeBrowser({ store, pages: new Map(), group: new Set(), sayProxyGivenBack: (words: string) => shell['sayProxyGivenBack']!.call(fake.self, words), noticeWindow: () => ({ showToast: (text: string, action?: { label: string }, _duration?: number, more?: { whole?: boolean; exactly?: number }) => void (toasts.push(text), said.push({ link: action?.label, ...more })), openExtensionsTab: () => undefined }) })
  return { send: (action: Action) => shell['dispatch']!.call(fake.self, action), server: () => state.settings.profiles['default']?.proxyPilot?.server, toasts, said }
}

describe('switching off the extension that routes a profile', () => {
  it('says that the proxy is given back, by its name, once', () => {
    const win = windowAfter([allow, connect])
    win.send(enabled(false))
    expect(win.server()).toBeUndefined()
    expect(win.toasts).toHaveLength(1)
    expect(win.toasts[0]).toContain('Surf VPN')
    // Whole, with the way back to the extensions, for 8 s (mock-up PX01).
    expect(win.said).toEqual([{ link: t('browser.rouvrir-les-extensions'), whole: true, exactly: 8000 }])
    win.send(enabled(false))
    win.send(enabled(true))
    expect(win.toasts).toHaveLength(1)
  })

  it('says it for a route that was held cut too: its pages failed, and now leave directly', () => {
    const win = windowAfter([allow, connect, { type: 'extension/forget-proxy-control', profileId: 'default', extensionId: VPN }])
    win.send(enabled(false))
    expect(win.server()).toBeUndefined()
    expect(win.toasts).toHaveLength(1)
  })

  it('says nothing when no route is taken away', () => {
    const idle = windowAfter([allow])
    idle.send(enabled(false))
    expect(idle.toasts).toEqual([])
    const other = windowAfter([allow, connect])
    other.send(enabled(false, OTHER))
    expect(other.server()).toBe('fr.proxy.example:443')
    expect(other.toasts).toEqual([])
  })
})

describe('a page the proxy of a profile failed', () => {
  it('counts one failure more for that profile and tells the window, so that its mark blinks again', () => {
    const published: Array<Record<string, number>> = []
    const proxyFailures: Record<string, number> = {}
    const fake = fakeBrowser({ proxyFailures, publish: () => void published.push({ ...proxyFailures }) })
    for (const profileId of ['default', 'default', 'work']) shell['blinkProxyMark']!.call(fake.self, profileId)
    expect(published).toEqual([{ default: 1 }, { default: 2 }, { default: 2, work: 1 }])
  })
})

/**
 * The menu of the icon adds a notice of its own after the one of the dispatch, and a plain notice takes the place of the one before it: only the
 * notice LEFT on screen counts. The real `ExtensionActions`, `dispatch`, `forgetProxyConsent` and `showToast` run over the real reducer.
 */
function menuAfter(before: Action[], vpnName = 'Surf VPN', shortName?: string) {
  let state: SidebarState = before.reduce((current, action) => reduce(current, action, ctx), createInitialState(ctx))
  const store = { get: () => state, dispatch: (action: Action) => void (state = reduce(state, action, ctx)), root: () => store }
  const own: Record<string, unknown> = {
    store, pages: new Map(), group: new Set(), toastCounter: 0, toastClock: new ToastClock(), laterCards: [],
    noticeLog: { record: () => undefined }, guestWords: (text: string) => text, noticeWindow: () => fake.self
  }
  const fake = fakeBrowser(own)
  for (const name of ['dispatch', 'showToast', 'presentToast', 'forgetProxyConsent']) own[name] = (...args: unknown[]) => shell[name]!.call(fake.self, ...args)
  const self = fake.self as unknown as { dispatch(action: Action): void; showToast(message: string, action?: { label: string; run: () => void; second?: { label: string; run: () => void } }, durationMs?: number, more?: { whole?: boolean; exactly?: number }): void; forgetProxyConsent(profileId: string, extensionId: string, removed: boolean): void; toast?: { message: string; action?: string; secondAction?: string; whole?: boolean; durationMs: number } }
  const info = (id: string, name: string): ExtensionInfo => ({ id, name, version: '1', profileId: 'default', source: 'store', enabled: true })
  const actions = new ExtensionActions({
    engine: {
      listAllExtensions: () => [{ ...info(VPN, vpnName), ...(shortName ? { shortName } : {}) }, info(OTHER, 'Vimium')],
      uninstallExtension: async (profileId, extensionId) => self.forgetProxyConsent(profileId, extensionId, true),
      checkExtensionUpdates: async () => ({ checked: 0, updated: [], waiting: [], failed: null }),
      reviewExtensionUpdate: async () => 'none'
    },
    state: () => state,
    dispatch: (action) => self.dispatch(action),
    toast: (message, action, givenBack) => self.showToast(message, action, undefined, givenBack ? { whole: true, exactly: 8000 } : {}),
    confirm: async () => true,
    openExtensions: () => undefined
  })
  // The French spacing (no-break spaces) is read as plain spaces.
  const left = () => self.toast && { ...self.toast, message: self.toast.message.replace(/\s/gu, ' ') }
  return { actions, left, server: () => state.settings.profiles['default']?.proxyPilot?.server }
}

/** What the notice says of the proxy, when it says it together with what became of the extension. */
const GIVEN_BACK = /^Proxy rendu : /
const PROXY = /proxy/i

describe('the notice the menu of the icon leaves on screen', () => {
  it('says both that the extension is off and that its proxy is given back, and still offers to undo', () => {
    const win = menuAfter([allow, connect])
    win.actions.menu('disable', 'default', VPN)
    expect(win.server()).toBeUndefined()
    expect(win.left()?.message).toMatch(GIVEN_BACK)
    expect(win.left()?.message).toContain('« Surf VPN » est désactivée')
    expect(win.left()?.action).toBe(t('menu.annuler'))
    // The planche's sentence and its way back, for 8 s.
    expect(win.left()?.message).toContain('Les pages passent de nouveau en direct.')
    expect(win.left()?.secondAction).toBe(t('browser.rouvrir-les-extensions'))
    expect(win.left()?.durationMs).toBe(8000)
  })

  it('says both that the extension is uninstalled and that its proxy is given back', async () => {
    const win = menuAfter([allow, connect])
    await win.actions.uninstall('default', VPN)
    expect(win.server()).toBeUndefined()
    expect(win.left()?.message).toMatch(GIVEN_BACK)
    expect(win.left()?.message).toContain('« Surf VPN » est désinstallée')
    expect(win.left()?.action).toBe(t('browser.rouvrir-les-extensions'))
  })

  it.each(['disable', 'uninstall'] as const)('keeps a long name whole, on as many lines as it needs: %s names it once', async (gesture) => {
    const win = menuAfter([{ ...allow, name: LONG } as Action, connect], LONG, 'Surfshark')
    if (gesture === 'disable') win.actions.menu('disable', 'default', VPN)
    else await win.actions.uninstall('default', VPN)
    const message = win.left()!.message
    expect(message).toMatch(GIVEN_BACK)
    expect(message.split('Surfshark')).toHaveLength(2)
    expect(message).toContain(`« ${LONG} »`)
    expect(win.left()?.whole).toBe(true)
  })

  it('says nothing of the proxy when no route is taken away', async () => {
    const off = menuAfter([allow, connect])
    off.actions.menu('disable', 'default', OTHER)
    expect(off.left()?.message).not.toMatch(PROXY)
    off.actions.setEnabled('default', VPN, true)
    expect(off.server()).toBe('fr.proxy.example:443')
    expect(off.left()?.message).not.toMatch(PROXY)
    await off.actions.uninstall('default', OTHER)
    expect(off.left()?.message).not.toMatch(PROXY)

    const idle = menuAfter([allow])
    await idle.actions.uninstall('default', VPN)
    expect(idle.left()?.message).not.toMatch(PROXY)
  })
})
