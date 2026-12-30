// When the pinned engine was published, to say so without asking any server. To change with the Electron of package.json: engine-date.test.ts fails
// otherwise. Date of the release on releases.electronjs.org.

import { formatLocale } from './i18n'

export const ENGINE_RELEASE = { electron: '45.5.0', released: '2026-11-24' } as const

/** The date of the engine `version` as written in the interface; null for an engine this build does not know. */
export function engineReleaseDate(version: string): string | null {
  if (version.split('+')[0] !== ENGINE_RELEASE.electron) return null
  return new Intl.DateTimeFormat(formatLocale('en-GB'), { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(ENGINE_RELEASE.released))
}
