// « Démarrer » on the Extensions page (extension-dev.ts `startWorker`): a stopped service worker is started on the session of its profile and
// the details then say it runs. The session is the one of profile-made.test-support.ts, with the two calls a start reads.

import { describe, expect, it, vi } from 'vitest'
import type { Session } from 'electron'
import type { ExtensionInfo } from '@shared/ipc'
import { FakeProfileSession } from '../profile-made.test-support'
import { ExtensionDev, ExtensionDevError } from './extension-dev'

vi.mock('electron', () => ({ app: { on: vi.fn(), off: vi.fn() }, nativeImage: {}, webContents: { getAllWebContents: () => [] } }))

const A = 'a'.repeat(32)
const SCOPE = `chrome-extension://${A}/`

function setup(manifest: unknown = { manifest_version: 3, background: { service_worker: 'sw.js' } }, loaded = true) {
  const session = new FakeProfileSession('persist:default')
  const running: Record<number, { scope: string }> = {}
  const startWorkerForScope = vi.fn(async (scope: string) => {
    running[1] = { scope }
    return {}
  })
  Object.assign(session.serviceWorkers, { startWorkerForScope, getAllRunning: () => running })
  const info: ExtensionInfo = { id: A, name: 'Dev', version: '1.0', profileId: 'default', source: 'unpacked', enabled: true }
  const dev = new ExtensionDev({
    sources: () => [{ profileId: 'default', session: session as unknown as Session }],
    known: () => [{ info, path: '/nowhere', manifest }],
    isLoaded: () => loaded,
    workerRunning: () => Object.values(running).some((worker) => worker.scope === SCOPE),
    unload: () => undefined,
    load: async () => info,
    forgetFolder: () => undefined,
    grantedOf: () => ({ permissions: [], origins: [] }),
    revokeGranted: () => false
  })
  return { dev, startWorkerForScope }
}

describe('starting a stopped service worker', () => {
  it('starts it on the session of the profile: « Arrêté » becomes « Actif »', async () => {
    const { dev, startWorkerForScope } = setup()
    expect((await dev.details())[0]!.workerRunning).toBe(false)
    await dev.startWorker('default', A)
    expect(startWorkerForScope).toHaveBeenCalledWith(SCOPE)
    expect((await dev.details())[0]!.workerRunning).toBe(true)
  })

  it('refuses an extension that is not loaded, or that has no service worker, without asking the engine', async () => {
    for (const t of [setup(undefined, false), setup({ manifest_version: 3 })]) {
      await expect(t.dev.startWorker('default', A)).rejects.toBeInstanceOf(ExtensionDevError)
      expect(t.startWorkerForScope).not.toHaveBeenCalled()
    }
  })
})
