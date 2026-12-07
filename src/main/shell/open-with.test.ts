import { EventEmitter } from 'node:events'
import type { spawn } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'
import { applicationRefusal, carriesInternetMark, launchDetached, openWithApplication, type LaunchOptions, type OpenWithDeps } from './open-with'

const APP = '/Applications/Preview.app'
const FILE = '/Users/me/Downloads/doc.pdf'

function deps(over: Partial<OpenWithDeps> = {}): OpenWithDeps & { calls: Array<[string, string[]]> } {
  const calls: Array<[string, string[]]> = []
  return {
    calls,
    platform: 'darwin',
    home: '/home/me',
    fromInternet: () => false,
    launch: async () => Promise.reject(new Error('macOS never launches this way')),
    inspect: () => ({ file: true, folder: false, link: false, mode: 0o644 }),
    isFolder: () => true,
    exists: () => true,
    run: async (command, args) => void calls.push([command, args]),
    ...over
  }
}

describe('openWithApplication', () => {
  it('runs open -a with the application and the file, without a shell', async () => {
    const d = deps()
    expect(await openWithApplication(APP, FILE, 'application/pdf', d)).toEqual({ ok: true })
    expect(d.calls).toEqual([['/usr/bin/open', ['-a', APP, FILE]]])
  })

  it('refuses an application that is not a bundle path', async () => {
    for (const app of ['/bin/sh', 'Preview.app', '/Applications/../bin/x.app', '', null, 3]) {
      const d = deps()
      expect((await openWithApplication(app, FILE, undefined, d)).ok, String(app)).toBe(false)
      expect(d.calls).toEqual([])
    }
  })

  it('refuses a bundle that is not on the disk or has no Info.plist', async () => {
    const missing = deps({ isFolder: () => false })
    expect(await openWithApplication(APP, FILE, undefined, missing)).toEqual({ ok: false, reason: `${APP} is not an application` })
    const noPlist = deps({ exists: () => false })
    expect((await openWithApplication(APP, FILE, undefined, noPlist)).ok).toBe(false)
    expect(missing.calls.length + noPlist.calls.length).toBe(0)
  })

  it('never hands over a file whose type can run, by its name or by what the server said', async () => {
    for (const [file, mime] of [['/d/run.sh', undefined], ['/d/Setup.PKG', undefined], ['/d/photo.jpg', 'application/x-sh'], ['/d/noextension', undefined], ['/d/x.command', 'text/plain']] as const) {
      const d = deps()
      const outcome = await openWithApplication(APP, file, mime, d)
      expect(outcome.ok, file).toBe(false)
      expect(d.calls, file).toEqual([])
    }
  })

  it('refuses a file that is a link, a folder, missing, or has an execute bit', async () => {
    const cases: Array<ReturnType<OpenWithDeps['inspect']>> = [{ file: true, folder: false, link: true, mode: 0o644 }, { file: false, folder: true, link: false, mode: 0o755 }, null, { file: true, folder: false, link: false, mode: 0o755 }]
    for (const found of cases) {
      const d = deps({ inspect: () => found })
      expect((await openWithApplication(APP, FILE, undefined, d)).ok, JSON.stringify(found)).toBe(false)
      expect(d.calls).toEqual([])
    }
  })

  it('refuses a path that is not absolute or holds a control character', async () => {
    for (const file of ['doc.pdf', '../doc.pdf', '/a\nb.pdf', 5]) expect((await openWithApplication(APP, file, undefined, deps())).ok, String(file)).toBe(false)
  })

  it('reports the failure of the command instead of throwing', async () => {
    const d = deps({ run: async () => Promise.reject(new Error('open: exited with 1')) })
    expect(await openWithApplication(APP, FILE, undefined, d)).toEqual({ ok: false, reason: 'open: exited with 1' })
  })
})

/** A system other than macOS: what is launched is recorded with its options, and `run` (the macOS way) must never be called. */
function offMac(platform: 'win32' | 'linux', over: Partial<OpenWithDeps> = {}) {
  const launched: Array<[string, string[], LaunchOptions]> = []
  const d = deps({
    platform,
    run: async () => Promise.reject(new Error('open is of macOS')),
    launch: async (command, args, options) => void launched.push([command, args, options]),
    ...over
  })
  return Object.assign(d, { launched })
}

const EXE = 'C:\\Program Files\\Reader\\Reader.exe'
const WIN_FILE = 'C:\\Users\\me\\Downloads\\a b & calc;$(x).pdf'
const ENTRY = '/usr/share/applications/org.gnome.Evince.desktop'
const LINUX_FILE = '/home/me/Downloads/a b & calc;$(x).pdf'
const SYSTEMS = [
  { platform: 'win32', app: EXE, file: WIN_FILE, folder: 'C:\\Users\\me\\Downloads\\' },
  { platform: 'linux', app: ENTRY, file: LINUX_FILE, folder: '/home/me/Downloads/' }
] as const

