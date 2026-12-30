// The sessions kept on disk (a profile, a tab container) watch for a worker that never became active; the private ones, in memory only, need not.

import { expect, it, vi } from 'vitest'
import { FakeProfileSession, inertEngine, madeSessions } from '../profile-made.test-support'

const pages = vi.hoisted(() => [] as unknown[])
vi.mock('electron', async () => ({ ...(await (await import('../profile-made.test-support')).profileElectron()), webContents: { getAllWebContents: () => pages } }))
vi.mock('electron-chrome-extensions', async () => ({ ElectronChromeExtensions: (await import('../profile-made.test-support')).realLibrary() }))
vi.mock('electron-chrome-web-store', () => ({}))
const { ElectronEngine } = await import('./electron-engine')

it('activates the waiting worker of a profile and of a container, from a page of that very session', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  const engine = Object.assign(Object.create(ElectronEngine.prototype) as object, inertEngine({ scopes: new Map(), containerScopes: new Map(), scopeCounter: 0, privateMedia: { install: () => undefined }, routeScope: () => undefined })) as unknown as {
    ensureProfile(id: string): unknown
    openEphemeral(windowId: string): unknown
    openContainer(containerId: string, windowId: string): unknown
  }
  madeSessions.set('ephemeral-1', Object.assign(new FakeProfileSession('ephemeral-1'), { isPersistent: () => false }))
  engine.ensureProfile('rec')
  engine.openContainer('bank', 'w1')
  engine.openEphemeral('w1')
  const started: string[] = []
  for (const [partition, session] of madeSessions) {
    Object.assign(session.serviceWorkers, { startWorkerForScope: async () => void started.push(partition) })
    const page = (of: object, answer: boolean) => ({ session: of, isDestroyed: () => false, getURL: () => 'https://files.example/dl/1', executeJavaScriptInIsolatedWorld: async () => answer })
    // The same site is open in another session, where its worker is well.
    pages.splice(0, pages.length, page({}, false), page(session, true))
    session.serviceWorkers.emit('registration-completed', {}, { scope: 'https://files.example/sw/' })
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  expect(started.toSorted()).toEqual(['persist:container-bank', 'persist:profile-rec'])
})
