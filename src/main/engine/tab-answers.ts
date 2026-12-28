// The answers a tab was given to a permission question without « Se souvenir pour ce site ». Nothing of them is written anywhere: they live in
// memory, for the page that asked, and go with it. Electron answers a permission *check* (`Notification.permission`, `permissions.query`, the
// display of a notification) from the check handler alone, never from the request that was just allowed: without this memory, a site the user
// had just said yes to kept reading "denied". An answer is held for one tab and one site: it gives nothing to another tab, nor to another site.

import type { PermissionDecision } from '@shared/model'
import { standingAnswer } from '@shared/permissions'

const keyOf = (origin: string, permission: string): string => `${permission} ${origin}`

/** After this many refusals of a question by one document, the same question is refused without being shown again. */
export const REFUSALS_PER_DOCUMENT = 3

/** `Scope` is what tabs share their cookies with (Electron's session): a check that names no tab is answered from the tabs of its session. */
export class TabAnswers<Scope extends object> {
  private readonly tabs = new Map<number, { scope: Scope; answers: Map<string, PermissionDecision> }>()

  /** Keeps the answer for this tab. True when it is the first answer the tab holds: the caller then forgets the tab when its page goes. */
  note(tab: number, scope: Scope, origin: string, permission: string, decision: PermissionDecision): boolean {
    const known = this.tabs.get(tab)
    if (known) {
      known.answers.set(keyOf(origin, permission), decision)
      return false
    }
    this.tabs.set(tab, { scope, answers: new Map([[keyOf(origin, permission), decision]]) })
    return true
  }

  /** What this tab was answered for the site, or undefined when it was not asked (or the answer was kept by the user, which is not held here). */
  of(tab: number, origin: string, permission: string): PermissionDecision | undefined {
    const answers = this.tabs.get(tab)?.answers
    return answers && standingAnswer((name) => answers.get(keyOf(origin, name)), permission)
  }

  /** Whether a tab of this session that is still open was allowed it: the answer to a check that names no tab (a frame of another site, a worker). */
  allowedIn(scope: Scope, origin: string, permission: string): boolean {
    for (const tab of this.tabs.values()) if (tab.scope === scope && standingAnswer((name) => tab.answers.get(keyOf(origin, name)), permission) === 'allow') return true
    return false
  }

  private readonly watched = new Set<number>()

  /** True the first time a tab is seen: the caller then watches its document and its page. */
  watch(tab: number): boolean {
    if (this.watched.has(tab)) return false
    this.watched.add(tab)
    return true
  }

  private readonly refused = new Map<number, Map<string, number>>()

  /** The user refused this question to the document of the tab. */
  refuse(tab: number, origin: string, permission: string): void {
    const counts = this.refused.get(tab) ?? new Map<string, number>()
    this.refused.set(tab, counts.set(keyOf(origin, permission), (counts.get(keyOf(origin, permission)) ?? 0) + 1))
  }

  /** Whether the document of the tab was refused this question often enough to stop asking it. */
  worn(tab: number, origin: string, permission: string): boolean {
    return (this.refused.get(tab)?.get(keyOf(origin, permission)) ?? 0) >= REFUSALS_PER_DOCUMENT
  }

  /**
   * The tab shows another document, of `origin`: a new count of refusals, and the answers given to other sites go (« cette fois seulement »
   * does not outlive the site it was said to).
   */
  navigated(tab: number, origin: string): void {
    this.refused.delete(tab)
    const known = this.tabs.get(tab)
    if (!known) return
    for (const key of known.answers.keys()) if (!key.endsWith(` ${origin}`)) known.answers.delete(key)
  }

  /** The page of the tab is gone: so are its answers. */
  forget(tab: number): void {
    this.tabs.delete(tab)
    this.refused.delete(tab)
    this.watched.delete(tab)
  }
}