describe('openWithApplication on Windows', () => {
  it('starts the chosen .exe with the file as its one argument, from the folder of the program', async () => {
    const d = offMac('win32')
    expect(await openWithApplication(EXE, WIN_FILE, 'application/pdf', d)).toEqual({ ok: true })
    expect(d.launched).toEqual([[EXE, [WIN_FILE], { cwd: 'C:\\Program Files\\Reader', awaitExit: false }]])
  })

  it('refuses a path that is not a program on a drive', async () => {
    for (const app of ['Reader.exe', 'C:Reader.exe', '\\\\server\\share\\x.exe', '\\\\?\\C:\\x.exe', 'C:\\a\\..\\x.exe', 'C:\\a\\.\\x.exe', 'C:\\a\\x.bat', 'C:\\a\\x.cmd', 'C:\\a\\x.lnk', 'C:\\a\\x.exe.', 'C:\\a\\x.exe ', 'C:\\a\\doc.txt:x.exe', 'C:/a/x.exe', 'C:\\a\n\\x.exe', 'C:\\a\\.exe', ENTRY, '/Applications/Preview.app']) {
      const d = offMac('win32')
      expect((await openWithApplication(app, WIN_FILE, undefined, d)).ok, app).toBe(false)
      expect(d.launched, app).toEqual([])
    }
  })

  it('refuses a program that takes the file as code, whatever the case of its name', async () => {
    for (const name of ['cmd', 'PowerShell', 'pwsh', 'wscript', 'cscript', 'mshta', 'rundll32', 'regedit', 'msiexec', 'python3.12', 'pythonw', 'node']) {
      const d = offMac('win32')
      expect((await openWithApplication(`C:\\Windows\\${name}.exe`, WIN_FILE, undefined, d)).ok, name).toBe(false)
      expect(d.launched, name).toEqual([])
    }
  })

  it('refuses a program that came from the internet', async () => {
    const d = offMac('win32', { fromInternet: () => true })
    expect(await openWithApplication(EXE, WIN_FILE, undefined, d)).toEqual({ ok: false, reason: `${EXE} was downloaded from the internet` })
    expect(d.launched).toEqual([])
  })

  it('refuses a file named through a hidden stream or ending where Windows would cut it', async () => {
    for (const file of ['C:\\d\\a.exe:x.pdf', 'C:\\d\\run.exe.', 'C:\\d\\run.exe ', 'a.pdf', 'C:\\d\\a\r.pdf']) {
      const d = offMac('win32')
      expect((await openWithApplication(EXE, file, undefined, d)).ok, file).toBe(false)
      expect(d.launched, file).toEqual([])
    }
  })
})

describe('openWithApplication on Linux', () => {
  it('hands the entry and the file to gio launch, without a shell', async () => {
    for (const entry of [ENTRY, '/home/me/.local/share/applications/mine.desktop']) {
      const d = offMac('linux')
      expect(await openWithApplication(entry, LINUX_FILE, 'application/pdf', d)).toEqual({ ok: true })
      expect(d.launched).toEqual([['/usr/bin/gio', ['launch', entry, LINUX_FILE], { cwd: '/home/me', awaitExit: true }]])
    }
  })

  it('refuses an entry that is not installed: a download, another folder, a step out', async () => {
    for (const app of ['/home/me/Downloads/invoice.desktop', '/tmp/x.desktop', '/usr/share/applications/sub/x.desktop', '/usr/share/applications/../../../tmp/x.desktop', 'x.desktop', '/usr/share/applications/x.sh', '/usr/share/applications/a\n.desktop', '/usr/bin/evince', EXE]) {
      const d = offMac('linux')
      expect((await openWithApplication(app, LINUX_FILE, undefined, d)).ok, app).toBe(false)
      expect(d.launched, app).toEqual([])
    }
  })

  it('says that gio is missing, and starts nothing', async () => {
    const d = offMac('linux', { exists: (path) => path !== '/usr/bin/gio' })
    expect(await openWithApplication(ENTRY, LINUX_FILE, undefined, d)).toEqual({ ok: false, reason: '/usr/bin/gio is missing', code: 'no-gio' })
    expect(d.launched).toEqual([])
  })
})

