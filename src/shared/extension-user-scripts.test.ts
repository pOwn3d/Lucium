// The rules of chrome.userScripts: what a registration may say, the pages a script reaches and the switch of an extension. The registry that applies them is main/engine/user-scripts.ts.

import { describe, expect, it } from 'vitest'
import { accessOf } from './extension-access'
import { isUserScriptPage, parseUserScript, parseWorldConfig, userGlobMatches, userScriptRunsOn, userScriptsSwitch, type UserScript } from './extension-user-scripts'
import { parseExtensionsRequest } from './extension-page'
import { internalSnapshot } from './internal-snapshot'
import { cleanProfileOverrides, withExtensionUserScripts } from './profiles'
import { createInitialState, reduce } from './sidebar'

const A = 'a'.repeat(32)
const script = (over: Record<string, unknown> = {}): Record<string, unknown> => ({ id: 's', matches: ['*://*.example.com/*'], js: [{ code: '1' }], ...over })
const parsed = (over: Record<string, unknown> = {}): UserScript => {
  const result = parseUserScript(script(over))
  if (!result.ok) throw new Error(result.error)
  return result.value
}
const refused = (over: Record<string, unknown>): boolean => !parseUserScript(script(over)).ok

describe('a registration', () => {
  it('takes the defaults of the platform', () => {
    expect(parsed()).toMatchObject({ runAt: 'document_idle', world: 'USER_SCRIPT', allFrames: false })
  })

  it('is refused without an id, a match or a source, with a reserved id or a path out of the extension', () => {
    expect(refused({ id: '' })).toBe(true)
    expect(refused({ id: '_mine' })).toBe(true)
    expect(refused({ matches: [] })).toBe(true)
    expect(refused({ matches: ['not a pattern'] })).toBe(true)
    expect(refused({ js: [] })).toBe(true)
    expect(refused({ js: [{ code: '1', file: 'a.js' }] })).toBe(true)
    expect(refused({ js: [{ file: '../../secret' }] })).toBe(true)
    expect(refused({ js: [{ file: 'file:///etc/passwd' }] })).toBe(true)
    expect(refused({ runAt: 'now' })).toBe(true)
    expect(refused({ world: 'OTHER' })).toBe(true)
    expect(refused({ world: 'MAIN', worldId: 'w' })).toBe(true)
  })

  it('keeps on update what the update does not say', () => {
    const before = parsed({ runAt: 'document_start', excludeMatches: ['*://a.example.com/*'] })
    const after = parseUserScript({ id: 's', js: [{ code: '2' }] }, before)
    expect(after).toMatchObject({ ok: true, value: { runAt: 'document_start', excludeMatches: ['*://a.example.com/*'], js: [{ code: '2' }] } })
  })

  it('refuses a policy of a world that would add a line to a header', () => {
    expect(parseWorldConfig({ csp: "script-src 'self'\nx" }).ok).toBe(false)
    expect(parseWorldConfig({ messaging: 'yes' }).ok).toBe(false)
    expect(parseWorldConfig({ messaging: true, worldId: '_a' }).ok).toBe(false)
  })
})

