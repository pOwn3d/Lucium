// The mark of the package, read beside the executable (platform/linux-install.ts): what tells a .rpm from a .deb, both under /opt. The reading of the disk is played,
// since a test cannot write under /opt.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const disk = vi.hoisted(() => ({ read: vi.fn() }))
vi.mock('node:fs', async (original) => ({ ...(await original<typeof import('node:fs')>()), readFileSync: disk.read }))

const { join } = await import('node:path')
const { currentLinuxInstall } = await import('./linux-install')

const real = { platform: Object.getOwnPropertyDescriptor(process, 'platform')!, execPath: Object.getOwnPropertyDescriptor(process, 'execPath')! }
const runningFrom = (execPath: string): void => void Object.defineProperty(process, 'execPath', { value: execPath, configurable: true })
const fails = (code: string) => () => {
  throw Object.assign(new Error(code), { code })
}

beforeEach(() => {
  disk.read.mockReset()
  Object.defineProperty(process, 'platform', { value: 'linux' })
  vi.stubEnv('APPIMAGE', '')
})
afterEach(() => {
  Object.defineProperty(process, 'platform', real.platform)
  Object.defineProperty(process, 'execPath', real.execPath)
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

// Each case runs from a folder of its own: the mark is read once per executable.
describe('currentLinuxInstall: the mark of the package', () => {
  it('is a .rpm when resources/package-format says so, read once', () => {
    runningFrom('/opt/LuciumRpm/lucium')
    disk.read.mockReturnValue('rpm\n')
    expect(currentLinuxInstall()).toEqual({ packaging: 'rpm' })
    expect(currentLinuxInstall()).toEqual({ packaging: 'rpm' })
    expect(disk.read).toHaveBeenCalledOnce()
    expect(disk.read).toHaveBeenCalledWith(join('/opt/LuciumRpm', 'resources', 'package-format'), 'utf8')
  })

  it('is the .deb without the file, and says nothing of it', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    runningFrom('/opt/LuciumDeb/lucium')
    disk.read.mockImplementation(fails('ENOENT'))
    expect(currentLinuxInstall()).toEqual({ packaging: 'deb' })
    expect(log).not.toHaveBeenCalled()
  })

  it('is no package when the file cannot be read, and the log says which file', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    runningFrom('/opt/LuciumLocked/lucium')
    disk.read.mockImplementation(fails('EACCES'))
    expect(currentLinuxInstall()).toEqual({ packaging: null })
    expect(log).toHaveBeenCalledOnce()
    expect(String(log.mock.calls[0]![0])).toContain(join('/opt/LuciumLocked', 'resources', 'package-format'))
  })
})
