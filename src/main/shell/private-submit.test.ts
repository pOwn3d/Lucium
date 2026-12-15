// What the main process does with « open this privately » from the command bar: it checks the setting and the window again, opens a private tab or
// nothing, and never an ordinary one. The real `submitUrl` of the class Browser on a stand-in.

import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { Channel } from '@shared/ipc'
import { createInitialState, reduce } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import { sendFrom } from './ipc-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))

const { registerIpc } = await import('./ipc')
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

function browserWindow({ privateTabs = true, privateWindow = false } = {}) {
  const ctx = { now: 1, newId: () => 'id' }
  const state = reduce(createInitialState(ctx), { type: 'settings/update', patch: { privateTabs } }, ctx)
  const dispatch = vi.fn()
  const toasts: string[] = []
  const page = { loadURL: vi.fn() }
  const littleOpener = vi.fn()
  const openExtensionsTab = vi.fn()
  const fake = fakeBrowser({ store: { get: () => state }, activePage: () => page, littleOpener, openExtensionsTab, dispatch, isPrivate: () => privateWindow, showToast: (message: string) => void toasts.push(message), searchTemplateFor: shell['searchTemplateFor'], pendingSplit: null })
  const submit = (input: string, mode: string, instant = false, privately = true): void => void shell['submitUrl']!.call(fake.self, input, mode, instant, privately)
  return { submit, dispatch, toasts, page, littleOpener, openExtensionsTab }
}

describe('an address asked for privately', () => {
  it('opens in a new private tab in every mode, never in the tab on screen nor a mini window', () => {
    for (const mode of ['new', 'current', 'little', 'split']) {
      const w = browserWindow()
      w.submit('https://b.example/', mode)
      expect(w.dispatch.mock.calls.map((call) => call[0]), mode).toEqual([{ type: 'tab/open', url: 'https://b.example/', private: true }])
      expect(w.page.loadURL).not.toHaveBeenCalled()
      expect(w.littleOpener).not.toHaveBeenCalled()
    }
  })

  it('keeps every first result of ⇧↩ private', () => {
    const w = browserWindow()
    w.submit('chat, chien', 'new', true)
    expect(w.dispatch.mock.calls.map((call) => (call[0] as { private?: boolean }).private)).toEqual([true, true])
  })

  it('is refused, with nothing opened, where private tabs are off, in a private window, and for a page of Lucium', () => {
    for (const [options, input, instant] of [[{ privateTabs: false }, 'https://b.example/', false], [{ privateTabs: false }, 'chat', true], [{ privateWindow: true }, 'https://b.example/', false], [{}, 'chrome://extensions', false], [{}, 'chrome://history', false]] as const) {
      const w = browserWindow(options)
      w.submit(input, 'current', instant)
      expect(w.dispatch, input).not.toHaveBeenCalled()
      expect(w.page.loadURL, input).not.toHaveBeenCalled()
      expect(w.openExtensionsTab, input).not.toHaveBeenCalled()
      expect(w.toasts, input).toEqual([t('cmd.prive-ligne-impossible')])
    }
  })
})

describe('an address that is no web page, asked for privately', () => {
  it('is refused and never searched for, typed alone or among the terms of ⇧↩', () => {
    const addresses = ['view-source:https://secretsite.test/', `chrome-extension://${'a'.repeat(32)}/o.html?k=1`, 'lucium-ui://extensions/', 'data:text/html,secret', 'javascript:alert(1)', 'about:config', 'ftp://secret.test/']
    for (const address of addresses) {
      for (const [input, instant] of [[address, false], [address, true], [`chat, ${address}`, true]] as const) {
        const w = browserWindow()
        w.submit(input, 'new', instant)
        expect(w.dispatch, input).not.toHaveBeenCalled()
        expect(w.toasts, input).toEqual([t('cmd.prive-ligne-impossible')])
      }
    }
  })

  it('is refused behind the prefix of a genre too, spaced or not, and among the terms of ⇧↩', () => {
    for (const prefix of ['^ ', '* ', '^', '*', '> ', '@', '@history ', '@bookmarks ', '^ * ']) {
      const address = `${prefix}view-source:https://secretsite.test/?k=1`
      for (const [input, instant] of [[address, false], [address, true], [`chat, ${address}`, true]] as const) {
        const w = browserWindow()
        w.submit(input, 'new', instant)
        expect(w.dispatch, input).not.toHaveBeenCalled()
        expect(w.toasts, input).toEqual([t('cmd.prive-ligne-impossible')])
      }
    }
  })

  it('leaves words with a colon to the search', () => {
    for (const words of ['site:example.com chat', 'erreur: 42', '^ introuvable', '*.example.com', '^2']) {
      const w = browserWindow()
      w.submit(words, 'new')
      expect(w.dispatch, words).toHaveBeenCalledTimes(1)
    }
  })
})

describe('an address typed in the bar of a private window', () => {
  it('opens inside that window whatever the bar was opened for, never in a mini window', () => {
    for (const mode of ['new', 'split', 'little']) {
      const w = browserWindow({ privateWindow: true })
      w.submit('https://b.example/', mode, false, false)
      expect(w.dispatch.mock.calls.map((call) => call[0]), mode).toEqual([{ type: 'tab/open', url: 'https://b.example/' }])
      expect(w.littleOpener, mode).not.toHaveBeenCalled()
    }
    const current = browserWindow({ privateWindow: true })
    current.submit('https://b.example/', 'current', false, false)
    expect(current.page.loadURL).toHaveBeenCalledWith('https://b.example/')
    expect(current.littleOpener).not.toHaveBeenCalled()
  })

  it('still opens a mini window from a normal window', () => {
    const w = browserWindow()
    w.submit('https://b.example/', 'little', false, false)
    expect(w.littleOpener).toHaveBeenCalledTimes(1)
    expect(w.dispatch).not.toHaveBeenCalled()
  })
})

describe('the channel of the command bar', () => {
  it('passes « privately » on, and takes a malformed flag as asking for privacy, never for an ordinary tab', () => {
    const state = createInitialState({ now: 0, newId: () => 'x' })
    const browser = fakeBrowser({ isPrivate: () => false })
    registerIpc(browser.self as never, { get: () => state, subscribe: () => () => {} } as never, {} as never, new Set([1]))
    for (const flag of [true, 'yes', 1, null, false, undefined]) sendFrom(1, Channel.submitUrl, 'https://a.example/', 'new', false, flag)
    expect(browser.calls.filter((call) => call.name === 'submitUrl').map((call) => call.args[3])).toEqual([true, true, true, true, false, false])
  })
})
