import { readFileSync, writeFileSync } from 'node:fs'
import { parseSettingsBounds } from '@shared/settings-window-bounds'
import type { Rect } from '@shared/window-layout'
import type { SettingsWindowMemory } from './settings-window'

/**
 * The size and the place of the Settings window, in a small file of the data folder (SPEC § 19.4). Nothing leaves the machine; a file that is missing is the
 * first launch, one that cannot be read or written is said in the log and the window opens at its default.
 */
export function fileMemory(path: string, workAreas: () => Rect[]): SettingsWindowMemory {
  return {
    workAreas,
    load: () => {
      let text: string
      try {
        text = readFileSync(path, 'utf8')
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('[settings] the window bounds cannot be read:', error)
        return null
      }
      try {
        return parseSettingsBounds(JSON.parse(text))
      } catch (error) {
        console.error('[settings] the window bounds file is not valid:', error)
        return null
      }
    },
    save: (bounds) => {
      try {
        writeFileSync(path, JSON.stringify(bounds))
      } catch (error) {
        console.error('[settings] the window bounds cannot be kept:', error)
      }
    }
  }
}
