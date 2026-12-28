// The failures that would otherwise leave no trace: a start-up that throws ends the application before any window, and what nothing caught
// disappears with the process. A few lines are kept in a file of the data folder; nothing is sent anywhere. No address, host, path or mail address
// is written: the failure of a private window must not leave the name of a site on the disk.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { redactLogLine } from '@shared/log-redaction'
import { replaceFileDurably } from './durable-write'

export const FATAL_LOG_NAME = 'lucium-errors.log'
/** The file keeps its end only. */
export const FATAL_LOG_MAX = 64 * 1024

const ADDRESS = /\b[a-z][a-z0-9+.-]*:\/\/\S*/gi

export function appendFatal(dataDir: string, text: string, now = new Date()): void {
  const path = join(dataDir, FATAL_LOG_NAME)
  try {
    let before = ''
    try {
      before = readFileSync(path, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[main] the journal of the failures cannot be read; it starts again:', error)
    }
    const line = `${now.toISOString()} ${redactLogLine(text.replace(ADDRESS, '<address>')).replace(/\s*\n\s*/g, ' ⏎ ')}\n`
    replaceFileDurably(path, (before + line).slice(-FATAL_LOG_MAX))
  } catch (error) {
    console.warn('[main] the failure could not be written to the journal:', error)
  }
}
