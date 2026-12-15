// `Browser.omniboxInput` and `Browser.omniboxEnter`: who is told what is typed after a keyword, and from where.

import { describe, expect, it, vi } from 'vitest'
import { activeProfileId } from '@shared/profiles'
import { defaultSettings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { shimAllowed } from '@shared/chrome-compat'
import { BrowserCommands } from './browser-commands'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

const EXT = 'a'.repeat(32)

function rig(options: { privateWindow?: boolean; privateTab?: boolean } = {}) {
  const base = createInitialState({ now: 0, newId: () => 'x' })
  const tab = { id: 't', spaceId: base.activeSpaceId, url: 'https://a.example/', title: '', pinned: false, lastActiveAt: 0, createdAt: 0, ...(options.privateTab ? { private: true } : {}) }
  const state = { ...base, tabs: [tab], activeTabBySpace: { [base.activeSpaceId]: 't' }, settings: { ...defaultSettings(), omniboxKeywords: true } }
  const deliver = vi.fn(async () => undefined)
  const engine = { deliverToWorker: deliver, listExtensions: () => [{ id: EXT, name: 'Probe', version: '1', profileId: activeProfileId(state), enabled: true, omniboxKeyword: 'kxp' }] }
  const fake = fakeBrowser({ store: { get: () => state }, engine, isPrivate: () => options.privateWindow === true, windowId: () => 1 })
  const ask = (): Promise<unknown> => methodsOf(BrowserCommands.prototype)['omniboxInput']!.call(fake.self, { extensionId: EXT, text: 'secret' }) as Promise<unknown>
  const enter = (): void => void methodsOf(BrowserCommands.prototype)['omniboxEnter']!.call(fake.self, { extensionId: EXT, text: 'secret', disposition: 'currentTab' })
  return { ask, enter, deliver }
}

describe('what is typed after a keyword', () => {
  it('is told to the extension from an ordinary window on an ordinary tab', async () => {
    vi.useFakeTimers()
    const r = rig()
    const answer = r.ask()
    await vi.runAllTimersAsync()
    await expect(answer).resolves.toEqual({ suggestions: [] })
    expect(r.deliver).toHaveBeenCalledWith(EXT, expect.any(String), 'omnibox', 'onInputChanged', ['secret', expect.any(Number)])
    vi.useRealTimers()
  })

  it.each([{ privateWindow: true }, { privateTab: true }])('is told to no extension with %o', async (where) => {
    const r = rig(where)
    await expect(r.ask()).resolves.toEqual({ suggestions: [] })
    expect(r.deliver).not.toHaveBeenCalled()
  })

  it('is handed to the extension with ↩ from an ordinary window on an ordinary tab', async () => {
    const r = rig()
    r.enter()
    await vi.waitFor(() => expect(r.deliver).toHaveBeenCalledWith(EXT, expect.any(String), 'omnibox', 'onInputEntered', ['secret', 'currentTab']))
  })

  it.each([{ privateWindow: true }, { privateTab: true }])('is handed to no extension with ↩ with %o', (where) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const r = rig(where)
    r.enter()
    expect(r.deliver).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('private'))
    warn.mockRestore()
  })

  it('is answered by an extension that declared a keyword only', () => {
    for (const method of ['suggest', 'setDefaultSuggestion']) {
      expect(shimAllowed({ omnibox: { keyword: 'kxp' } }, 'omnibox', method)).toBe(true)
      expect(shimAllowed({ permissions: ['tabs'] }, 'omnibox', method)).toBe(false)
    }
    expect(shimAllowed({ omnibox: { keyword: 'kxp' } }, 'omnibox', 'other')).toBe(false)
  })
})
