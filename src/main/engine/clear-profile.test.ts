import { keptOrigins } from '@shared/clear-all'
import { describe, expect, it, vi } from 'vitest'
import { clearProfileSession, type ClearableSession } from './clear-profile'
import type { JarCookie } from './cookie-book'

const jarCookie = (domain: string, name = 'sid'): JarCookie => ({ name, value: 'secret', domain, hostOnly: !domain.startsWith('.'), path: '/', secure: true, session: false })

function fakeSession(jar: JarCookie[], failing: string[] = []) {
  const clearData = vi.fn(async (_options: Record<string, unknown>) => undefined)
  const remove = vi.fn(async (url: string, _name: string) => {
    if (failing.some((host) => url.includes(host))) throw new Error('locked')
    return undefined
  })
  const clearStorageData = vi.fn(async (_options: { origin: string }) => undefined)
  const session: ClearableSession = { clearData, clearStorageData, cookies: { get: async () => jar, remove, flushStore: async () => undefined } }
  return { session, clearData, clearStorageData, remove }
}

describe('erasing a profile session', () => {
  it('wipes everything in one call, as before, when no site is spared', async () => {
    const { session, clearData, remove } = fakeSession([jarCookie('exemple.org')])
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: [] })
    expect(clearData).toHaveBeenCalledTimes(1)
    expect(clearData).toHaveBeenCalledWith({})
    expect(remove).not.toHaveBeenCalled()
  })

  it('still spares the origins of the extensions when no site is spared', async () => {
    const { session, clearData } = fakeSession([])
    await clearProfileSession(session, { extensionOrigins: ['chrome-extension://abc'], keepHosts: [] })
    expect(clearData).toHaveBeenCalledWith({ excludeOrigins: ['chrome-extension://abc'] })
  })

  it('spares the storage of the listed sites: their origins are excluded, and the cookies are not wiped by origin', async () => {
    const { session, clearData } = fakeSession([])
    await clearProfileSession(session, { extensionOrigins: ['chrome-extension://abc'], keepHosts: ['exemple.org'] })
    const options = clearData.mock.calls[0]![0] as { excludeOrigins: string[]; dataTypes: string[] }
    expect(options.excludeOrigins).toEqual(['chrome-extension://abc', 'https://exemple.org', 'http://exemple.org', 'https://www.exemple.org', 'http://www.exemple.org'])
    expect(options.dataTypes).not.toContain('cookies')
    expect(options.dataTypes).toContain('localStorage')
  })

  it('removes the cookies of every site but the listed ones (subdomains of a listed site included)', async () => {
    const { session, remove } = fakeSession([jarCookie('.exemple.org'), jarCookie('app.exemple.org', 'a'), jarCookie('.autre.net', 'b'), jarCookie('banque.fr', 'c')])
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: ['exemple.org'] })
    expect(remove.mock.calls.map((call) => call[1])).toEqual(['b', 'c'])
  })

  it('says so when a cookie could not be removed, instead of reporting an erasure that did not happen', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const { session } = fakeSession([jarCookie('.autre.net')], ['autre.net'])
      await expect(clearProfileSession(session, { extensionOrigins: [], keepHosts: ['exemple.org'] })).rejects.toThrow(/1/)
    } finally {
      error.mockRestore()
    }
  })
})

// The licences of protected video are in no data type: only an erasure that names an origin reaches them.
describe('the video licences of an erasure that lists its data types', () => {
  const origins = (mock: ReturnType<typeof fakeSession>['clearStorageData']) => mock.mock.calls.map((call) => call[0].origin)

  it('go origin by origin for every site that is not spared, when a site is spared', async () => {
    const { session, clearStorageData } = fakeSession([jarCookie('.autre.net'), jarCookie('.exemple.org')])
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: ['app.exemple.org'], storageHosts: ['video.test', 'sub.app.exemple.org', 'exemple.org'] })
    // Neither the spared site, nor its subdomain, nor its parent domain is named: that call would take their cookies.
    expect(origins(clearStorageData)).toEqual(['https://autre.net', 'http://autre.net', 'https://video.test', 'http://video.test'])
  })

  it('go too when the cache box is unticked, the cookies read before they are erased', async () => {
    const jar = [jarCookie('.autre.net')]
    const { session, clearData, clearStorageData } = fakeSession(jar)
    clearData.mockImplementation(async () => void jar.splice(0))
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: [], only: 'siteData', storageHosts: ['video.test'] })
    expect(origins(clearStorageData)).toEqual(['https://autre.net', 'http://autre.net', 'https://video.test', 'http://video.test'])
  })

  it('need no such call when everything goes, or the cache alone', async () => {
    const { session, clearStorageData } = fakeSession([jarCookie('.autre.net')])
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: [], storageHosts: ['video.test'] })
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: ['exemple.org'], only: 'cache', storageHosts: ['video.test'] })
    expect(clearStorageData).not.toHaveBeenCalled()
  })
})

describe('erasing only what was ticked', () => {
  it('spares the extensions and the listed sites when only the cache goes', async () => {
    const { session, clearData } = fakeSession([])
    await clearProfileSession(session, { extensionOrigins: ['chrome-extension://ext'], keepHosts: ['exemple.org'], only: 'cache' })
    expect(clearData.mock.calls).toEqual([[{ excludeOrigins: ['chrome-extension://ext', ...keptOrigins(['exemple.org'])], dataTypes: ['cache'] }]])
  })

  it('leaves the cache when only the site data goes and sites are spared', async () => {
    const { session, clearData } = fakeSession([])
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: ['exemple.org'], only: 'siteData' })
    expect((clearData.mock.calls[0]![0] as { dataTypes: string[] }).dataTypes).not.toContain('cache')
  })

  it('empties the cache and nothing else', async () => {
    const { session, clearData, remove } = fakeSession([jarCookie('exemple.org')])
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: [], only: 'cache' })
    expect(clearData.mock.calls).toEqual([[{ dataTypes: ['cache'] }]])
    expect(remove).not.toHaveBeenCalled()
  })

  it('takes the cookies and the storage of the sites, and leaves the cache', async () => {
    const { session, clearData } = fakeSession([])
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: [], only: 'siteData' })
    const types = (clearData.mock.calls[0]![0] as { dataTypes: string[] }).dataTypes
    expect(types).toContain('cookies')
    expect(types).toContain('localStorage')
    expect(types).not.toContain('cache')
    expect(types).not.toContain('downloads')
  })

  it('still spares the listed sites when only the site data goes', async () => {
    const { session, clearData, remove } = fakeSession([jarCookie('.exemple.org'), jarCookie('.autre.net', 'b')])
    await clearProfileSession(session, { extensionOrigins: [], keepHosts: ['exemple.org'], only: 'siteData' })
    expect((clearData.mock.calls[0]![0] as { dataTypes: string[] }).dataTypes).not.toContain('cookies')
    expect(remove.mock.calls.map((call) => call[1])).toEqual(['b'])
  })
})
