// Whether Lucium draws with the graphics card. Chromium can give it up (the graphics process fails at launch, or crashes again and again) and goes on
// in software until the application ends: everything is then slow, and nothing says so. These are the pure decisions; main/shell/rendering-watch.ts reads
// the engine, main/shell/software-rendering.ts tells the person and restarts on their click, never by itself.

import { launchWindowsFromArgv, NO_EXTENSIONS_SWITCH } from './launch-flags'
import { linksFromArgv } from './platform'

export type GraphicsState = 'unknown' | 'accelerated' | 'software'

/**
 * The state named by `app.getGPUFeatureStatus().gpu_compositing`. In Chromium 156 (content/browser/gpu/compositor_util.cc, read, not observed on a
 * real fallback) a compositing given up reads `disabled_software`; `unavailable_*` is a card the engine refuses. Any other value says nothing.
 */
export function graphicsStateOf(compositing: unknown): GraphicsState {
  if (typeof compositing !== 'string') return 'unknown'
  if (compositing.startsWith('enabled')) return 'accelerated'
  return compositing.startsWith('disabled') || compositing.startsWith('unavailable') ? 'software' : 'unknown'
}

/** Marks the launch made by « Relancer Lucium », so that a second failure says so instead of offering the same thing in the same words. */
export const SOFTWARE_RESTART_SWITCH = '--lucium-software-restart'

/**
 * The arguments of the restarted application, from those of this run (`process.argv.slice(1)`): a link or a window asked on the command line of the
 * first launch is not asked again, and the mark is there once.
 */
export function restartArgs(args: readonly string[]): string[] {
  const kept = args.filter((arg) => arg !== SOFTWARE_RESTART_SWITCH && arg !== NO_EXTENSIONS_SWITCH && linksFromArgv([arg], true).length === 0 && launchWindowsFromArgv([arg]).length === 0)
  return [...kept, SOFTWARE_RESTART_SWITCH]
}

/** The arguments of a restart without extensions: those of this run as `restartArgs` keeps them, but not marked as a restart for the graphics card, plus the switch. */
export function restartWithoutExtensionsArgs(args: readonly string[]): string[] {
  return [...restartArgs(args).filter((arg) => arg !== SOFTWARE_RESTART_SWITCH), NO_EXTENSIONS_SWITCH]
}
