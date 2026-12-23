// Switching off the extension that routes a profile takes the pages back to the person's own road: the window says it, whoever asked (the Extensions
// page, the menu of the icon, the Settings). The real `Browser.dispatch` runs on a stand-in for the window, over the real reducer.

import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Action } from '@shared/sidebar'
import type { SidebarState } from '@shared/model'
import type { ExtensionInfo } from '@shared/ipc'
import { t } from '@shared/i18n'
import { ToastClock } from '@shared/toast'
import { pilotShownName } from '@shared/extension-proxy'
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
  const store = { get: () => state, dispatch: (action: Action) => void (state = reduce(state, action, ctx)), root: () => store }
  const fake = fakeBrowser({ store, pages: new Map(), group: new Set(), noticeWindow: () => ({ showToast: (text: string) => void toasts.push(text) }) })
  return { send: (action: Action) => shell['dispatch']!.call(fake.self, action), server: () => state.settings.profiles['default']?.proxyPilot?.server, toasts }
}

describe('switching off the extension that routes a profile', () => {
  it('says that the proxy is given back, by its name, once', () => {
    const win = windowAfter([allow, connect])
    win.send(enabled(false))
    expect(win.server()).toBeUndefined()
    expect(win.toasts).toHaveLength(1)
    expect(win.toasts[0]).toContain('Surf VPN')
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
  const self = fake.self as unknown as { dispatch(action: Action): void; showToast(message: string, action?: { label: string; run: () => void }): void; forgetProxyConsent(profileId: string, extensionId: string, removed: boolean): void; toast?: { message: string; action?: string } }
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
    toast: (message, action) => self.showToast(message, action),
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
/** A notice with no second line is one line, cut with an ellipsis: this many characters fit the narrowest window with its button. */
const ONE_LINE_MAX = 110

describe('the notice the menu of the icon leaves on screen', () => {
  it('says both that the extension is off and that its proxy is given back, and still offers to undo', () => {
    const win = menuAfter([allow, connect])
    win.actions.menu('disable', 'default', VPN)
    expect(win.server()).toBeUndefined()
    expect(win.left()?.message).toMatch(GIVEN_BACK)
    expect(win.left()?.message).toContain('« Surf VPN » est désactivée')
    expect(win.left()?.action).toBe(t('menu.annuler'))
  })

  it('says both that the extension is uninstalled and that its proxy is given back', async () => {
    const win = menuAfter([allow, connect])
    await win.actions.uninstall('default', VPN)
    expect(win.server()).toBeUndefined()
    expect(win.left()?.message).toMatch(GIVEN_BACK)
    expect(win.left()?.message).toContain('« Surf VPN » est désinstallée')
  })

  it.each(['disable', 'uninstall'] as const)('reads whole with a long name: %s names it once, cut as on the banner', async (gesture) => {
    const win = menuAfter([{ ...allow, name: LONG } as Action, connect], LONG)
    if (gesture === 'disable') win.actions.menu('disable', 'default', VPN)
    else await win.actions.uninstall('default', VPN)
    const message = win.left()!.message
    expect(message).toMatch(GIVEN_BACK)
    expect(message.split('Surfshark')).toHaveLength(2)
    expect(message).toContain(`« ${pilotShownName(LONG)} »`)
    expect(message.length).toBeLessThanOrEqual(ONE_LINE_MAX)
  })

  it('takes the short name of the extension when it has one, as the banner does', () => {
    const win = menuAfter([{ ...allow, name: LONG } as Action, connect], LONG, 'Surfshark')
    win.actions.menu('disable', 'default', VPN)
    expect(win.left()?.message).toContain('« Surfshark » est désactivée')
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
