import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, win32 } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { peWithVersion } from '@shared/pe-version.test-support'
import { onWindows } from '../windows.test-support'
import { APP_NAME_MAX } from './app-names'
import { windowsAppNames } from './windows-names'

const root = mkdtempSync(join(tmpdir(), 'lucium-windows-names-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

let warn: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => warn.mockRestore())

const registry = (...paths: string[]): string =>
  paths.map((path, i) => `[HKEY_LOCAL_MACHINE\\SOFTWARE\\Clients\\StartMenuInternet\\${i}\\shell\\open\\command]\r\n@="${path.replaceAll('\\', '\\\\')}"\r\n`).join('\r\n')
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const FIREFOX = 'C:\\Program Files\\Mozilla Firefox\\firefox.exe'

let folders = 0
/** The names found when these executables, by file name, stand for the registered paths. */
const namesOf = (files: Record<string, Buffer | null>, paths: string[], ids = ['edge', 'firefox']) => {
  const folder = join(root, `${++folders}`)
  mkdirSync(folder)
  // null: a folder where the executable should be.
  for (const [file, content] of Object.entries(files)) content === null ? mkdirSync(join(folder, file)) : writeFileSync(join(folder, file), content)
  return windowsAppNames(ids, { exportKey: async (key) => (key.hive === 'HKLM' && key.view === 64 ? registry(...paths) : null), local: (path) => join(folder, win32.basename(path)) })
}

describe('windowsAppNames', () => {
  it('takes ProductName, else FileDescription, bounded, and only for the executable of that browser', async () => {
    const files = { 'msedge.exe': peWithVersion({ ProductName: 'y'.repeat(APP_NAME_MAX * 2) }), 'firefox.exe': peWithVersion({ FileDescription: 'Renard' }) }
    const names = await namesOf(files, [EDGE, FIREFOX], ['edge', 'firefox', 'chrome'])
    expect([...names]).toEqual([
      ['edge', { display: 'y'.repeat(APP_NAME_MAX), short: 'y'.repeat(APP_NAME_MAX) }],
      ['firefox', { display: 'Renard', short: 'Renard' }]
    ])
    // Another folder: another browser, even with the same file name.
    expect(await namesOf(files, ['C:\\Tools\\msedge.exe'])).toEqual(new Map())
    expect(warn).not.toHaveBeenCalled()
  })

  it('prefers the ordinary installation to another one that shares the executable name', async () => {
    const folder = join(root, 'channels')
    mkdirSync(folder)
    writeFileSync(join(folder, 'dev'), peWithVersion({ ProductName: 'Dev' }))
    writeFileSync(join(folder, 'usual'), peWithVersion({ ProductName: 'Usuel' }))
    const names = await windowsAppNames(['firefox'], { exportKey: async () => registry('C:\\Firefox Developer Edition\\firefox.exe', FIREFOX), local: (path) => join(folder, path === FIREFOX ? 'usual' : 'dev') })
    expect(names.get('firefox')?.display).toBe('Usuel')
  })

  it.each([
    ['has no version resource', peWithVersion(null), 'gives no product name'],
    ['is cut short', peWithVersion({ ProductName: 'Coupé' }).subarray(0, 0x420), 'gives no product name'],
    ['has an empty name', peWithVersion({ ProductName: '  ' }), 'gives no product name'],
    ['is not a regular file', null, 'not a regular file']
  ])('gives no name for an executable that %s, and says so', async (_, content, said) => {
    expect(await namesOf({ 'msedge.exe': content }, [EDGE])).toEqual(new Map())
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(said))
  })

  it('gives no name for an executable that is not there, and logs the error with the path', async () => {
    expect(await namesOf({}, [EDGE])).toEqual(new Map())
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('msedge.exe'), expect.objectContaining({ code: 'ENOENT' }))
  })

  it('gives no name when the registry has no such key, silently', async () => {
    expect(await windowsAppNames(['edge'], { exportKey: async () => null })).toEqual(new Map())
    expect(warn).not.toHaveBeenCalled()
  })

  it('logs a part of the registry that cannot be asked, and still reads the others', async () => {
    const folder = join(root, 'partial')
    mkdirSync(folder)
    writeFileSync(join(folder, 'msedge.exe'), peWithVersion({ ProductName: 'Là' }))
    const names = await windowsAppNames(['edge'], {
      exportKey: async (key) => {
        if (key.hive === 'HKCU') throw new Error('refused')
        return registry(EDGE)
      },
      local: () => join(folder, 'msedge.exe')
    })
    expect(names.get('edge')?.display).toBe('Là')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('HKCU'), expect.any(Error))
  })

  // The one check against the real thing: the runner of GitHub has these three browsers installed (windows.yml). A person's machine may not,
  // so it runs there only. What it expects is not a name written in the application: it is what the runner's own browsers answer.
  it.runIf(onWindows && process.env['GITHUB_ACTIONS'] === 'true')('reads the names of the browsers of the Windows runner from its registry', async () => {
    const names = await windowsAppNames(['chrome', 'edge', 'firefox'])
    expect(Object.fromEntries([...names].map(([id, name]) => [id, name.display]))).toEqual({ chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Firefox' })
  }, 30_000)
})
