// « Dessiner sans la carte graphique » (Settings.softwareDrawing, off by default): Electron takes `disableHardwareAcceleration()` only before the
// application is ready, long before the settings are read. A mark in the data folder, there while the setting is on, is therefore what the launch
// looks at (as for the single stream of downloads, single-stream.ts). Turning the setting takes effect at the next launch.
// « Carte graphique » (Settings.gpuChoice, « Automatique » by default) goes the same way: a switch of the engine, taken at launch, kept in a mark.

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanGpuChoice, type GpuChoice } from '@shared/gpu-choice'

export const SOFTWARE_DRAWING_MARK = 'software-drawing'
export const GPU_CHOICE_MARK = 'gpu-choice'

let chosen = false
let asked: GpuChoice = 'auto'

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

/** Before the application is ready: asks the engine for the card the mark names. No mark, or a word that is not a choice: nothing is asked. */
export function applyGpuChoice(options: { userDataDir: string; app: { commandLine: { appendSwitch(name: string): void } } }): void {
  const mark = join(options.userDataDir, GPU_CHOICE_MARK)
  asked = 'auto'
  if (!existsSync(mark)) return
  const choice = cleanGpuChoice(readFileSync(mark, 'utf8'))
  asked = choice
  // Named here as the engine reads them (chromium-switches.test.ts looks each one up in its binary).
  if (choice === 'low-power') options.app.commandLine.appendSwitch('force_low_power_gpu')
  if (choice === 'high-performance') options.app.commandLine.appendSwitch('force_high_performance_gpu')
}

/** Makes the mark say what the setting says: « Automatique » leaves no file. A folder that refuses it is told in the log. */
export function markGpuChoice(userDataDir: string, choice: GpuChoice, log: (line: string) => void): void {
  const mark = join(userDataDir, GPU_CHOICE_MARK)
  try {
    if (choice !== 'auto') writeFileSync(mark, choice)
    else if (existsSync(mark)) rmSync(mark)
  } catch (error) {
    log(`[gpu] the choice of the graphics card could not be ${choice === 'auto' ? 'taken back' : 'kept'}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

type GraphicsSettings = { softwareDrawing: boolean; gpuChoice: GpuChoice }

/** Whether this launch draws otherwise than the settings now say: only a restart applies them. The card means nothing while drawing without one. */
export const graphicsRestartPending = (settings: GraphicsSettings): boolean => settings.softwareDrawing !== chosen || (!settings.softwareDrawing && settings.gpuChoice !== asked)

/** What the state of a window carries of it. Absent when nothing waits. */
export const graphicsRestartOfSnapshot = (settings: GraphicsSettings): { graphicsRestartPending?: true } => (graphicsRestartPending(settings) ? { graphicsRestartPending: true } : {})

/** Keeps the two marks with their settings. The disk is only touched when one turns: a change of the state costs two comparisons. */
export function followGraphicsSettings(userDataDir: string, store: { get(): { settings: GraphicsSettings }; subscribe(listener: (state: { settings: GraphicsSettings }) => void): unknown }, log: (line: string) => void): void {
  let { softwareDrawing, gpuChoice } = store.get().settings
  markSoftwareDrawing(userDataDir, softwareDrawing, log)
  markGpuChoice(userDataDir, gpuChoice, log)
  store.subscribe(({ settings }) => {
    if (settings.softwareDrawing !== softwareDrawing) {
      softwareDrawing = settings.softwareDrawing
      markSoftwareDrawing(userDataDir, softwareDrawing, log)
    }
    if (settings.gpuChoice !== gpuChoice) {
      gpuChoice = settings.gpuChoice
      markGpuChoice(userDataDir, gpuChoice, log)
    }
  })
}
