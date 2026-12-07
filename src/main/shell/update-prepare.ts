// What is done before Lucium installs an update (Squirrel on macOS, `beforeInstall` of app-update.ts; the NSIS installer of Windows and the AppImage of
// Linux, `beforeInstall` of windows-update.ts): the profile is copied (when the setting is on), then, on macOS, the custom icon comes off the bundle. The copy comes first: it is the one step that protects the user's data. Nothing here may stop the installation:
// a step that fails is written to the log and the next one runs (the copy itself never rejects).

import type { ProfileCopyDeps, ProfileCopyOutcome } from '../profile-copy'

export interface UpdatePrepareDeps {
  /** `Settings.profileCopyBeforeUpdate`, read at the moment of the installation. */
  copyOn: () => boolean
  /** Writes what the engine still holds in memory (cookies, storage) to the profile, so that the copy is whole. */
  flush: () => Promise<void>
  copy: (deps: ProfileCopyDeps) => Promise<ProfileCopyOutcome>
  files: () => Omit<ProfileCopyDeps, 'log'>
  /** The custom icon off the bundle (shell/app-icon.ts); nothing to do outside macOS. */
  takeIconOff: () => Promise<void>
  log: (line: string) => void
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
        await deps.copy({ ...deps.files(), log: deps.log })
      } catch (error) {
        deps.log(`[update] the profile copy failed, the installation goes on: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    await deps.takeIconOff()
  }
}
