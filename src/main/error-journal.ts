// The error journal kept on this machine (`lucium-errors.log` of the data folder), so that a report written after a crash can say what happened. Nothing
// is sent: the person attaches it, through Aide › Signaler un problème…, or not.
//
// It is safe by construction rather than by redaction. No message is ever written: a message can name a site (`getaddrinfo ENOTFOUND shop.example`),
// carry a token or the words of a page, and no filter catches every shape of those. An entry holds only what the code of Lucium is made of: the tag of
// the line (`[history]`), the class and the code of the error, and the places in the code (function, file, line) it went through and was written from.
// Nothing is written while a private window is open, the file is bounded, and « Tout effacer » removes it.

import { readFileSync, rmSync } from 'node:fs'
import { basename, join } from 'node:path'
import { replaceFileDurably } from './durable-write'

export const JOURNAL_NAME = 'lucium-errors.log'
/** The file keeps its newest lines, up to this many characters. */
export const JOURNAL_MAX = 64 * 1024
/** Each entry rewrites the file: a launch that loops on an error stops writing here. */
export const JOURNAL_WRITES_MAX = 200
/** The places of the thrown error that are kept, the closest to the failure first. */
export const JOURNAL_FRAMES_MAX = 6

const TAG = /^\[([a-z][a-z-]{0,30})\]/
const CLASS = /^(?:[A-Z][A-Za-z]{0,38})?(?:Error|Exception)$/
const CODE = /^[A-Z][A-Z0-9_]{1,59}$/
const FUNCTION = /^(?:async )?(?:new )?[\w$.<>[\] ]{1,80}$/
const NODE_FILE = /^node:[\w/.-]{1,80}$/
const OWN_FILE = /^[\w.-]{1,80}\.[cm]?[jt]s$/

// What a line of the file may look like. A line of another shape (written by an earlier version, which kept messages, or by hand) is neither shown in a
// report nor written back.
const TIME = String.raw`\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z`
const PLACE = String.raw`(?:(?:async )?(?:new )?[\w$.<>[\] ]{1,80} \((?:node:[\w/.-]{1,80}|[\w.-]{1,83}):\d+:\d+\)|(?:node:[\w/.-]{1,80}|[\w.-]{1,83}):\d+:\d+)`
const ENTRY = new RegExp(String.raw`^${TIME} (?:\[[a-z][a-z-]{0,30}\]|-)(?: (?:[A-Z][A-Za-z]{0,38})?(?:Error|Exception))?(?: [A-Z][A-Z0-9_]{1,59})?(?: at ${PLACE})*(?: via ${PLACE})?$`)
const LAUNCH = new RegExp(String.raw`^--- ${TIME} Lucium [\w.+-]{1,40} \(Electron [\w.+-]{1,40}, \w{1,10} \w{1,10}\)$`)

const isJournalLine = (line: string): boolean => ENTRY.test(line) || LAUNCH.test(line)

