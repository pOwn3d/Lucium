// Linux marks no downloaded file and asks nothing at its opening: Lucium asks itself before opening one that can run, and never opens such a file
// by itself after « Ouvrir sans l'enregistrer ».

import { describe, expect, it, vi } from 'vitest'
import type { DownloadInfo } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../platform', async (load) => ({ ...(await load<typeof import('../platform')>()), currentPlatform: () => ({ id: 'linux' }) }))
vi.mock('node:fs', async (load) => ({ ...(await load<typeof import('node:fs')>()), existsSync: () => true }))
const ui = vi.hoisted(() => ({ confirmOpen: vi.fn(async () => false), openFile: vi.fn(async () => '') }))
vi.mock('./download-ui', async (load) => ({ ...(await load<typeof import('./download-ui')>()), downloadUi: () => ui }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const row = (filename: string): DownloadInfo => ({ id: 'd', filename, url: 'https://files.example/', path: `/home/a/${filename}`, state: 'completed', receivedBytes: 1, totalBytes: 1, startedAt: 1 })

function browser(filename: string) {
  const fake = fakeBrowser({ store: { get: () => ({ settings: { openWithMemory: false, openWithApps: {} } }) } })
  fake.self['leader'] = { downloads: [row(filename)] }
  return fake.self
}

describe('opening a download on Linux', () => {
  it('asks before a file that can run, and opens nothing on a no', async () => {
    await shell['openDownload']!.call(browser('tool.deb'), 'd')
    expect(ui.confirmOpen).toHaveBeenCalledTimes(1)
    expect(ui.openFile).not.toHaveBeenCalled()
  })

  it('asks nothing for an ordinary file', async () => {
    ui.confirmOpen.mockClear()
    ui.openFile.mockClear()
    await shell['openDownload']!.call(browser('photo.png'), 'd')
    expect(ui.confirmOpen).not.toHaveBeenCalled()
    expect(ui.openFile).toHaveBeenCalledTimes(1)
  })

  it('never hands to the system a package opened without keeping', async () => {
    ui.openFile.mockClear()
    await shell['openTemporary']!.call(browser('tool.deb'), row('tool.deb'))
    expect(ui.openFile).not.toHaveBeenCalled()
  })
})
