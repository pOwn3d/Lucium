// The extensions of a private context or of a container (ephemeral-scope.ts): none is loaded there and none is listed. The handle is the engine
// such a window or tab talks to, so this refusal is what keeps a folder of the person, or one installed from the store, out of its session.
import { describe, expect, it, vi } from 'vitest'
import type { ElectronEngine, Scope } from './electron-engine'

vi.mock('electron', () => ({ app: { isPackaged: false }, session: {} }))

const { EphemeralScope } = await import('./ephemeral-scope')

describe('the extensions of a private context or a container', () => {
  // An engine that has extensions and would load more: nothing of it may show through the handle.
  const load = vi.fn()
  const uninstall = vi.fn()
  const installed = [{ id: 'abcdefghijklmnopabcdefghijklmnop', name: 'Vault', enabled: true, profileId: 'default' }]
  const host = { loadExtension: load, uninstallExtension: uninstall, listExtensions: () => installed, listAllExtensions: () => installed } as unknown as ElectronEngine
  const handle = new EphemeralScope(host, { key: 'ephemeral:1', prefix: 'ephemeral:1/', windowId: 'w1', session: {} } as unknown as Scope)

  it('loads and removes none', async () => {
    const engine = handle as unknown as { loadExtension: (profileId: string, path: string) => Promise<unknown>; uninstallExtension: (profileId: string, id: string) => Promise<void> }
    await expect(engine.loadExtension('default', '/ext')).rejects.toThrow('Extensions do not run in a private window')
    await expect(engine.uninstallExtension('default', installed[0]!.id)).rejects.toThrow('Extensions do not run in a private window')
    expect(load).not.toHaveBeenCalled()
    expect(uninstall).not.toHaveBeenCalled()
  })

  it('lists none, whatever the profiles hold', () => {
    expect(handle.listExtensions()).toEqual([])
    expect(handle.listAllExtensions()).toEqual([])
  })
})
