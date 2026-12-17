// A host registered as a batch file on Windows, as Chrome's own sample is: what is spawned. No disk: the manifest and the program are stand-ins, so that
// the paths of Windows are read on every system.

import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { NATIVE_ERRORS } from '@shared/native-messaging'
import type { PlatformId } from '@shared/platform'
import { NativeHosts, type PortEvent } from './native-messaging'

let program = ''
vi.mock('node:fs/promises', () => ({ realpath: async (path: string) => path, stat: async () => ({ isFile: () => true }) }))
vi.mock('./bounded-file', () => ({
  readBoundedText: async () => ({ ok: true, text: JSON.stringify({ name: 'com.example.host', description: 'x', path: program, type: 'stdio', allowed_origins: [`chrome-extension://${'a'.repeat(32)}/`] }) })
}))

const EXT = 'a'.repeat(32)
const CMD = 'C:\\Windows\\System32\\cmd.exe'

async function start(path: string, platform: PlatformId = 'win32') {
  program = path
  const spawned: Array<{ file: string; args: string[]; verbatim: boolean | undefined }> = []
  const events: PortEvent[] = []
  const spawn = ((file: string, args: string[], options: { windowsVerbatimArguments?: boolean }) => {
    spawned.push({ file, args, verbatim: options.windowsVerbatimArguments })
    return Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), exitCode: null, kill: () => true })
  }) as never
  const hosts = new NativeHosts({ dirs: () => ['C:\\Users\\me\\NativeMessagingHosts'], deliver: (_extension, _port, event) => void events.push(event), spawn, platform, env: () => ({ ComSpec: CMD }) })
  hosts.connect(EXT, 'com.example.host', 'p')
  await vi.waitFor(() => expect(spawned.length + events.length).toBeGreaterThan(0))
  return { spawned, events }
}

describe('a native host that is a batch file', () => {
  it('is started through the command interpreter on Windows, its path and the origin each between quotes', async () => {
    for (const path of ['C:\\Program Files\\Tool & Co\\host.bat', 'C:\\Tool\\HOST.CMD']) {
      const { spawned, events } = await start(path)
      expect(events).toEqual([])
      expect(spawned).toEqual([{ file: CMD, args: ['/d', '/v:off', '/s', '/c', `""${path}" "chrome-extension://${EXT}/""`], verbatim: true }])
    }
  })

  it('is not started when its path would be rewritten by the interpreter: the port ends as a host that did not start', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { spawned, events } = await start('C:\\Tool\\%TEMP%\\host.bat')
    expect(spawned).toEqual([])
    expect(events).toEqual([{ type: 'disconnect', error: NATIVE_ERRORS.startFailed }])
    expect(warned).toHaveBeenCalledWith(expect.stringContaining('%TEMP%'))
    warned.mockRestore()
  })

  it('leaves a program, and every host off Windows, started by its path', async () => {
    expect((await start('C:\\Tool\\host.exe')).spawned).toEqual([{ file: 'C:\\Tool\\host.exe', args: [`chrome-extension://${EXT}/`], verbatim: undefined }])
    expect((await start('/opt/tool/host.bat', 'linux')).spawned).toEqual([{ file: '/opt/tool/host.bat', args: [`chrome-extension://${EXT}/`], verbatim: undefined }])
  })
})
