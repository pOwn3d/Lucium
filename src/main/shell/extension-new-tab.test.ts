// A new tab (⌘T, the button, an address of automation) shows the page of the extension the person gave it to, and the command bar otherwise.

import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', async () => (await import('../engine/electron-page.test-support')).electronStub({}))
const { BrowserOverlay } = await import('./browser-overlay')
const { createInitialState } = await import('@shared/sidebar')
const { BrowserMedia } = await import('./browser-media')
const { ExtensionShims } = await import('./extension-shims')
const { parseExtensionsRequest } = await import('@shared/extension-page')

const EXT = 'a'.repeat(32)
const REQUEST = { panel: 'commandbar', mode: 'new', initial: '' } as const
const STOPPED = 'went on to the command bar'

function open(options: { given?: boolean; path?: string; private?: boolean; request?: object } = {}) {
  const state = createInitialState({ now: 1, newId: () => Math.random().toString() })
  if (options.given !== false) state.settings.profiles = { default: { newTabExtension: EXT } }
  const dispatch = vi.fn()
  const window = Object.assign(Object.create(BrowserOverlay.prototype), {
    tooltipWindow: { hide: () => {} },
    zapping: false,
    overlayRequest: null,
    isPrivate: () => options.private === true,
    // The first thing the overlay asks once the new tab is not an extension's: reaching it says the bar goes on.
    isWindowLocked: () => false,
    store: { get: () => state },
    engine: { newTabPageOf: () => ('path' in options ? options.path : 'n.html') },
    openedBy: (_by: string, run: () => void) => run(),
    dispatch
  })
  try {
    window.openOverlay(options.request ?? REQUEST)
  } catch {
    return STOPPED
  }
  return dispatch.mock.calls[0]?.[0] ?? STOPPED
}

describe('the new tab given to an extension', () => {
  it('opens its page', () => {
    expect(open()).toEqual({ type: 'tab/open', url: `chrome-extension://${EXT}/n.html`, container: null, allowExtensionPages: true })
  })
  it('leaves the command bar otherwise', () => {
    expect(open({ given: false })).not.toMatchObject({ type: 'tab/open' })
    expect(open({ path: undefined })).not.toMatchObject({ type: 'tab/open' })
    expect(open({ private: true })).not.toMatchObject({ type: 'tab/open' })
    expect(open({ request: { ...REQUEST, mode: 'current' } })).not.toMatchObject({ type: 'tab/open' })
    expect(open({ request: { ...REQUEST, initial: 'abc' } })).not.toMatchObject({ type: 'tab/open' })
  })
})

describe('the agreement of the person', () => {
  it('is asked for by a well formed request of the page only', () => {
    const request = { op: 'set-new-tab', profileId: 'default', extensionId: EXT, allowed: true }
    expect(parseExtensionsRequest(request)).toEqual(request)
    expect(parseExtensionsRequest({ ...request, allowed: 'yes' })).toBeNull()
    expect(parseExtensionsRequest({ ...request, more: 1 })).toBeNull()
  })
  it('goes with the extension: one that comes back has to be allowed again', () => {
    const dispatch = vi.fn()
    const forget = (BrowserMedia.prototype as any).forgetTabCaptureConsent
    forget.call({ store: { get: () => ({ settings: { profiles: { default: { newTabExtension: EXT } } } }) }, dispatch }, 'default', EXT)
    expect(dispatch).toHaveBeenCalledWith({ type: 'extension/set-new-tab', profileId: 'default', extensionId: EXT, allowed: false })
  })
})

describe('the switch of the data of the person', () => {
  it('covers the reading list', async () => {
    const handle = ExtensionShims.prototype.handle
    const shims = { store: { get: () => ({ settings: { extensionDataApis: false } }) } }
    await expect(handle.call(shims as never, { api: 'readingList', method: 'query', args: [{}] } as never)).rejects.toThrow('chrome.readingList est désactivé dans Lucium')
  })
})
