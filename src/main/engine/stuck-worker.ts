// A service worker that is installed and never becomes active. Chromium activates a waiting worker when the one before it ends; when the
// registration is read back from the disk before that (the browser quit meanwhile), only the waiting worker is left, and nothing starts it but a
// navigation inside its scope. A site whose worker has a scope of its own (`/sw/`, for the files it makes) never navigates there: `register()`
// answers with the same waiting worker at every visit, and the site stays broken until its data is erased. The specification has no such state
// (without an active worker, a waiting one is activated at once), so Lucium asks for the activation it is owed.

import { logPage } from '@shared/url'

/** The isolated world the question is asked in: the page neither sees it nor answers for it. */
export const WORKER_PROBE_WORLD = 4_200_127

/** What this module needs of a page (a WebContents of Electron). */
export interface ProbedPage {
  isDestroyed(): boolean
  getURL(): string
  executeJavaScriptInIsolatedWorld(world: number, scripts: Array<{ code: string }>): Promise<unknown>
}

/** What this module needs of `session.serviceWorkers`. */
export interface StuckWorkers {
  on(event: 'registration-completed', listener: (event: unknown, details: { scope: string }) => void): unknown
  startWorkerForScope(scope: string): Promise<unknown>
}

/** True for a registration with a waiting worker and neither an active nor an installing one. A site that holds an update back on purpose still has its active worker: false. */
export const stuckWorkerProbe = (scope: string): string =>
  `(async () => { const r = await navigator.serviceWorker?.getRegistration(${JSON.stringify(scope)}); return Boolean(r && r.scope === ${JSON.stringify(scope)} && r.waiting && !r.active && !r.installing) })()`

const originOf = (url: string): string | null => {
  const parsed = URL.canParse(url) ? new URL(url) : null
  return parsed && /^https?:$/.test(parsed.protocol) ? parsed.origin : null
}

/**
 * Watches the registrations of a session: each `register()` of a page is told, one that changes nothing included. `pages` lists the pages of the
 * session. Starting a worker by its scope is the call that activates the waiting one (`startWorkerForScope`, Chromium's `StartWorkerForScope`).
 */
export function watchStuckWorkers(workers: StuckWorkers, pages: () => readonly ProbedPage[], isPrivate: boolean): void {
  const asking = new Set<string>()
  workers.on('registration-completed', (_event, { scope }) => {
    const origin = originOf(scope)
    if (origin === null || asking.has(scope)) return
    // The storage of a frame of another site is apart: only a page of the site itself speaks for the registration `startWorkerForScope` finds.
    const page = pages().find((one) => !one.isDestroyed() && originOf(one.getURL()) === origin)
    if (!page) return
    asking.add(scope)
    void (async () => {
      try {
        if ((await page.executeJavaScriptInIsolatedWorld(WORKER_PROBE_WORLD, [{ code: stuckWorkerProbe(scope) }])) !== true) return
        await workers.startWorkerForScope(scope)
        console.warn(`[workers] a worker of ${logPage(scope, isPrivate)} was installed and never activated: it is now`)
      } catch (error) {
        console.warn(`[workers] cannot tell or activate a waiting worker of ${logPage(scope, isPrivate)}:`, error instanceof Error ? error.message : error)
      } finally {
        asking.delete(scope)
      }
    })()
  })
}
