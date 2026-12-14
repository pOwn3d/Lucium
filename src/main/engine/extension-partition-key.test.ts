// chrome.cookies.getPartitionKey through the real engine: only a tab of the extension's own profile, and only sites it has access to.

import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', async () => (await import('./engine-constructed.test-support')).engineElectron())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined, handleCRXProtocol: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { constructEngine } = await import('./engine-constructed.test-support')

const EXT = 'a'.repeat(32)

async function rig() {
  const engine = (await constructEngine()) as any
  engine.shimHandler = vi.fn()
  engine.manifests.set(`default:${EXT}`, { manifest_version: 3, permissions: ['cookies'], host_permissions: ['*://*.example.com/*'], chrome_url_overrides: { newtab: 'n.html' } })
  const top: any = { origin: 'https://example.com', url: 'https://example.com/', parent: null, frameTreeNodeId: 1 }
  const child: any = { origin: 'https://ads.test', url: 'https://ads.test/f', parent: top, frameTreeNodeId: 9 }
  top.framesInSubtree = [top, child]
  engine.pages.set('p', { liveContents: () => ({ id: 5, mainFrame: top }) })
  engine.tabMeta.set(5, { profileId: 'default' })
  const ask = (details: unknown, profileId = 'default') => engine.dispatchShim(EXT, profileId, EXT, 'cookies', 'getPartitionKey', [details], 'worker')
  return { engine, ask }
}

describe('chrome.cookies.getPartitionKey', () => {
  it('answers for a frame of a tab of the profile', async () => {
    const { ask } = await rig()
    await expect(ask({ tabId: 5 })).resolves.toEqual({ partitionKey: { topLevelSite: 'https://example.com', hasCrossSiteAncestor: false } })
    await expect(ask({ tabId: 5, frameId: 8 })).rejects.toThrow('Invalid `frameId`.')
    await expect(ask({ tabId: 6 })).rejects.toThrow('Invalid `tabId`.')
  })

  it('refuses a site the extension has no access to, and another profile', async () => {
    const { engine, ask } = await rig()
    await expect(ask({ frameId: 9 })).rejects.toThrow('No host permissions for cookies at url: "https://ads.test/f".')
    engine.manifests.set(`work:${EXT}`, engine.manifests.get(`default:${EXT}`))
    await expect(ask({ tabId: 5 }, 'work')).rejects.toThrow('Invalid `tabId`.')
  })

  it('offers the new tab page of a loaded extension only', async () => {
    const { engine } = await rig()
    expect(engine.newTabPageOf('default', EXT)).toBe('n.html')
    expect(engine.newTabPageOf('work', EXT)).toBeUndefined()
  })
})
