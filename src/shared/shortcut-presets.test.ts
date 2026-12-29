import { describe, expect, it } from 'vitest'
import { findConflicts } from './keybindings'
import { cleanBindings } from './keybindings'
import { BROWSER_KEYS, hasBrowserKeys, withBrowserKeys, withoutBrowserKeys } from './shortcut-presets'

describe('« Comme les autres navigateurs »', () => {
  it.each(['darwin', 'win32', 'linux'] as const)('shares no press with another command (%s)', (platform) => {
    expect(findConflicts(withBrowserKeys({}), platform)).toEqual(findConflicts({}, platform))
    expect([hasBrowserKeys({}, platform), hasBrowserKeys(withBrowserKeys({}), platform)]).toEqual([false, true])
  })

  it('is what a person could type: the file of the state keeps it whole', () => {
    expect(cleanBindings(withBrowserKeys({}))).toEqual(BROWSER_KEYS)
  })

  it('leaves the other shortcuts of the person, on the way in and on the way back', () => {
    const own = { newTab: 'CmdOrCtrl+Alt+K' }
    expect(withoutBrowserKeys(withBrowserKeys(own))).toEqual(own)
  })
})
