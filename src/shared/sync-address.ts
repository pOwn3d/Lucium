// The addresses that cross the synchronisation (docs/synchronisation.md §10.6). A pinned tab, a favourite, an archived tab and a Today tab carry a web address, and an address
// can be a credential: `https://user:pass@host/`, or a magic link, a reset link or an OAuth return (`?token=…`, `#access_token=…`). One function, used on both sides of the wire
// (what this Mac sends, what it accepts), so that neither can let one through for the other.
//
//   - only http and https; a page, never a script, a file or a data address;
//   - an address with a user name or a password is refused (`cleanSyncAddress` gives `null`); `sendableAddress` takes the credentials off instead, because a refusal on the
//     sending side would read as a deletion on the other device;
//   - the parameters of the query (and of the fragment, which carries OAuth returns) whose name is a known token are taken off, the rest of the address is kept untouched.

/** The names of the parameters that carry an authentication, compared in lower case. A name ending in `token`, `secret`, `password` or `signature` is one too. */
const SENSITIVE_NAMES: ReadonlySet<string> = new Set([
  'token', 'access_token', 'id_token', 'refresh_token', 'auth', 'authorization', 'auth_token', 'authtoken', 'bearer', 'jwt',
  'key', 'api_key', 'apikey', 'sig', 'signature', 'code', 'password', 'passwd', 'pwd', 'pass', 'secret', 'client_secret',
  'session', 'session_id', 'sessionid', 'sid', 'sessid', 'ticket', 'otp', 'magic', 'nonce', 'credential', 'credentials',
  'x-amz-signature', 'x-amz-credential', 'x-amz-security-token', 'x-goog-signature', 'x-goog-credential'
])
const SENSITIVE_SUFFIX = /(?:token|secret|password|signature)$/

/** Whether the name of a parameter is one that carries an authentication. */
export function isSensitiveParameter(name: string): boolean {
  const lower = name.toLowerCase()
  return SENSITIVE_NAMES.has(lower) || SENSITIVE_SUFFIX.test(lower)
}

const isWeb = (value: unknown): value is string => typeof value === 'string' && /^https?:\/\//i.test(value) && URL.canParse(value)

/** The `a=b&c=d` pairs of a query or of a fragment without those whose name is sensitive; `null` when nothing was taken off. */
function withoutSensitivePairs(text: string): string | null {
  const pairs = text.split('&')
  const kept = pairs.filter((pair) => {
    const name = pair.split('=')[0] ?? ''
    // `%74oken` is `token`; a name that does not decode (a lone `%`) is compared as written, and so is still tested.
    const decoded = (() => {
      try {
        return decodeURIComponent(name.replace(/\+/g, ' '))
      } catch {
        return name
      }
    })()
    return !isSensitiveParameter(decoded) && !isSensitiveParameter(name)
  })
  return kept.length === pairs.length ? null : kept.join('&')
}

function strip(url: URL): void {
  const query = withoutSensitivePairs(url.search.slice(1))
  if (query !== null) url.search = query
  // A fragment that is a list of pairs (`#access_token=…&state=…`); one that is a plain anchor (`#section`) has no `=` and is left as it is.
  if (url.hash.includes('=')) {
    const hash = withoutSensitivePairs(url.hash.slice(1))
    if (hash !== null) url.hash = hash
  }
}

/** The address as it may cross, or `null` when it may not: not an http(s) address, or one with a user name or a password. Used on what comes in. */
export function cleanSyncAddress(value: unknown): string | null {
  if (!isWeb(value)) return null
  const url = new URL(value)
  if (url.username !== '' || url.password !== '') return null
  const before = url.href
  strip(url)
  // Untouched when nothing was taken off, so that an address that is fine is not rewritten (a trailing `?` or `#`, an escape).
  return url.href === before ? value : url.href
}

/** The address as this Mac sends it: the credentials and the token parameters taken off. What is not a web address is returned as it is (the other side refuses it). */
export function sendableAddress<T>(value: T): T | string {
  if (!isWeb(value)) return value
  const url = new URL(value)
  url.username = ''
  url.password = ''
  const before = new URL(value).href
  strip(url)
  return url.href === before ? value : url.href
}

/**
 * Whether the NAME of a field of an entity says it holds an authentication (a cookie, a session, a password, a token, a secret). A field a later version adds crosses as
 * it is (§11.6), but never one of these: the model has none, so one that shows up came from a state or a device that does not keep to the closed lists (§10.5).
 */
export const isCredentialFieldName = (name: string): boolean => /cookie|session|passw|token|secret|credential|auth(?!or)/i.test(name)
