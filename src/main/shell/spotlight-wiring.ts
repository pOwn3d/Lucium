// The part of main() (index.ts) that puts Spotlight in place: loads the addon of native/spotlight/, ties the service to its switch, and opens
// what is clicked. The rules are in shell/spotlight.ts and shared/spotlight.ts.

import { app } from 'electron'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { t } from '@shared/i18n'
import { ownerOfTab, windowsAreIndependent } from '@shared/window-tabs'
import type { HistoryBook } from '../history'
import type { LockService } from '../lock-service'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import type { FeatureGates } from './feature-gate'
import type { WindowManager } from './windows'
import { openSpotlightTarget, SpotlightService, type SpotlightAddon, type SpotlightClicks } from './spotlight'

/** The addon the packaging puts in Contents/Resources/, outside app.asar (native/spotlight/build.sh). */
export const SPOTLIGHT_ADDON = 'spotlight.node'
/** How long the quit waits for the last write of the index. */
export const SPOTLIGHT_QUIT_LIMIT_MS = 2000

export interface SpotlightWiring {
  gates: FeatureGates
  store: StateStore
  history: HistoryBook
  lock: LockService
  browser: Browser
  windows: Pick<WindowManager, 'list' | 'focusWindow'>
  focusMain: () => void
  clicks: SpotlightClicks
  /** False in a test run and in the demonstration: the index of the machine is never written by them. */
  allowed: boolean
}

export function installSpotlight({ gates, store, history, lock, browser, windows, focusMain, clicks, allowed }: SpotlightWiring): () => void {
  let addon: SpotlightAddon | null | undefined
  // Loaded at the first use only: off, nothing of it is in memory. From the sources the process is Electron's own, which a click would open.
  const load = (): SpotlightAddon | null => {
    if (addon !== undefined) return addon
    addon = null
    const path = join(process.resourcesPath, SPOTLIGHT_ADDON)
    if (!allowed || process.platform !== 'darwin' || !app.isPackaged || !existsSync(path)) return addon
    try {
      const module: { exports: unknown } = { exports: {} }
      process.dlopen(module, path)
      addon = module.exports as SpotlightAddon
    } catch (error) {
      console.error('[spotlight] the addon could not be loaded:', error)
    }
    return addon
  }
  const userData = app.getPath('userData')
  const service = new SpotlightService({
    addon: load,
    domain: `lucium.${createHash('sha256').update(userData).digest('hex').slice(0, 16)}`,
    marker: join(userData, 'spotlight.marker'),
    state: () => store.get(),
    subscribe: (listener) => store.subscribe(() => listener()),
    history: {
      profiles: () => history.profiles(),
      indexable: (profileId, locked, taggedOnly, limit) => history.of(profileId).indexable(locked, taggedOnly, limit)
    },
    report: (problem, error) => {
      if (problem === 'failed') console.error('[spotlight] the index could not be written:', error)
      else console.warn('[spotlight] this build cannot write the index of Spotlight')
      if (allowed) browser.showToast(t(problem === 'failed' ? 'spotlight.echec' : 'spotlight.indisponible'))
    }
  })
  gates.gate('spotlight', { start: () => service.start() })
  service.recover()
  // Pages erased: a whole history empties the index at once, a period or a site takes its pages out at once. A visit is a change like another.
  history.watch((_profileId, change) => {
    if (!store.get().settings.spotlightHistory) return
    if (change.kind !== 'removed') service.schedule()
    else if (change.all) service.reset()
    else service.withdraw()
  })
  lock.subscribe(() => service.schedule())
  // The index is searched while Lucium is closed: the quit waits for what is left to write. `exit`, not `quit`: the other `will-quit` handlers
  // of this same event have run, and must not run twice.
  app.on('will-quit', (event) => {
    if (!service.pending()) return
    event.preventDefault()
    void service.drain(SPOTLIGHT_QUIT_LIMIT_MS).then(() => app.exit(0))
  })
  // A tab of a window with tabs of its own is selected in that window: the main one does not list it.
  const windowOf = (identifier: string) => {
    const state = store.get()
    const tab = windowsAreIndependent(state) ? state.tabs.find((candidate) => `tab:${candidate.id}` === identifier) : undefined
    return tab && !tab.pinned ? windows.list().find((record) => record.id !== 'main' && record.id === ownerOfTab(tab)) : undefined
  }
  // Called once the windows of the session are back: a click that started Lucium opens in them.
  return () =>
    clicks.connect((identifier) => {
      const target = lock.isAppLocked() ? null : service.find(identifier)
      if (!target) return console.warn('[spotlight] a result that may no longer be opened was ignored')
      const own = windowOf(identifier)
      openSpotlightTarget(target, {
        state: () => store.get(),
        dispatch: (action) => (own?.browser ?? browser).dispatch(action),
        focusMain: own ? () => void windows.focusWindow(own.id) : focusMain
      })
    })
}
