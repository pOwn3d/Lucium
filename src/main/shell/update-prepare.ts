// What is done before Lucium installs an update (Squirrel on macOS, `beforeInstall` of app-update.ts; the NSIS installer of Windows and the AppImage of
// Linux, `beforeInstall` of windows-update.ts): the profile is copied (when the setting is on), then, on macOS, the custom icon comes off the bundle. The copy comes first: it is the one step that protects the user's data. Nothing here may stop the installation:
// a step that fails is written to the log and the next one runs (the copy itself never rejects).

import type { ProfileCopyDeps, ProfileCopyOutcome } from '../profile-copy'

export interface UpdatePrepareDeps {
  /** `Settings.profileCopyBeforeUpdate`, read at the moment of the installation. */
  copyOn: () => boolean
  /** Writes what is still in memory (state, history, page index, cookies, storage) to the profile, so that the copy is whole (`flushForCopy`). */
  flush: () => Promise<void>
  copy: (deps: ProfileCopyDeps) => Promise<ProfileCopyOutcome>
  files: () => Omit<ProfileCopyDeps, 'log'>
  /** The custom icon off the bundle (shell/app-icon.ts); nothing to do outside macOS. */
  takeIconOff: () => Promise<void>
  log: (line: string) => void
  /** No copy was made although it is asked for: kept for the next launch to say. */
  skipped?: (reason: string) => void
}

export interface CopyFlushDeps {
  /** The writes of state.json, of the history and of the page index (store.ts, history.ts, page-index.ts): synchronous, false when a file could not be written. */
  state: () => boolean
  history: () => boolean
  pageIndex: () => boolean
  cookies: () => Promise<void>
  storage: () => void | Promise<void>
  log: (line: string) => void
}

/** Everything that waits in memory goes to the profile before its copy: the files of Lucium first, so that a failure of the engine does not keep them back. */
export async function flushForCopy(deps: CopyFlushDeps): Promise<void> {
  if (!deps.state()) deps.log('[update] state.json could not be written before the copy of the profile, which may lack the latest changes')
  if (!deps.history()) deps.log('[update] the history could not be written before the copy of the profile, which may lack the latest visits')
  if (!deps.pageIndex()) deps.log('[update] the page index could not be written before the copy of the profile, which may lack the latest pages')
  await deps.cookies()
  await deps.storage()
}

export function createUpdatePreparation(deps: UpdatePrepareDeps): () => Promise<void> {
  return async () => {
    if (deps.copyOn()) {
      try {
        await deps.flush()
      } catch (error) {
        deps.log(`[update] the profile could not be flushed before its copy, which goes on: ${error instanceof Error ? error.message : String(error)}`)
      }
      try {
        const outcome = await deps.copy({ ...deps.files(), log: deps.log })
        if (outcome.kind === 'skipped') deps.skipped?.(outcome.reason)
      } catch (error) {
        deps.log(`[update] the profile copy failed, the installation goes on: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    await deps.takeIconOff()
  }
}
