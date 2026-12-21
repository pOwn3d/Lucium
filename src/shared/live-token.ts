// The personal access token of a GitLab live folder ("my merge requests"): what the interface may ask the main process about it, and what a token
// may look like. The token is a secret: it crosses the channel once, from the sheet to the main process, which seals it with the keychain of
// this Mac (main/shell/live-tokens.ts). It is never part of the state, a log line, an address, an error message or a reply.

import { isRecord } from './record'
import { isGitlabHost } from './live-folders'

/** Longest token taken: GitLab's are far shorter (a prefix and twenty characters, more for the routable ones). */
export const LIVE_TOKEN_MAX = 512
export const LIVE_TOKEN_MIN = 8
/** The characters of a token, and so of the header it travels in: nothing a header line could be broken with. */
const TOKEN = /^[A-Za-z0-9_.-]+$/

/** A token as GitLab writes it (what a paste would hold, without the spaces and the line end around it). */
export function isLiveToken(value: unknown): value is string {
  return typeof value === 'string' && value.length >= LIVE_TOKEN_MIN && value.length <= LIVE_TOKEN_MAX && TOKEN.test(value)
}

/** What the sheet asks of the main process. `has` answers whether a token is kept for the host, never what it is. */
export type LiveTokenRequest = { op: 'has'; host: string } | { op: 'clear'; host: string } | { op: 'set'; host: string; token: string }

export type LiveTokenReply = { ok: true; stored: boolean } | { ok: false; error: 'invalid' | 'unavailable' | 'off' }

/** The request as the channel gives it (hostile until here), or null. A token is trimmed once; an unknown key is no part of a request. */
export function parseLiveTokenRequest(raw: unknown): LiveTokenRequest | null {
  if (!isRecord(raw) || !isGitlabHost(raw['host'])) return null
  const host = raw['host']
  switch (raw['op']) {
    case 'has':
      return { op: 'has', host }
    case 'clear':
      return { op: 'clear', host }
    case 'set': {
      const token = typeof raw['token'] === 'string' ? raw['token'].trim() : ''
      return isLiveToken(token) ? { op: 'set', host, token } : null
    }
    default:
      return null
  }
}
