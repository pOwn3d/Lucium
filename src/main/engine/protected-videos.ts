// « Vidéos protégées » (Settings.protectedVideos: asked at the first launch of a new profile, on for one made before): the DRM build asks Google's component updater for Widevine at each launch
// (engine/widevine.ts), and only `--disable-component-update` before the application is ready stops that. A mark in the data folder, there while
// the setting is off, is therefore what the launch looks at (as for software-drawing.ts). Turning the setting takes effect at the next launch.

import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const PROTECTED_VIDEOS_OFF_MARK = 'protected-videos-off'

let off = false
let available = false

/**
 * Before the application is ready: stops the component updater when the mark is there, and on a new profile (no state file yet, store.ts), where
 * nobody was asked: the mark follows the setting a moment later. Returns whether this launch does. `drm`: this build has the module.
 */
export function applyProtectedVideos(options: { userDataDir: string; app: { commandLine: { appendSwitch(name: string): void } }; drm?: boolean }): boolean {
  available = options.drm === true
  off = existsSync(join(options.userDataDir, PROTECTED_VIDEOS_OFF_MARK)) || !existsSync(join(options.userDataDir, 'state.json'))
  if (off) options.app.commandLine.appendSwitch('disable-component-update')
  return off
}

/** Whether this launch was started without the module of protected videos. */
export const protectedVideosOff = (): boolean => off

/** Makes the mark say what the setting says. A folder that refuses it is told in the log: the next launch does as this one did. */
export function markProtectedVideos(userDataDir: string, on: boolean, log: (line: string) => void): void {
  const mark = join(userDataDir, PROTECTED_VIDEOS_OFF_MARK)
  try {
    if (existsSync(mark) !== on) return
    if (on) rmSync(mark)
    else writeFileSync(mark, '')
  } catch (error) {
    log(`[widevine] the choice about protected videos could not be kept: ${error instanceof Error ? error.message : String(error)}`)
  }
}

type VideoSettings = { protectedVideos: boolean }

/** Whether the setting now says otherwise than this launch does: only a restart applies it. */
export const protectedVideosRestartPending = (settings: VideoSettings): boolean => settings.protectedVideos === off

/** What the state of a window carries of it: nothing on a build without the module (`available`), where the setting would command nothing. */
export const protectedVideosOfSnapshot = (settings: VideoSettings): { protectedVideos?: { restartPending?: true } } =>
  available ? { protectedVideos: protectedVideosRestartPending(settings) ? { restartPending: true } : {} } : {}

/** Keeps the mark with its setting. The disk is only touched when it turns. */
export function followProtectedVideos(userDataDir: string, store: { get(): { settings: VideoSettings }; subscribe(listener: (state: { settings: VideoSettings }) => void): unknown }, log: (line: string) => void): void {
  let { protectedVideos } = store.get().settings
  markProtectedVideos(userDataDir, protectedVideos, log)
  store.subscribe(({ settings }) => {
    if (settings.protectedVideos === protectedVideos) return
    protectedVideos = settings.protectedVideos
    markProtectedVideos(userDataDir, protectedVideos, log)
  })
}
