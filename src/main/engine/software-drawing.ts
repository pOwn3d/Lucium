// « Dessiner sans la carte graphique » (Settings.softwareDrawing, off by default): Electron takes `disableHardwareAcceleration()` only before the
// application is ready, long before the settings are read. A mark in the data folder, there while the setting is on, is therefore what the launch
// looks at (as for the single stream of downloads, single-stream.ts). Turning the setting takes effect at the next launch.

import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const SOFTWARE_DRAWING_MARK = 'software-drawing'

let chosen = false

/** Before the application is ready: gives the graphics card up when the mark is there. Returns whether this launch does. */
export function applySoftwareDrawing(options: { userDataDir: string; app: { disableHardwareAcceleration(): void } }): boolean {
  chosen = existsSync(join(options.userDataDir, SOFTWARE_DRAWING_MARK))
  if (chosen) options.app.disableHardwareAcceleration()
  return chosen
}

/** Whether this launch draws in software because the person asked: the notice of software rendering has nothing to tell them then. */
export const softwareDrawingChosen = (): boolean => chosen

/** Makes the mark say what the setting says. A folder that refuses it is told in the log: the next launch keeps drawing as this one did. */
export function markSoftwareDrawing(userDataDir: string, on: boolean, log: (line: string) => void): void {
  const mark = join(userDataDir, SOFTWARE_DRAWING_MARK)
  try {
    if (existsSync(mark) === on) return
    if (on) writeFileSync(mark, '')
    else rmSync(mark)
  } catch (error) {
    log(`[gpu] the choice to draw without the graphics card could not be ${on ? 'kept' : 'taken back'}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/** Keeps the mark with the setting. The disk is only touched when the setting turns: a change of the state costs one comparison. */
export function followSoftwareDrawing(userDataDir: string, store: { get(): { settings: { softwareDrawing: boolean } }; subscribe(listener: (state: { settings: { softwareDrawing: boolean } }) => void): unknown }, log: (line: string) => void): void {
  let kept = store.get().settings.softwareDrawing
  markSoftwareDrawing(userDataDir, kept, log)
  store.subscribe(({ settings }) => {
    if (settings.softwareDrawing === kept) return
    kept = settings.softwareDrawing
    markSoftwareDrawing(userDataDir, kept, log)
  })
}
