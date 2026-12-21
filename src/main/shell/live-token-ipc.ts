// IPC of the token of a GitLab live folder (shared/live-token.ts): one channel, one request at a time. The sheet of the folder hands the token over once
// (`set`), asks whether one is kept for a host (`has`) or forgets it (`clear`); nothing gives a token back. Registered for each window with its own scoped IPC
// and guard (see registerIpc). Refused as a whole in a private window (it has no live folder), while the application is locked (the guard), and, except to
// forget a token, while the setting `liveFolders` is off: nothing then seals, reads or asks the keychain.

import type { WebContents } from 'electron'
import { Channel } from '@shared/ipc'
import { parseLiveTokenRequest, type LiveTokenReply } from '@shared/live-token'
import { LiveTokenError, type LiveTokenPort } from './live-tokens'
import { liveTokenStore } from './live-tokens-electron'
import type { ScopedIpc } from './ipc-scope'
import type { Browser } from './browser'
import type { StateStore } from '../store'

export interface LiveTokenDeps {
  tokens: LiveTokenPort
  /** The setting `liveFolders`. */
  enabled(): boolean
}

/** Answers one request as it came from the interface (hostile until `parseLiveTokenRequest` has read it). The reply holds no token, whatever happened. */
export function answerLiveToken(raw: unknown, deps: LiveTokenDeps): LiveTokenReply {
  const request = parseLiveTokenRequest(raw)
  if (!request) return { ok: false, error: 'invalid' }
  if (request.op === 'clear') {
    deps.tokens.clear(request.host)
    return { ok: true, stored: false }
  }
  if (!deps.enabled()) return { ok: false, error: 'off' }
  if (request.op === 'has') return { ok: true, stored: deps.tokens.has(request.host) }
  try {
    deps.tokens.set(request.host, request.token)
    return { ok: true, stored: true }
  } catch (error) {
    // The kind says why (no keychain here, too many hosts); the token is in neither the message nor the log line.
    console.warn('[live-folders] a token was not kept:', error instanceof LiveTokenError ? error.kind : 'error')
    return { ok: false, error: error instanceof LiveTokenError && error.kind === 'unavailable' ? 'unavailable' : 'invalid' }
  }
}

export function registerLiveTokenIpc(ipcMain: ScopedIpc, guard: (sender: WebContents, channel: string) => boolean, browser: Browser, store: StateStore): void {
  ipcMain.handle(Channel.liveToken, (e, raw: unknown): LiveTokenReply => {
    if (!guard(e.sender, Channel.liveToken) || browser.isPrivate()) return { ok: false, error: 'off' }
    return answerLiveToken(raw, { tokens: liveTokenStore(), enabled: () => store.get().settings.liveFolders })
  })
}
