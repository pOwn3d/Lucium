import { describe, expect, it, vi } from 'vitest'

const run = vi.hoisted(() => vi.fn((_file: string, _args: string[], _options: unknown, done: (error: null, stdout: string) => void) => done(null, 'lucium.desktop')))
vi.mock('node:child_process', () => ({ execFile: run }))
vi.mock('electron', () => ({ app: {}, shell: {} }))
vi.mock('../runtime', () => ({ isBuiltApp: () => true }))

import { systemDefaultBrowserPorts } from './default-browser-ports'

describe('the calls behind the default browser of Linux', () => {
  it('runs xdg-settings by its full path, whatever the PATH holds', async () => {
    const ports = systemDefaultBrowserPorts()
    await ports.linuxWebBrowser()
    await ports.setLinuxWebBrowser('lucium.desktop')
    expect(run.mock.calls.map((call) => call[0])).toEqual(['/usr/bin/xdg-settings', '/usr/bin/xdg-settings'])
  })

  it('knows it runs from an AppImage by APPIMAGE', () => {
    vi.stubEnv('APPIMAGE', '/home/a/Lucium.AppImage')
    expect(systemDefaultBrowserPorts().appImage).toBe(true)
    vi.stubEnv('APPIMAGE', '')
    expect(systemDefaultBrowserPorts().appImage).toBe(false)
    vi.unstubAllEnvs()
  })
})