describe.each(SYSTEMS)('openWithApplication on $platform: refusals', ({ platform, app, file, folder }) => {
  const plain = { file: true, folder: false, link: false, mode: 0o644 }

  it('never hands over a file whose type can run or installs', async () => {
    for (const name of ['setup.exe', 'run.bat', 'x.ps1', 'x.sh', 'x.desktop', 'x.lnk', 'x.hta', 'x.scr', 'help.chm', 'x.msc', 'x.wsh', 'x.deb', 'x.msix', 'x.flatpakref', 'noextension']) {
      const d = offMac(platform)
      expect((await openWithApplication(app, folder + name, undefined, d)).ok, name).toBe(false)
      expect(d.launched, name).toEqual([])
    }
    const d = offMac(platform)
    expect((await openWithApplication(app, file, 'application/x-msdownload', d)).ok).toBe(false)
  })

  it('refuses a file that is a link, a folder, missing or executable', async () => {
    for (const found of [{ ...plain, link: true }, { ...plain, file: false, folder: true }, null, { ...plain, mode: 0o755 }]) {
      const d = offMac(platform, { inspect: (path) => (path === file ? found : plain) })
      expect((await openWithApplication(app, file, undefined, d)).ok, JSON.stringify(found)).toBe(false)
      expect(d.launched).toEqual([])
    }
  })

  it('refuses an application that is a link, a folder or missing', async () => {
    for (const found of [{ ...plain, link: true }, { ...plain, file: false, folder: true }, null]) {
      const d = offMac(platform, { inspect: (path) => (path === app ? found : plain) })
      expect(await openWithApplication(app, file, undefined, d)).toEqual({ ok: false, reason: `${app} is not an application` })
      expect(d.launched).toEqual([])
    }
  })

  it('reports the failure of the launch instead of throwing', async () => {
    const d = offMac(platform, { launch: async () => Promise.reject(new Error('refused by the system')) })
    expect(await openWithApplication(app, file, undefined, d)).toEqual({ ok: false, reason: 'refused by the system' })
  })
})

describe('applicationRefusal', () => {
  it('lets through what each system opens with', () => {
    expect(applicationRefusal('/Applications/Preview.app', deps())).toBeNull()
    expect(applicationRefusal(EXE, offMac('win32'))).toBeNull()
    expect(applicationRefusal(ENTRY, offMac('linux'))).toBeNull()
  })
})

describe('carriesInternetMark', () => {
  const failing = (code: string) => () => {
    throw Object.assign(new Error(code), { code })
  }

  it('reads the zone of the download', () => {
    const read = vi.fn(() => '[ZoneTransfer]\r\nZoneId=3\r\n')
    expect(carriesInternetMark(EXE, read)).toBe(true)
    expect(read).toHaveBeenCalledWith(`${EXE}:Zone.Identifier`)
    expect(carriesInternetMark(EXE, () => '[ZoneTransfer]\r\nZoneId=1\r\n')).toBe(false)
  })

  it('is no mark when there is none, and a mark when it cannot be read', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(carriesInternetMark(EXE, failing('ENOENT'))).toBe(false)
    expect(carriesInternetMark(EXE, failing('EACCES'))).toBe(true)
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})

describe('launchDetached', () => {
  function started() {
    const child = Object.assign(new EventEmitter(), { unref: vi.fn(), kill: vi.fn() })
    const start = vi.fn(() => child) as unknown as typeof spawn
    return { child, start }
  }

  it('starts apart, with no shell and no time limit that would kill the program', async () => {
    vi.useFakeTimers()
    const { child, start } = started()
    const done = launchDetached('C:\\x.exe', ['a & b'], { cwd: 'C:\\', awaitExit: false }, start)
    child.emit('spawn')
    await done
    vi.advanceTimersByTime(3_600_000)
    expect(start).toHaveBeenCalledWith('C:\\x.exe', ['a & b'], { cwd: 'C:\\', detached: true, stdio: 'ignore', shell: false })
    expect(child.unref).toHaveBeenCalled()
    expect(child.kill).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('fails when the program cannot start, or when gio ends with an error', async () => {
    const first = started()
    const noStart = launchDetached('x', [], { cwd: '/', awaitExit: false }, first.start)
    first.child.emit('error', new Error('ENOENT'))
    await expect(noStart).rejects.toThrow('ENOENT')
    const second = started()
    const failed = launchDetached('/usr/bin/gio', [], { cwd: '/', awaitExit: true }, second.start)
    second.child.emit('spawn')
    second.child.emit('exit', 1, null)
    await expect(failed).rejects.toThrow('/usr/bin/gio ended with 1')
    const third = started()
    const fine = launchDetached('/usr/bin/gio', [], { cwd: '/', awaitExit: true }, third.start)
    third.child.emit('exit', 0, null)
    await expect(fine).resolves.toBeUndefined()
  })

  it('leaves running, and says so, a command that has not ended in time', async () => {
    vi.useFakeTimers()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { child, start } = started()
    const done = launchDetached('/usr/bin/gio', [], { cwd: '/', awaitExit: true }, start)
    vi.advanceTimersByTime(15_000)
    await expect(done).resolves.toBeUndefined()
    expect(child.kill).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
    vi.useRealTimers()
  })
})
