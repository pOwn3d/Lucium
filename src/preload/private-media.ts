// Loaded into the main frame of the web pages of the sessions held in memory (private and guest windows), before their scripts: the media
// controls of the system must not show what such a window plays (src/shared/private-media.ts). The frames inside the page are reached by the
// main process (src/main/engine/private-media.ts), since Electron loads a session preload into the main frame only.

import { contextBridge } from 'electron'
import { maskMediaMetadata, PRIVATE_MEDIA_LABEL } from '../shared/private-media'
import { canReachMainWorld } from './main-world'

if (canReachMainWorld()) {
  try {
    contextBridge.executeInMainWorld({ func: maskMediaMetadata, args: [PRIVATE_MEDIA_LABEL] })
  } catch (error) {
    console.warn('[lucium] what this private window plays could not be kept off the media controls:', error instanceof Error ? error.message : String(error))
  }
}
