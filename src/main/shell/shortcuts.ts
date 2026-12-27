// Runs the actions of the Shortcuts app (rules and threat model in shared/shortcuts.ts) and answers each on its pasteboard. No Electron here:
// the box, the pasteboard and the tabs come in through `ShortcutsHost`, so each rule is tested with stand-ins (shortcuts.test.ts).

import { AutomationLimiter } from '@shared/automation-url'
import {
  parseShortcutRequest,
  shortcutReplyId,
  shortcutReplyName,
  shortcutSpace,
  SHORTCUT_CONFIRM_MS,
  SHORTCUT_REPLY_TTL_MS,
  type ReadableTab,
  type ShortcutRefusal,
  type ShortcutReply
} from '@shared/shortcuts'

export interface ShortcutsHost {
  /** The setting `urlAutomation`, read at each request. */
  enabled(): boolean
  locked(): boolean
  openTab(url: string): void
  newTab(): void
  spaces(): readonly { id: string; name: string }[]
  /** Selects the space without bringing Lucium to the front: the Focus changed, the person asked for no window. */
  showSpace(id: string): void
  /** The tabs that may be read (shared/shortcuts.ts, `shortcutTabs`). */
  tabs(): ReadableTab[]
  /** The native box: true on an explicit yes only; `signal` closes it. */
  confirm(count: number, signal: AbortSignal): Promise<boolean>
  write(name: string, text: string): void
  release(name: string): void
  now(): number
}

export class Shortcuts {
  private asking = false
  /** The pasteboards that still hold an answer, with the timer that takes it off. */
  private readonly pending = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(
    private readonly host: ShortcutsHost,
    private readonly limiter: AutomationLimiter = new AutomationLimiter()
  ) {}

  /** Nothing of the address is logged, and no title either: a tab may be private to the person. */
  async handle(raw: string): Promise<void> {
    const id = shortcutReplyId(raw)
    if (id === null) return console.warn('[shortcuts] refused (malformed)')
    // Past the limit nothing is written either: a flood must not fill the pasteboard server.
    if (!this.limiter.allow(this.host.now())) return console.warn('[shortcuts] refused (rate)')
    this.answer(shortcutReplyName(id), await this.run(raw))
  }

  private refused(reason: ShortcutRefusal): ShortcutReply {
    console.warn(`[shortcuts] refused (${reason})`)
    return { ok: false, reason }
  }

  private closed(): ShortcutRefusal | null {
    if (!this.host.enabled()) return 'disabled'
    return this.host.locked() ? 'locked' : null
  }

  private async run(raw: string): Promise<ShortcutReply> {
    const closed = this.closed()
    if (closed) return this.refused(closed)
    const request = parseShortcutRequest(raw)
    if (!request) return this.refused('invalid')
    if (request.action === 'open') this.host.openTab(request.url)
    else if (request.action === 'new-tab') this.host.newTab()
    else if (request.action === 'focus') this.showSpace(request.space)
    else return this.readTabs()
    return { ok: true }
  }

  private showSpace(name: string): void {
    const id = shortcutSpace(this.host.spaces(), name)
    if (id === null) console.warn('[shortcuts] the Focus filter names no space')
    else this.host.showSpace(id)
  }

  private async readTabs(): Promise<ShortcutReply> {
    if (this.asking) return this.refused('busy')
    this.asking = true
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), SHORTCUT_CONFIRM_MS)
    // Taken before the question: a tab opened while the box is up was never announced, so it is never given.
    let announced: ReadableTab[]
    try {
      announced = this.host.tabs()
      const yes = await this.host.confirm(announced.length, abort.signal)
      if (!yes || abort.signal.aborted) return this.refused('declined')
    } catch (error) {
      console.error('[shortcuts] the confirmation could not be asked:', error)
      return this.refused('declined')
    } finally {
      clearTimeout(timer)
      this.asking = false
    }
    // Lucium may have been locked, or the setting switched off, while the box was up.
    const closed = this.closed()
    if (closed) return this.refused(closed)
    // The list announced, less what may no longer be read: closed, or moved to a space that is locked.
    const readable = new Set(this.host.tabs().map((tab) => tab.id))
    return { ok: true, tabs: announced.filter((tab) => readable.has(tab.id)).map(({ title, url }) => ({ title, url })) }
  }

  private answer(name: string, reply: ShortcutReply): void {
    try {
      this.host.write(name, JSON.stringify(reply))
    } catch (error) {
      console.error('[shortcuts] the answer could not be written:', error)
      return
    }
    this.pending.set(name, setTimeout(() => this.release(name), SHORTCUT_REPLY_TTL_MS))
    this.pending.get(name)?.unref?.()
  }

  /** At the quit of Lucium: the timers die with it, and an answer nobody took would stay on its pasteboard. */
  dispose(): void {
    for (const name of [...this.pending.keys()]) this.release(name)
  }

  private release(name: string): void {
    clearTimeout(this.pending.get(name))
    this.pending.delete(name)
    try {
      this.host.release(name)
    } catch (error) {
      console.error('[shortcuts] an answer could not be taken off its pasteboard:', error)
    }
  }
}
