// The stand-in host as the engine checks install it, started for real by the launcher of Lucium on the system of the run: no window, no network.

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { NativeHosts } from './shell/native-messaging'
import { processLines, writeStandInHost } from './smoke-native-host-kit'
import { currentPlatform } from './platform'

const EXT = 'a'.repeat(32)

describe('the stand-in native host of the engine checks', () => {
  it('is found by its command line among the processes of the machine', async () => {
    // Unique to this run: a shell that shows the text of this file would otherwise carry the marker too.
    const marker = `lucium-marker-${process.pid}-${Date.now()}`
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', marker], { stdio: 'ignore' })
    try {
      await once(child, 'spawn')
      await vi.waitFor(() => expect(processLines().filter((line) => line.includes(marker)).map((line) => Number(line.split(/\s+/)[0]))).toEqual([child.pid]), { timeout: 20_000, interval: 200 })
    } finally {
      child.kill()
    }
  }, 30_000)

  it('is run by the development binary as Node when the machine has none, and says so', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const dir = mkdtempSync(join(tmpdir(), 'lucium-host-'))
    try {
      const path = writeStandInHost(dir, 'probe-host', 'host.cjs', () => {
        throw new Error('not found')
      })
      const content = readFileSync(path, 'utf8')
      expect(content).toContain('ELECTRON_RUN_AS_NODE=1')
      expect(content).toContain(process.execPath)
      expect(warned).toHaveBeenCalledWith(expect.stringContaining('no Node on the PATH'), 'not found')
    } finally {
      warned.mockRestore()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('answers a message through the launcher, with the origin of the extension as its argument', async () => {
    // A space in the folder: the batch file of Windows is started through a command line.
    const root = mkdtempSync(join(tmpdir(), 'lucium host '))
    try {
      const dir = join(root, 'NativeMessagingHosts')
      mkdirSync(dir)
      const path = writeStandInHost(dir, 'probe-host', join(__dirname, '../../compat/native-host-probe/host.cjs'))
      writeFileSync(join(dir, 'com.lucium.probe_host.json'), JSON.stringify({ name: 'com.lucium.probe_host', description: 'test', path, type: 'stdio', allowed_origins: [`chrome-extension://${EXT}/`] }))
      const hosts = new NativeHosts({ dirs: () => [dir], deliver: () => {}, platform: currentPlatform().id })
      await expect(hosts.sendOnce(EXT, 'com.lucium.probe_host', { text: 'héllo' })).resolves.toMatchObject({ echo: { text: 'héllo' }, argv: [`chrome-extension://${EXT}/`] })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
    // Starts three programs (where, the batch file, Node): on a loaded Windows runner this went past the 5 s of the default.
  }, 30_000)
})
