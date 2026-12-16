import { afterEach, describe, expect, it, vi } from 'vitest'

const contextBridge = { executeInMainWorld: vi.fn() }
vi.mock('electron', () => ({ contextBridge }))

/** The preload as it loads: what it hands to the main world is what the page runs. */
async function preload(): Promise<() => void> {
  vi.resetModules()
  await import('./private-passkeys')
  return (contextBridge.executeInMainWorld.mock.lastCall as [{ func: () => void }])[0].func
}
const mainWorld = await preload()

afterEach(() => vi.unstubAllGlobals())

function page() {
  const asked: unknown[] = []
  class CredentialsContainer {
    create(options?: unknown): Promise<unknown> {
      asked.push(options)
      return Promise.resolve('made')
    }
  }
  const PublicKeyCredential = { isUserVerifyingPlatformAuthenticatorAvailable: () => Promise.resolve(true) }
  vi.stubGlobal('CredentialsContainer', CredentialsContainer)
  vi.stubGlobal('PublicKeyCredential', PublicKeyCredential)
  mainWorld()
  return { asked, credentials: new CredentialsContainer(), PublicKeyCredential }
}

describe('the pages of a private window', () => {
  it('creates a passkey on a security key or a phone, never on this Mac, whatever the site asks', async () => {
    const { asked, credentials } = page()
    const site = { publicKey: { challenge: 'c', authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required' } } }
    await expect(credentials.create(site)).resolves.toBe('made')
    await credentials.create({ publicKey: { challenge: 'd' } })
    expect(asked).toEqual([
      { publicKey: { challenge: 'c', authenticatorSelection: { authenticatorAttachment: 'cross-platform', residentKey: 'required' } } },
      { publicKey: { challenge: 'd', authenticatorSelection: { authenticatorAttachment: 'cross-platform' } } }
    ])
    // What the page passed is not changed under its feet.
    expect(site.publicKey.authenticatorSelection.authenticatorAttachment).toBe('platform')
  })

  it('says this Mac has no authenticator of its own, and leaves the other credentials alone', async () => {
    const { asked, credentials, PublicKeyCredential } = page()
    await expect(PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()).resolves.toBe(false)
    const password = { password: { id: 'a' } }
    await credentials.create(password)
    expect(asked[0]).toBe(password)
  })

  it('says why when the main world cannot be reached', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    contextBridge.executeInMainWorld.mockImplementationOnce(() => {
      throw new Error('no world')
    })
    vi.resetModules()
    await import('./private-passkeys')
    expect(warn).toHaveBeenCalledWith('[lucium] passkeys of this private window could not be kept off this Mac:', 'no world')
    warn.mockRestore()
  })
})
