// Downloads in several streams, or in a single one for the resumption of downloads after a restart.
//
// Chromium can fetch a big file with several requests at once (the feature `ParallelDownloading`), each writing its own part of the file.
// The number of bytes it then counts is the sum of the parts, not the length of the beginning that is complete, and the file has holes:
// carrying on from "the bytes received" would glue a hole into the file without any error. A resumption needs the file to grow from its
// first byte to its last, so that what is on the disk up to the recorded offset is all there.
//
// A Chromium feature is decided when the process starts, long before the settings are read. The file of the resume records (made when the
// setting was turned on, removed when it was turned off) is therefore the sign: one look at whether it exists, before Chromium reads its
// features. When it does, the feature is disabled for the whole launch and the engine records downloads; when it was made during this
// launch, nothing is recorded until the next one (the setting asks for a restart). When it does not, the feature is enabled.

import { join } from 'node:path'
import { RESUME_FILE } from '@shared/download-resume'

export const PARALLEL_DOWNLOADS = 'ParallelDownloading'

/** The part of `app.commandLine` this needs. */
export interface CommandLineSwitches {
  getSwitchValue(name: string): string
  appendSwitch(name: string, value?: string): void
}

let active = false

/**
 * Decides for this launch how big files are fetched. Parallel downloads are off when the file of records exists (or when `force` says so:
 * the engine test), and on otherwise: Chromium ships them off on the desktop, so they must be asked for. Returns whether downloads will be in
 * a single stream. Called once, before the application is ready.
 */
export function applyDownloadStreams(options: { userDataDir: string; exists(path: string): boolean; commandLine: CommandLineSwitches; force?: boolean }): boolean {
  active = false
  const single = options.force === true || options.exists(join(options.userDataDir, RESUME_FILE))
  const name = single ? 'disable-features' : 'enable-features'
  const features = options.commandLine.getSwitchValue(name).split(',').filter((feature) => feature !== '')
  if (!features.includes(PARALLEL_DOWNLOADS)) {
    const value = [...features, PARALLEL_DOWNLOADS].join(',')
    if (single) options.commandLine.appendSwitch('disable-features', value)
    else options.commandLine.appendSwitch('enable-features', value)
  }
  active = single
  return single
}

/** Whether this launch downloads in a single stream (see above). */
export const singleStreamActive = (): boolean => active
