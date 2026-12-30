// A page that starts downloads nobody clicked for: the first one of a site goes through, the next ones wait for one question, answered for
// the rest of the run. The questions waiting are bounded, so that a page cannot pile up boxes and files. Kept in memory only.

/** How many downloads of one site may wait on a question at once. */
export const PENDING_MAX = 5

export type BurstVerdict = 'allow' | 'refuse' | Promise<boolean>

export class DownloadBurst {
  private readonly seen = new Set<string>()
  private readonly answers = new Map<string, Promise<boolean>>()
  private readonly pending = new Map<string, number>()

  /** For a download without a click from the site `key`: go, stop, or wait for the answer. */
  judge(key: string, ask: () => Promise<boolean>): BurstVerdict {
    if (!this.seen.has(key)) {
      this.seen.add(key)
      return 'allow'
    }
    const waiting = this.pending.get(key) ?? 0
    if (waiting >= PENDING_MAX) return 'refuse'
    this.pending.set(key, waiting + 1)
    let answer = this.answers.get(key)
    if (!answer) {
      answer = ask()
      this.answers.set(key, answer)
      // A question that failed is no answer: it is asked again next time.
      answer.catch(() => this.answers.delete(key))
    }
    const done = () => void this.pending.set(key, (this.pending.get(key) ?? 1) - 1)
    return answer.finally(done)
  }
}
