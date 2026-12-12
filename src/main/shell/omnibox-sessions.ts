// What is going on between the command bar of each window and an extension reached by its keyword (shared/omnibox.ts): the typing that started,
// the question that waits for its suggestions, and the default suggestion each extension set.

import { omniboxLine, parseOmniboxSuggestions, type OmniboxAnswer } from '@shared/omnibox'

/** An extension that has not called `suggest` by then gets no line of its own for this text (its worker may have had to start). */
export const OMNIBOX_WAIT_MS = 2000

type Deliver = (extensionId: string, profileId: string, event: string, args: unknown[]) => Promise<void>

interface Question {
  id: number
  window: number
  end(suggestions: OmniboxAnswer['suggestions']): void
}

export class OmniboxSessions {
  private readonly typing = new Map<number, { extensionId: string; profileId: string }>()
  private readonly questions = new Map<string, Question>()
  private readonly defaults = new Map<string, string>()
  private serial = 0

  constructor(private readonly deliver: Deliver) {}

  /** The text typed after the keyword, told to the extension; what it suggests for it. A newer text of the same extension takes its place. */
  async input(window: number, extensionId: string, profileId: string, text: string): Promise<OmniboxAnswer> {
    const key = `${profileId}:${extensionId}`
    const held = this.typing.get(window)
    const started = held?.extensionId === extensionId && held.profileId === profileId
    if (!started) this.cancel(window)
    this.typing.set(window, { extensionId, profileId })
    this.questions.get(key)?.end([])
    const id = ++this.serial
    let end!: Question['end']
    const suggested = new Promise<OmniboxAnswer['suggestions']>((resolve) => {
      const timer = setTimeout(() => end([]), OMNIBOX_WAIT_MS)
      end = (suggestions) => {
        clearTimeout(timer)
        if (this.questions.get(key)?.id === id) this.questions.delete(key)
        resolve(suggestions)
      }
    })
    this.questions.set(key, { id, window, end })
    try {
      if (!started) await this.deliver(extensionId, profileId, 'onInputStarted', [])
      await this.deliver(extensionId, profileId, 'onInputChanged', [text, id])
    } catch (error) {
      console.warn(`[omnibox] ${extensionId} could not be told what is typed:`, error instanceof Error ? error.message : String(error))
      end([])
    }
    const suggestions = await suggested
    const described = this.defaults.get(key)
    return { suggestions, ...(described ? { defaultDescription: described } : {}) }
  }

  /** `suggest`: taken for the question still waiting, from the extension it was asked of. */
  suggest(extensionId: string, profileId: string, id: unknown, raw: unknown): void {
    const question = this.questions.get(`${profileId}:${extensionId}`)
    if (question && question.id === id) question.end(parseOmniboxSuggestions(raw))
  }

  setDefault(extensionId: string, profileId: string, raw: unknown): void {
    const description = typeof raw === 'object' && raw !== null ? (raw as { description?: unknown }).description : undefined
    if (typeof description !== 'string') throw new Error('setDefaultSuggestion takes a description.')
    this.defaults.set(`${profileId}:${extensionId}`, omniboxLine(description))
  }

  /** The typing of a window was left without Enter. */
  cancel(window: number): void {
    const held = this.typing.get(window)
    if (!held) return
    this.end(window)
    this.deliver(held.extensionId, held.profileId, 'onInputCancelled', []).catch((error: unknown) => console.warn(`[omnibox] ${held.extensionId} could not be told that the typing was left:`, error instanceof Error ? error.message : String(error)))
  }

  /** Enter: the typing is over. Whether this extension had been told it started. */
  entered(window: number, extensionId: string, profileId: string): boolean {
    const held = this.typing.get(window)
    if (held?.extensionId !== extensionId || held.profileId !== profileId) {
      this.cancel(window)
      return false
    }
    this.end(window)
    return true
  }

  /** The extension was unloaded: what it set goes with it. */
  forget(extensionId: string, profileId: string): void {
    this.defaults.delete(`${profileId}:${extensionId}`)
  }

  private end(window: number): void {
    this.typing.delete(window)
    for (const question of [...this.questions.values()]) if (question.window === window) question.end([])
  }
}

const sessions = new WeakMap<object, OmniboxSessions>()

/** One for every window of an engine: the bar of each asks, the extension answers whatever window asked. */
export function omniboxSessionsOf(engine: { deliverToWorker(extensionId: string, profileId: string, api: string, event: string, args: unknown[]): Promise<void> }): OmniboxSessions {
  let held = sessions.get(engine)
  if (!held) sessions.set(engine, (held = new OmniboxSessions((extensionId, profileId, event, args) => engine.deliverToWorker(extensionId, profileId, 'omnibox', event, args))))
  return held
}
