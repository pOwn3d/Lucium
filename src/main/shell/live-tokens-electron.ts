// The token store of the live folders, over the data folder of this application and the keychain of the system. The only file of the live
// folders that imports Electron for it: live-tokens.ts takes its path and its sealing, so that its rules are tested without Electron.
// Made at the first use (the first look of a "mine" folder, or the sheet): while the live folders are off, nothing here runs and the keychain is not asked.

import { app } from 'electron'
import { join } from 'node:path'
import { electronSecretBox } from '../sync/secret-box-electron'
import { LIVE_TOKENS_FILE, LiveTokens } from './live-tokens'

let store: LiveTokens | null = null

export function liveTokenStore(): LiveTokens {
  store ??= new LiveTokens(join(app.getPath('userData'), LIVE_TOKENS_FILE), electronSecretBox)
  return store
}
