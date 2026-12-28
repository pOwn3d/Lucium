// A version that never reaches its window would keep the person out of their own browser: an update installs itself at the quit, and nothing makes a
// copy go back. So the starts that ended abnormally before a window stayed up are counted (a number in a file of the data folder), and after two of
// them the next one asks before it loads anything, with a box of the system. Nothing leaves the machine.

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { t } from '@shared/i18n'

/** The file that holds the number of starts in a row that did not reach a window. */
export const STARTS_FILE = 'unfinished-starts'
/** How many of them before the next start asks. */
export const STARTS_BEFORE_OFFER = 2
/** How long a window has to stay up for a start to count as done. */
export const STARTED_AFTER_MS = 10_000

export interface GuardIo {
  read(path: string): string | null
  write(path: string, text: string): void
  warn(line: string, error: unknown): void
}

export const diskGuardIo: GuardIo = {
  read: (path) => {
    try {
      return readFileSync(path, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  },
  write: (path, text) => writeFileSync(path, text, { mode: 0o600 }),
  warn: (line, error) => console.warn(line, error)
}

/**
 * The start of a run: how many runs before it ended abnormally without a window, and this one counted until `noteStarted`. `abnormal` is what the sign of
 * a clean exit says of the last run (clean-exit.ts): a run that was quit the normal way, however short, starts the count again.
 */
export function noteStart(folder: string, abnormal: boolean, io: GuardIo = diskGuardIo): number {
  const path = join(folder, STARTS_FILE)
  let failed = 0
  try {
    if (abnormal) failed = Math.max(0, Math.trunc(Number(io.read(path) ?? 0)) || 0)
    io.write(path, String(failed + 1))
  } catch (error) {
    io.warn('[startup] cannot count the starts: a version that does not reach its window will offer no help:', error)
  }
  return failed
}

/** This run reached its window: nothing to count against the next one. */
export function noteStarted(folder: string, io: GuardIo = diskGuardIo): void {
  try {
    io.write(join(folder, STARTS_FILE), '0')
  } catch (error) {
    io.warn('[startup] cannot write that this start succeeded: a later one may offer help for nothing:', error)
  }
}

export interface RecoveryDeps {
  ask(options: { type: 'warning'; message: string; detail: string; buttons: string[]; defaultId: number; cancelId: number }): Promise<{ response: number }>
  copy(text: string): void
  dataFolder: string
  downloadPage: string
}

/** The box after starts that failed: whether to load no extension this time, with the address of the download page to hand to another browser. */
export async function offerRecovery(failed: number, deps: RecoveryDeps): Promise<'normal' | 'without-extensions'> {
  if (failed < STARTS_BEFORE_OFFER) return 'normal'
  const { response } = await deps.ask({
    type: 'warning',
    message: t('startup-guard.message'),
    detail: t('startup-guard.detail', { folder: deps.dataFolder, url: deps.downloadPage }),
    buttons: [t('startup-guard.sans-extensions'), t('startup-guard.normalement'), t('startup-guard.copier-adresse')],
    defaultId: 0,
    cancelId: 1
  })
  if (response === 2) deps.copy(deps.downloadPage)
  return response === 1 ? 'normal' : 'without-extensions'
}
