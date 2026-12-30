// The error journal kept on this machine (`lucium-errors.log` of the data folder), so that a report written after a crash can say what happened. Nothing
// is sent: the person attaches it, through Aide › Signaler un problème…, or not.
//
// It is safe by construction rather than by redaction. No text that comes with a failure is copied: a message can name a site (`getaddrinfo ENOTFOUND
// shop.example`), carry a token or the words of a page, and no filter catches every shape of those. An entry is made of words from closed lists only
// (the tag of the line, the class and the code of the error) and of places in the files of the running code (file, line, column), read from the stack of
// an Error object and never from a text. Function names are left out: V8 names a function after the key that holds it, which can be a site.
// Nothing is written while a private window is open, the file is bounded, and « Tout effacer » removes it.

import { readFileSync, rmSync, statSync } from 'node:fs'
import { constants } from 'node:os'
import { basename, join, resolve, sep } from 'node:path'
import { replaceFileDurably } from './durable-write'
import { JOURNAL_TAGS } from './error-journal-tags'

export const JOURNAL_NAME = 'lucium-errors.log'
/** The file keeps its newest lines, up to this many characters. */
export const JOURNAL_MAX = 64 * 1024
/** Each entry rewrites the file: a launch that loops on an error stops writing here. */
export const JOURNAL_WRITES_MAX = 200
/** The places of the thrown error that are kept, the closest to the failure first. */
export const JOURNAL_FRAMES_MAX = 6

const TAG = /^\[([a-z][a-z -]{0,30})\]/
const CLASSES = ['Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'EvalError', 'URIError', 'AggregateError', 'AbortError', 'TimeoutError', 'SystemError']
// The codes of the system (`EACCES`, `ENOSPC`…), and the two of a name that does not resolve.
const CODES = [...Object.keys(constants.errno), 'ENOTFOUND', 'EAI_AGAIN']
const OWN_FILE = /^[\w.-]{1,80}\.[cm]?[jt]s$/

// What a line of the file may look like. A line of another shape (written by an earlier version, which kept messages, or by hand) is neither shown in a
// report nor written back.
const TIME = String.raw`\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z`
const PLACE = String.raw`[\w.-]{1,80}\.[cm]?[jt]s:\d{1,7}:\d{1,7}`
const ENTRY = new RegExp(String.raw`^${TIME} (?:\[(?:${JOURNAL_TAGS.join('|')})\]|-)(?: (?:${CLASSES.join('|')}))?(?: (?:${CODES.join('|')}))?(?: at ${PLACE})*(?: via ${PLACE})?$`)
const LAUNCH = new RegExp(String.raw`^--- ${TIME} Lucium [\w.+-]{1,40} \(Electron [\w.+-]{1,40}, \w{1,10} \w{1,10}\)$`)

const isJournalLine = (line: string): boolean => ENTRY.test(line) || LAUNCH.test(line)

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    // No such file, or a path the system refuses: not a place of the running code, so it is not written. Nothing is lost that the console does not have.
    return false
  }
}

/** The place of a line of a stack (`at fn (/…/out/main/index.js:12:3)`), or null when it is not in a file of the running code (`root`). */
function placeOf(line: string, root: string): string | null {
  const found = /^\s*at (?:.*? \()?(.+):(\d{1,7}):(\d{1,7})\)?$/.exec(line)
  if (!found) return null
  const [, location = '', row, column] = found
  const path = resolve(location.replace(/^file:\/\//, ''))
  const file = basename(path)
  if (!path.startsWith(`${resolve(root)}${sep}`) || !OWN_FILE.test(file) || !isFile(path)) return null
  return `${file}:${row}:${column}`
}

/**
 * The frames of the stack of an error, without its head. The head is the message, which may span lines that look like places. A message changed after
 * the error was thrown is not found in its stack: nothing of that stack is read then, since where the old message ends is unknown.
 */
function framesOf(error: Error): string {
  const stack = typeof error.stack === 'string' ? error.stack : ''
  const message: unknown = error.message
  if (message === '') return stack
  if (typeof message !== 'string') return ''
  const at = stack.indexOf(message)
  return at < 0 ? '' : stack.slice(at + message.length)
}

/** What an entry says of a failure, without its time. `args` are those of `console.error`, `caller` the stack of the line that called it. */
export function describeFailure(args: readonly unknown[], root: string, caller = ''): string {
  const named = typeof args[0] === 'string' ? TAG.exec(args[0])?.[1] : undefined
  const tag = named !== undefined && JOURNAL_TAGS.includes(named) ? `[${named}]` : '-'
  let kind = ''
  let code = ''
  let stack = ''
  for (const value of args) {
    if (!(value instanceof Error)) continue
    kind ||= CLASSES.includes(value.name) ? value.name : 'Error'
    const own = (value as NodeJS.ErrnoException).code
    if (typeof own === 'string' && CODES.includes(own)) code ||= own
    stack ||= framesOf(value)
  }
  const places = (text: string): string[] => text.split('\n').flatMap((line) => placeOf(line, root) ?? [])
  const thrown = places(stack).slice(0, JOURNAL_FRAMES_MAX)
  const written = places(caller)[0]
  return [tag, kind, code, ...thrown.map((place) => `at ${place}`), written ? `via ${written}` : ''].filter(Boolean).join(' ')
}

export interface JournalEnv {
  /** The data folder. */
  dir: string
  /** The folder of the running code of the main process: only the places in its files are written. */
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
