// « Redémarrer » of the About window (board B14) at the door of the main process: only that window restarts into the update.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import type { ScopedIpc } from './ipc-scope'

const installer = vi.hoisted(() => ({ restart: vi.fn(), isReady: () => true, readyVersion: () => '1.1.23' }))
vi.mock('electron', () => new Proxy({} as Record<string | symbol, unknown>, { get: (target, prop) => (prop in target ? target[prop] : {}) }))
vi.mock('./app-update', () => ({ updateInstaller: () => installer }))
vi.mock('./menu-actions', () => ({ checkForUpdates: () => undefined, openDocumentation: () => undefined }))
const { errorJournal } = await import('../error-journal')
const { errorLog } = await import('../error-log')
const { registerAboutIpc } = await import('./about')

function door(trusted: boolean) {
  const sent = new Map<string, (event: { sender: object }) => unknown>()
  const ipc = { on: (channel: string, run: never) => void sent.set(channel, run), handle: (channel: string, run: never) => void sent.set(channel, run) } as unknown as ScopedIpc
  // The browser, the window and the store serve the other channels of the window: none of them is read here.
  registerAboutIpc(ipc, () => trusted, {} as never, {} as never, {} as never)
  return (channel: string) => sent.get(channel)!({ sender: {} })
}

beforeEach(() => installer.restart.mockClear())

describe('the update in the About window', () => {
  it('is told and restarted into', () => {
    const ask = door(true)
    expect(ask(Channel.aboutUpdateState)).toEqual({ kind: 'ready', version: '1.1.23' })
    ask(Channel.aboutRestartUpdate)
    expect(installer.restart).toHaveBeenCalledOnce()
  })

  it('is neither for a page that is not that window', () => {
    const ask = door(false)
    expect(ask(Channel.aboutUpdateState)).toBeNull()
    ask(Channel.aboutRestartUpdate)
    expect(installer.restart).not.toHaveBeenCalled()
  })
})

describe('« Effacer le journal »', () => {
  it('empties the lines in memory and removes the journal of the disk, for a trusted page only', () => {
    const erase = vi.spyOn(errorJournal, 'erase')
    errorLog.add(['[a] x'])
    door(false)(Channel.clearErrorLog)
    expect(erase).not.toHaveBeenCalled()
    expect(errorLog.lines()).toHaveLength(1)
    door(true)(Channel.clearErrorLog)
    expect(erase).toHaveBeenCalledOnce()
    expect(errorLog.lines()).toEqual([])
    erase.mockRestore()
  })
})
