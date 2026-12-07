// Hands a downloaded file to an application the user chose ("Ouvrir avec…"): `open -a` on macOS, the chosen `.exe` on Windows, `gio
// launch` of the chosen `.desktop` entry on Linux. The application comes from a dialog or from the saved list, the file from the
// downloads: both are checked again here, right before the call, because the list is a file on disk and the name of the file is the
// page's. Nothing is run through a shell, arguments are always a list, and nothing that could execute is handed over. The `Exec` line of
// a desktop entry is never read here: GLib reads it.

import { execFile, spawn } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, posix, win32 } from 'node:path'
import { isApplicationPath, mayOpenWithApplication } from '@shared/open-with'
import type { PlatformId } from '@shared/platform'
import { currentPlatform } from '../platform'

export type OpenWithOutcome = { ok: true } | { ok: false; reason: string; code?: 'no-gio' }

const GIO = '/usr/bin/gio'
const LAUNCH_TIMEOUT_MS = 15_000

/**
 * Windows programs that take a file as code to run (or to import): a document named by a page must not reach them. A second line of
 * defence behind the choice of the person, not a complete list (a renamed copy is not seen).
 */
const INTERPRETERS = /^(?:cmd|powershell|powershell_ise|pwsh|wscript|cscript|mshta|rundll32|regsvr32|regedit|reg|msiexec|conhost|wt|wsl|bash|sh|py|pyw|python[\d.]*w?|perl|ruby|php|node|java|javaw|msbuild|installutil|forfiles|scriptrunner|pcalua)\.exe$/i

/** The calls this module makes to the system: a seam for the tests that force each refusal and each failure. */
export interface OpenWithDeps {
  platform: PlatformId
  home: string
  /** What the path is, without following a link: null when it does not exist. */
  inspect(path: string): { file: boolean; folder: boolean; link: boolean; mode: number } | null
  /** Whether the path (links followed) is a folder. */
  isFolder(path: string): boolean
  exists(path: string): boolean
  /** Windows: whether the file carries the mark of a download from the internet (or the mark cannot be read). */
  fromInternet(path: string): boolean
  /** macOS: `open`, which returns at once. */
  run(command: string, args: string[]): Promise<void>
  /** Windows and Linux: a program that may stay open for hours, started apart from Lucium and never killed. */
  launch(command: string, args: string[], options: LaunchOptions): Promise<void>
}

export interface LaunchOptions {
  cwd: string
  /** Wait for the command to end and fail on its exit status (`gio launch`), or only for it to start (a program). */
  awaitExit: boolean
}

export function launchDetached(command: string, args: string[], { cwd, awaitExit }: LaunchOptions, start: typeof spawn = spawn): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = start(command, args, { cwd, detached: true, stdio: 'ignore', shell: false })
    let timer: ReturnType<typeof setTimeout> | undefined
    const settle = (failure?: Error): void => {
      clearTimeout(timer)
      child.unref()
      if (failure) reject(failure)
      else resolve()
    }
    child.on('error', (error) => settle(error))
    if (!awaitExit) {
      child.once('spawn', () => settle())
      return
    }
    child.once('exit', (code, signal) => settle(code === 0 ? undefined : new Error(`${command} ended with ${signal ?? code}`)))
    timer = setTimeout(() => {
      // Still running: what it started must not be killed, and there is no failure to report.
      console.warn(`[open-with] ${command} still runs after ${LAUNCH_TIMEOUT_MS} ms; left running`)
      settle()
    }, LAUNCH_TIMEOUT_MS)
  })
}

export function carriesInternetMark(path: string, read: (path: string) => string = (p) => readFileSync(p, 'utf8')): boolean {
  try {
    return /^\s*ZoneId\s*=\s*[34]\s*$/m.test(read(`${path}:Zone.Identifier`))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    console.warn(`[open-with] cannot read the origin of ${path}; refused:`, error)
    return true
  }
}

