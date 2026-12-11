// What a window of the browser does with the switch of the user scripts of an extension: the engine is told, and the consent goes with an extension that left.

import { describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { Menu: { buildFromTemplate: (template: unknown) => template, setApplicationMenu: () => {} } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)
const EXT = 'a'.repeat(32)

function windowWith(profiles: Record<string, unknown>) {
  const state = { settings: { ...defaultSettings(), profiles } as never }
  const configureExtensions = vi.fn()
  const dispatch = vi.fn()
  const fake = fakeBrowser({ isPrivate: () => false, isSecondary: () => false, store: { get: () => state }, extensionFolders: { follow: vi.fn() }, engine: { configureExtensions }, extensionsKey: undefined, dispatch })
  return { state, configureExtensions, dispatch, run: (name: string, ...args: unknown[]) => shell[name]!.call(fake.self, ...args) }
}

describe('the switch of the user scripts, in the window', () => {
  it('is handed to the engine by profile, and again when it alone changes', () => {
    const w = windowWith({})
    w.run('configureExtensions')
    expect(w.configureExtensions.mock.calls[0]![0]).toMatchObject({ userScripts: {} })
    w.state.settings = { ...defaultSettings(), profiles: { work: { userScriptExtensions: [EXT] } } } as never
    w.run('configureExtensions')
    expect(w.configureExtensions.mock.calls[1]![0]).toMatchObject({ userScripts: { work: [EXT] } })
  })

  it('is taken back when the extension leaves the profile, and nothing is written for one that had none', () => {
    const w = windowWith({ work: { userScriptExtensions: [EXT] } })
    w.run('forgetUserScriptsConsent', 'default', EXT)
    expect(w.dispatch).not.toHaveBeenCalled()
    w.run('forgetUserScriptsConsent', 'work', EXT)
    expect(w.dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'extension/set-user-scripts', profileId: 'work', extensionId: EXT, allowed: false })
  })
})
