// Where a page of a session held in memory (private and guest windows) may not create a passkey, and how it is told (docs/cles-d-acces.md, section 4, point 1).
// Electron keeps the secret of Touch ID keys per session: the one of a private session is gone when the application quits, so a passkey created there
// with Touch ID would leave an account with a key nobody can use.

import { isGoogleSignInUrl } from './google-sign-in'
import type { ResponseHeaders } from './blocker'

/**
 * Whether the answer of this document gets the refusal: every frame of a page (the documents of <object> and <embed> included), and the Google sign-in pages, where no script of Lucium goes. The
 * other pages keep a security key or a phone, which the preload of private windows leaves them (src/preload/private-passkeys.ts).
 */
export function refusesPasskeyCreation(url: string, resourceType: string): boolean {
  return resourceType === 'subFrame' || resourceType === 'object' || (resourceType === 'mainFrame' && isGoogleSignInUrl(url))
}

/** The values of `name`, however the server spelled it, with `value` placed first or last among them. */
function withHeader(headers: ResponseHeaders, name: string, value: string, place: 'first' | 'last'): ResponseHeaders {
  const existing = Object.keys(headers).find((key) => key.toLowerCase() === name.toLowerCase())
  if (existing === undefined) return { ...headers, [name]: [value] }
  const sent = headers[existing] ?? []
  return { ...headers, [existing]: place === 'first' ? [value, ...sent] : [...sent, value] }
}

/**
 * The answer with passkey creation refused to its document. Two headers on purpose. In `Permissions-Policy` the last declaration of a feature wins,
 * so ours goes last; a server value the engine cannot parse drops the whole header, and the older `Feature-Policy` then decides, where the first
 * declaration wins, so ours goes first.
 */
export function withoutPasskeyCreation(headers: ResponseHeaders): ResponseHeaders {
  const modern = withHeader(headers, 'Permissions-Policy', 'publickey-credentials-create=()', 'last')
  return withHeader(modern, 'Feature-Policy', "publickey-credentials-create 'none'", 'first')
}