const realDeps: OpenWithDeps = {
  get platform() {
    return currentPlatform().id
  },
  get home() {
    return homedir()
  },
  inspect: (path) => {
    try {
      const stat = lstatSync(path)
      return { file: stat.isFile(), folder: stat.isDirectory(), link: stat.isSymbolicLink(), mode: stat.mode }
    } catch {
      // A path that cannot be examined is a path that is not there, for the one question asked of it: is it a file I may hand over.
      return null
    }
  },
  isFolder: (path) => {
    try {
      return statSync(path).isDirectory()
    } catch {
      return false
    }
  },
  exists: (path) => existsSync(path),
  fromInternet: (path) => carriesInternetMark(path),
  run: (command, args) =>
    new Promise((resolve, reject) => {
      execFile(command, args, { timeout: LAUNCH_TIMEOUT_MS }, (error) => (error ? reject(error) : resolve()))
    }),
  launch: (command, args, options) => launchDetached(command, args, options)
}

/** Why this application is not one Lucium starts on this system, or null when it is. */
export function applicationRefusal(app: unknown, deps: OpenWithDeps = realDeps): string | null {
  const { platform } = deps
  if (!isApplicationPath(app, platform)) return 'not an application path'
  if (platform === 'darwin') return deps.isFolder(app) && deps.exists(join(app, 'Contents', 'Info.plist')) ? null : `${app} is not an application`
  // Only the entries installed for the system or for the person: a desktop entry anywhere else (a download) is a program in disguise.
  if (platform === 'linux' && !['/usr/share/applications', posix.join(deps.home, '.local/share/applications')].includes(posix.dirname(app))) {
    return `${app} is not in an applications folder`
  }
  if (platform === 'win32' && INTERPRETERS.test(win32.basename(app))) return `${app} runs what it is given`
  const found = deps.inspect(app)
  if (!found || !found.file || found.link) return `${app} is not an application`
  // `open -a` leaves a downloaded application to Gatekeeper; starting an .exe directly would skip SmartScreen.
  if (platform === 'win32' && deps.fromInternet(app)) return `${app} was downloaded from the internet`
  return null
}

/** Opens `file` with `app`. Resolves with the reason in French-free plain text when it did not, for the log and the message. */
export async function openWithApplication(app: unknown, file: unknown, mimeType?: string, deps: OpenWithDeps = realDeps): Promise<OpenWithOutcome> {
  const { platform } = deps
  if (!isApplicationPath(app, platform)) return { ok: false, reason: 'not an application path' }
  const paths = platform === 'win32' ? win32 : posix
  // On Windows a `:` after the drive names a hidden stream of another file.
  if (typeof file !== 'string' || !paths.isAbsolute(file) || /\p{Cc}/u.test(file) || (platform === 'win32' && file.slice(2).includes(':'))) {
    return { ok: false, reason: 'not a file path' }
  }
  if (!mayOpenWithApplication(paths.basename(file), mimeType, platform)) return { ok: false, reason: 'a file of that type is never opened this way' }
  const refused = applicationRefusal(app, deps)
  if (refused !== null) return { ok: false, reason: refused }
  const found = deps.inspect(file)
  if (!found) return { ok: false, reason: 'the file is not there' }
  if (!found.file || found.link) return { ok: false, reason: 'not a plain file' }
  // A program has an execute bit; a downloaded document never does.
  if ((found.mode & 0o111) !== 0) return { ok: false, reason: 'the file is executable' }
  if (platform === 'linux' && !deps.exists(GIO)) return { ok: false, reason: `${GIO} is missing`, code: 'no-gio' }
  try {
    if (platform === 'darwin') await deps.run('/usr/bin/open', ['-a', app, file])
    // The folder of the program as the working folder: never one where a page could have left a library.
    else if (platform === 'win32') await deps.launch(app, [file], { cwd: win32.dirname(app), awaitExit: false })
    else await deps.launch(GIO, ['launch', app, file], { cwd: deps.home, awaitExit: true })
    return { ok: true }
  } catch (error) {
    return { ok: false, reason: String((error as Error).message ?? error) }
  }
}