describe('the pages a user script reaches', () => {
  it('are pages of the web, never of Lucium, of an extension, of a file, of the Web Store or of the Google sign-in', () => {
    expect(isUserScriptPage('https://example.com/')).toBe(true)
    expect(isUserScriptPage('http://example.com/')).toBe(true)
    for (const url of ['lucium-ui://extensions/', 'lucium://settings', `chrome-extension://${A}/a.html`, 'file:///etc/hosts', 'data:text/html,x', 'about:blank', 'https://chromewebstore.google.com/detail/x', 'https://chrome.google.com/webstore/detail/x', 'https://accounts.google.com/signin', 'nonsense']) {
      expect(isUserScriptPage(url), url).toBe(false)
    }
  })

  const everywhere = accessOf({ manifest_version: 3, permissions: ['userScripts'], host_permissions: ['<all_urls>'] })

  it('need a host permission of the extension, whatever the script says', () => {
    const one = accessOf({ manifest_version: 3, permissions: ['userScripts'], host_permissions: ['https://other.test/*'] })
    expect(userScriptRunsOn(parsed(), everywhere, 'https://www.example.com/x')).toBe(true)
    expect(userScriptRunsOn(parsed(), one, 'https://www.example.com/x')).toBe(false)
    expect(userScriptRunsOn(parsed({ matches: ['<all_urls>'] }), everywhere, 'https://accounts.google.com/')).toBe(false)
  })

  it('follow the matches, the exclusions and the globs', () => {
    const url = 'https://www.example.com/page?q=1'
    expect(userScriptRunsOn(parsed(), everywhere, 'https://other.test/')).toBe(false)
    expect(userScriptRunsOn(parsed({ excludeMatches: ['*://www.example.com/*'] }), everywhere, url)).toBe(false)
    expect(userScriptRunsOn(parsed({ includeGlobs: ['*nothing*'] }), everywhere, url)).toBe(false)
    expect(userScriptRunsOn(parsed({ includeGlobs: ['*pag?*'] }), everywhere, url)).toBe(true)
    expect(userScriptRunsOn(parsed({ excludeGlobs: ['*q=?'] }), everywhere, url)).toBe(false)
    expect(userGlobMatches('a?c', 'abc')).toBe(true)
    expect(userGlobMatches('a?c', 'ac')).toBe(false)
  })
})

describe('the switch of an extension', () => {
  const facts = { permissions: [{ id: 'userScripts' }] }

  it('is shown for an extension that asks for userScripts, off by default, and per profile', () => {
    expect(userScriptsSwitch(facts, {}, 'default', A)).toEqual({ shown: true, on: false })
    expect(userScriptsSwitch({ permissions: [{ id: 'tabs' }] }, {}, 'default', A).shown).toBe(false)
    const profiles = withExtensionUserScripts({}, 'work', A, true)
    expect(userScriptsSwitch(facts, profiles, 'work', A).on).toBe(true)
    expect(userScriptsSwitch(facts, profiles, 'default', A).on).toBe(false)
    expect(withExtensionUserScripts(profiles, 'work', A, false)).toEqual({})
  })

  it('is read from a saved file as well-formed ids only', () => {
    expect(cleanProfileOverrides({ work: { userScriptExtensions: [A, A, 'x', 3] }, home: { userScriptExtensions: 'abc' } })).toEqual({ work: { userScriptExtensions: [A] } })
  })

  it('goes through the reducer, which only a real `true` and well-formed ids change', () => {
    const ctx = { now: 1, newId: () => 'id' }
    const state = createInitialState(ctx)
    const on = reduce(state, { type: 'extension/set-user-scripts', profileId: 'default', extensionId: A, allowed: true }, ctx)
    expect(on.settings.profiles).toEqual({ default: { userScriptExtensions: [A] } })
    expect(reduce(state, { type: 'extension/set-user-scripts', profileId: 'default', extensionId: 'nope', allowed: true }, ctx)).toBe(state)
    expect(reduce(state, { type: 'extension/set-user-scripts', profileId: 'default', extensionId: A, allowed: 'yes' as unknown as boolean }, ctx)).toBe(state)
    // The Extensions page reads the choice, and nothing else of the profile.
    const settings = { ...on.settings, profiles: { default: { userScriptExtensions: [A], downloadDir: '/private' } } }
    const shown = internalSnapshot({ state: { settings }, extensions: [], platform: 'darwin' }, false).state.settings
    expect(shown.profiles).toEqual({ default: { userScriptExtensions: [A] } })
  })

  it('is a request of the Extensions page with exactly its keys', () => {
    const request = { op: 'set-user-scripts', profileId: 'default', extensionId: A, allowed: true }
    expect(parseExtensionsRequest(request)).toEqual(request)
    for (const bad of [{ ...request, allowed: 'yes' }, { ...request, extra: 1 }, { ...request, extensionId: 'nope' }, { ...request, profileId: '__proto__' }]) expect(parseExtensionsRequest(bad)).toBeNull()
  })
})