/** The place of a line of a stack (`at fn (/…/out/main/index.js:12:3)`), or null when it is not in Lucium's own code (`root`) nor in Node. */
function placeOf(line: string, root: string): string | null {
  const found = /^\s*at (?:(.*?) \()?(.+):(\d+):(\d+)\)?$/.exec(line)
  if (!found) return null
  const [, name, location = '', row, column] = found
  let file: string
  if (NODE_FILE.test(location)) file = location
  else {
    const path = location.replace(/^file:\/\//, '')
    if (!path.startsWith(`${root}/`) && !path.startsWith(`${root}\\`)) return null
    file = basename(path.replace(/\\/g, '/'))
    if (!OWN_FILE.test(file)) return null
  }
  const at = `${file}:${row}:${column}`
  return name !== undefined && FUNCTION.test(name) ? `${name} (${at})` : at
}

/** What an entry says of a failure, without its time. `args` are those of `console.error`, `caller` the stack of the line that called it. */
export function describeFailure(args: readonly unknown[], root: string, caller = ''): string {
  const tag = typeof args[0] === 'string' ? (TAG.exec(args[0])?.[0] ?? '-') : '-'
  let kind = ''
  let code = ''
  let stack = ''
  for (const value of args) {
    if (value instanceof Error) {
      kind ||= CLASS.test(value.name) ? value.name : 'Error'
      const own = (value as NodeJS.ErrnoException).code
      if (typeof own === 'string' && CODE.test(own)) code ||= own
      // The head of a stack is the message, which may span lines that look like places: it is cut off before the places are read.
      const head = String(value)
      stack ||= value.stack?.startsWith(head) ? value.stack.slice(head.length) : (value.stack ?? '')
    } else if (typeof value === 'string' && value.includes('\n    at ')) {
      // The stack already turned into text (rejection-log.ts `describeReason`).
      const named = /^([A-Za-z]{0,44}(?:Error|Exception))\b/.exec(value)?.[1]
      if (named && CLASS.test(named)) kind ||= named
      stack ||= value
    }
  }
  const places = (text: string): string[] => text.split('\n').flatMap((line) => placeOf(line, root) ?? [])
  const thrown = places(stack).slice(0, JOURNAL_FRAMES_MAX)
  const written = places(caller).find((place) => !place.includes('node:'))
  return [tag, kind, code, ...thrown.map((place) => `at ${place}`), written ? `via ${written}` : ''].filter(Boolean).join(' ')
}

export interface JournalEnv {
  /** The data folder. */
  dir: string
  /** The folder of the running code of the main process: only the places under it are written. */
  root: string
  version: string
  electron: string
  /** True while nothing may be written (a private window is open). */
  quiet(): boolean
  now?: () => number
}

export class ErrorJournal {
  private env: JournalEnv | null = null
  private earlier: string[] = []
  private writes = 0
  private launchSaid = false
  private last = ''

  /** Reads what the earlier launches left, before this one writes anything. */
  open(env: JournalEnv): void {
    this.env = env
    this.writes = 0
    this.launchSaid = false
    this.last = ''
    this.earlier = this.read()
  }

  /** The lines of the earlier launches, oldest first. */
  previous(): string[] {
    return [...this.earlier]
  }

  /** Writes one failure. Never throws: a journal that cannot be written is said on the console, with `warn` so that it does not come back here. */
  add(args: readonly unknown[], caller?: string): void {
    const env = this.env
    if (!env || this.writes >= JOURNAL_WRITES_MAX) return
    try {
      if (env.quiet()) return
      const what = describeFailure(args, env.root, caller)
      if (what === this.last) return
      const time = new Date((env.now ?? Date.now)()).toISOString()
      const lines = this.read()
      if (!this.launchSaid) lines.push(`--- ${time} Lucium ${env.version} (Electron ${env.electron}, ${process.platform} ${process.arch})`)
      lines.push(`${time} ${what}`)
      let size = lines.reduce((sum, line) => sum + line.length + 1, 0)
      while (size > JOURNAL_MAX) size -= lines.shift()!.length + 1
      replaceFileDurably(join(env.dir, JOURNAL_NAME), `${lines.join('\n')}\n`)
      this.writes++
      this.launchSaid = true
      this.last = what
    } catch (error) {
      console.warn('[journal] the failure could not be written:', error)
    }
  }

  /** Removes the file (« Tout effacer », « Effacer le journal »). Throws when it is still there. */
  erase(): void {
    this.earlier = []
    this.launchSaid = false
    this.last = ''
    if (!this.env) return
    const path = join(this.env.dir, JOURNAL_NAME)
    rmSync(`${path}.tmp`, { force: true })
    rmSync(path, { force: true })
  }

  private read(): string[] {
    if (!this.env) return []
    try {
      return readFileSync(join(this.env.dir, JOURNAL_NAME), 'utf8').split('\n').filter(isJournalLine)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[journal] the journal cannot be read; it starts again:', error)
      return []
    }
  }
}

/** The journal of this process. */
export const errorJournal = new ErrorJournal()
