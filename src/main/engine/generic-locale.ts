// The generic time zone and language of the strict fingerprint protection, at the engine level (study: docs/etude-mode-strict-fuseau-langue.md).
// A protected document reads UTC and en-US because the protocol sessions Lucium keeps on its page, frames and dedicated workers ask Chromium for
// it, instead of rewriting functions in the page (which pages got round). Electron-free: the sessions come in as a way to send a command.
//
// What the measures of the study impose here:
//  - the time zone and the locale of `Intl` are held for a whole renderer PROCESS by ONE session, the first that asked: a second session in the
//    same process is answered "ok" for the time zone with no effect of its own, and refused for the locale ("Another locale override is already
//    in effect"). The locale answer therefore tells which session holds a process;
//  - when the holder goes (its session detached, its frame or worker gone), the real values come back for every document of that process until
//    another session asks again. `ProcessLocales` is that coordinator: it knows who holds each process and asks the others again when a holder leaves;
//  - the page must take the commands before its frames and workers: a page that holds stays for the whole document, a worker that holds goes with
//    its document, and the first script of the next one read the real values in the study. The page asks first, and the others are asked after it.
//  - `navigator.language` and the Accept-Language of a session's requests follow its OWN `setUserAgentOverride`: every session is sent all three
//    commands, holder or not. The user agent itself is left as it is (empty `userAgent`; measured unchanged).

/** What a protected document reads. */
export const GENERIC_LOCALE = { timezoneId: 'UTC', locale: 'en-US', acceptLanguage: 'en-US,en' } as const

/** How one session answered: it holds the locale of its process, another session holds it, or the commands failed. */
export type LocaleAnswer = 'held' | 'refused' | 'failed'

/** Sends one command on one session; rejects when it failed. */
export type LocaleSend = (method: string, params: object) => Promise<unknown>

/** The refusal of a second locale in a process that has one (Blink's `InspectorEmulationAgent::setLocaleOverride`). */
const REFUSED = /another locale override is already in effect/i

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * Asks one session for the generic values. The three commands are sent at once, in this order, before anything else is sent on the session
 * (a frame or a worker held at its start is let go by a later command, and must find them read). Never rejects: `onFailure` hears what failed.
 */
export function applyGenericLocale(send: LocaleSend, onFailure: (method: string, error: unknown) => void): Promise<LocaleAnswer> {
  const zone = send('Emulation.setTimezoneOverride', { timezoneId: GENERIC_LOCALE.timezoneId })
  const locale = send('Emulation.setLocaleOverride', { locale: GENERIC_LOCALE.locale })
  const language = send('Emulation.setUserAgentOverride', { userAgent: '', acceptLanguage: GENERIC_LOCALE.acceptLanguage })
  const told = (method: string) => (error: unknown): false => {
    onFailure(method, error)
    return false
  }
  return Promise.all([
    zone.then(() => true, told('Emulation.setTimezoneOverride')),
    locale.then(
      (): LocaleAnswer => 'held',
      (error: unknown): LocaleAnswer => {
        // Expected in every session but the holder of its process: not a failure.
        if (REFUSED.test(messageOf(error))) return 'refused'
        onFailure('Emulation.setLocaleOverride', error)
        return 'failed'
      }
    ),
    language.then(() => true, told('Emulation.setUserAgentOverride'))
  ]).then(([zoneOk, answer, languageOk]) => (zoneOk && languageOk ? answer : 'failed'))
}

/** Takes the generic values back from one session (the page goes to a site left out). The commands of the study's "taken back" variant. */
export function clearGenericLocale(send: LocaleSend, onFailure: (method: string, error: unknown) => void): Promise<void> {
  const sent: Array<[string, object]> = [
    ['Emulation.setTimezoneOverride', { timezoneId: '' }],
    ['Emulation.setLocaleOverride', {}],
    ['Emulation.setUserAgentOverride', { userAgent: '', acceptLanguage: '' }]
  ]
  return Promise.all(sent.map(([method, params]) => send(method, params).then(() => undefined, (error: unknown) => onFailure(method, error)))).then(() => undefined)
}

/** One session that asked for the generic values. */
interface Member {
  /** The renderer process it lives in, or null when the engine cannot tell (a frame of another site has a process of its own). */
  process: string | null
  /** A page is asked before the frames and workers when a process is asked again. */
  page: boolean
  /** Whether its locale command was the one that took, in its process. */
  holds: boolean
  /** Asks it again; answers how it went. */
  ask(): Promise<LocaleAnswer>
}

/**
 * The coordinator of the generic values, one for the engine: the sessions of every page that asked, grouped by renderer process. Sessions of
 * different pages can share a process (two tabs of one site, a frame of a site that another tab shows), so it is not one per page.
 */
export class ProcessLocales {
  private readonly members = new Map<string, Member>()
  /** Asking again is chained: two departures one after the other never ask the same process twice at once. */
  private queue: Promise<void> = Promise.resolve()

  /** `id` asks for the generic values (again, if it already had): its answer says whether it holds its process. */
  join(id: string, member: Omit<Member, 'holds'>): Promise<LocaleAnswer> {
    const entry: Member = { ...member, holds: false }
    const before = this.members.get(id)
    this.members.set(id, entry)
    // A member that held and asks again from another process left the first one: that one is asked again.
    if (before?.holds && before.process !== entry.process) this.reask(before.process, id)
    return this.ask(entry)
  }

  /** `id` no longer asks (its session went, its frame or worker ended, its page went to a site left out). If it held, its process is asked again. */
  leave(id: string): void {
    const member = this.members.get(id)
    if (!member) return
    this.members.delete(id)
    if (member.holds) this.reask(member.process, null)
  }

  /** Every member whose id starts with `prefix` leaves (a page and everything inside it). None of them is asked again: asking is done later, and skips whoever left. */
  leaveAll(prefix: string): void {
    for (const id of [...this.members.keys()]) if (id.startsWith(prefix)) this.leave(id)
  }

  /** Whether `id` is known to hold its process (the tests read it). */
  holds(id: string): boolean {
    return this.members.get(id)?.holds === true
  }

  get size(): number {
    return this.members.size
  }

  private ask(member: Member): Promise<LocaleAnswer> {
    return member.ask().then((answer) => {
      // A member that left or asked again meanwhile is no longer in the map: what is written on it is never read.
      member.holds = answer === 'held'
      return answer
    })
  }

  /**
   * The holder of `process` left: the members that may share it are asked again, the pages first and one after the other, so that a page takes the
   * process before a frame or a worker does. Once one of a known process holds, the others of that process are not asked (they would be refused).
   * A member of an unknown process may share any process, and is always asked: being refused costs it nothing.
   */
  private reask(process: string | null, except: string | null): void {
    const candidates = [...this.members.entries()]
      // A member that holds a process holds another one than the process that lost its holder (one holder per process): it is not asked.
      .filter(([id, m]) => id !== except && !m.holds && (process === null || m.process === null || m.process === process))
      .sort(([, a], [, b]) => Number(b.page) - Number(a.page))
    if (candidates.length === 0) return
    this.queue = this.queue.then(async () => {
      const settled = new Set<string>()
      for (const [id, member] of candidates) {
        // Left (or asked again from elsewhere) since the departure: not this member any more.
        if (this.members.get(id) !== member) continue
        if (member.process !== null && settled.has(member.process)) continue
        const answer = await this.ask(member)
        if (answer === 'held' && member.process !== null) settled.add(member.process)
      }
    })
  }
}
