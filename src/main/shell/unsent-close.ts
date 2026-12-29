// The question before a window closes with pages that hold input not sent (the red button, ⇧⌘W): the pages go with the window, and what was typed in them with
// them. It is the sheet of the quit (shared/quit-decision.ts), asked from the first page on. The main window takes the others with it (windows.ts), so it asks
// for them all; another window asks for its own pages. Nothing is asked, and the window closes at once, when no page was typed in. A quit has its own question.

import { dialog, type Event as ElectronEvent } from 'electron'
import { unsentWindowQuestion } from '@shared/quit-decision'
import { t } from '@shared/i18n'
import type { WindowRecord } from './windows'

export interface UnsentCloseHost {
  quitting(): boolean
  /** Closing this window quits the application: the quit asks. */
  quits(record: WindowRecord): boolean
  /** The private and guest windows, which the main window closes too. */
  privateWindows(): WindowRecord[]
  /** The question about several tabs (close-guard.ts) was answered before this one: it is not asked again by the close that follows. */
  answered(record: WindowRecord): void
}

/** The hosts of the pages that would lose something, or null when there is no page to ask. A private window is told without its sites in the sheet of another one. */
function sitesLostWith(record: WindowRecord, host: UnsentCloseHost): Promise<string[]> | null {
  if (record.kind !== 'main') return record.browser.unsentSites('window')
  const asked = [record.browser.unsentSites('group'), ...host.privateWindows().map((each) => each.browser.unsentSites('window')?.then((sites) => sites.map(() => t('leave.private-page'))) ?? null)]
  const pending = asked.filter((each) => each !== null)
  return pending.length === 0 ? null : Promise.all(pending).then((lists) => lists.flat())
}

export class UnsentCloseGuard {
  /** Windows whose pages were looked at, or whose question was answered: their next `close` goes through. */
  private readonly confirmed = new Set<WindowRecord>()
  private readonly asking = new Set<WindowRecord>()

  constructor(private readonly host: UnsentCloseHost) {}

  watch(record: WindowRecord): void {
    record.win.on('close', (event: ElectronEvent) => this.onClose(record, event))
  }

  private onClose(record: WindowRecord, event: ElectronEvent): void {
    if (event.defaultPrevented) return
    if (this.confirmed.delete(record) || this.host.quitting() || this.host.quits(record)) return
    // The question is already on screen: a second attempt to close does not stack another one.
    if (this.asking.has(record)) return event.preventDefault()
    const sites = sitesLostWith(record, this.host)
    if (sites === null) return
    event.preventDefault()
    this.asking.add(record)
    void this.mayClose(record, sites)
      .catch((error: unknown) => {
        // What was typed is what the question guards: when it cannot be asked, the window stays open, and closing it again asks again.
        console.error(`[unsent] cannot ask about closing window ${record.id}; it stays open:`, error)
        return false
      })
      .then((close) => {
        this.asking.delete(record)
        if (!close || record.win.isDestroyed()) return
        this.confirmed.add(record)
        this.host.answered(record)
        record.win.close()
        // A close another listener held must be asked about again the next time.
        this.confirmed.delete(record)
      })
  }

  private async mayClose(record: WindowRecord, pending: Promise<string[]>): Promise<boolean> {
    const sites = await pending
    if (sites.length === 0) return true
    if (record.win.isDestroyed()) return false
    const content = unsentWindowQuestion(sites)
    const drawn = record.browser.askSheet(content)
    if (drawn) return (await drawn).response === 0
    const { buttons, cancelId, defaultId, title, lines } = content
    const { response } = await dialog.showMessageBox(record.win, { type: 'question', message: title, detail: lines.join('\n'), buttons, cancelId, defaultId })
    return response === 0
  }
}
