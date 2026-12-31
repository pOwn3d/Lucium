// HTTP authentication (a 401 with Basic or Digest, or a 407 from a proxy): what the page asks for, the text of the sign-in panel, and
// the rules that keep the credentials where they belong. Pure: the engine reports the challenge, the panel answers it, nothing here
// reads or writes a file.

/** What the engine knows of a challenge (Electron's `login` event: the request and the `authInfo`). */
import { quoted, t } from './i18n'

export interface AuthChallenge {
  /** Host of the server (or of the proxy) that asks. */
  host: string
  port: number
  /** Chromium's name of the scheme: "basic", "digest", "ntlm", "negotiate". */
  scheme: string
  /** The realm the server announces: free text of the site. */
  realm: string
  isProxy: boolean
  /** The address of the request that was refused. */
  url: string
  /** The proxy that asks is an HTTPS one: the login reaches it inside that connection, whatever the page uses. */
  encryptedProxy?: boolean
  /** This very request was already given a login, and it was refused (Electron's `firstAuthAttempt` is false). */
  refused?: boolean
}

/** What the panel shows. `id` ties the answer to the question. */
export interface AuthRequest {
  id: string
  /** "example.com", or "example.com:8080" when the port is not the usual one of the scheme. */
  host: string
  realm: string
  scheme: string
  isProxy: boolean
  /** False when the connection is not encrypted (http, or a proxy that does not say): what is sent can be read on the way, whatever the scheme. */
  secure: boolean
  /** The panel offers « Se souvenir jusqu’à la fermeture de Lucium » (a proxy asked from an ordinary tab, see `proxyLoginScope`). */
  rememberable?: true
}

export interface Credentials {
  username: string
  password: string
}

/** No field of the panel takes more than this: a longer answer is not a login. */
export const AUTH_FIELD_MAX = 512
/** A realm is text the site chooses: it is shown cut, never in full. */
export const AUTH_REALM_MAX = 120

const DEFAULT_PORTS: Record<string, number> = { 'http:': 80, 'https:': 443 }

/** The request of the panel for a challenge: the host with its port when unusual, the scheme in lower case, the realm bounded. */
export function authRequestOf(id: string, challenge: AuthChallenge): AuthRequest {
  const protocol = URL.canParse(challenge.url) ? new URL(challenge.url).protocol : ''
  const usual = !challenge.isProxy && DEFAULT_PORTS[protocol] === challenge.port
  const host = usual || !challenge.port ? challenge.host : `${challenge.host}:${challenge.port}`
  return {
    id,
    host,
    realm: challenge.realm.trim().slice(0, AUTH_REALM_MAX),
    scheme: challenge.scheme.toLowerCase(),
    isProxy: challenge.isProxy,
    // Digest does not send the password itself, but its answer can be read on the way and tried against a list of passwords at leisure: only an
    // encrypted connection is secure. A proxy is reached in the clear unless Lucium put the session on an HTTPS one.
    secure: challenge.isProxy ? challenge.encryptedProxy === true : protocol === 'https:'
  }
}

/** The same server asking for the same realm: one refusal answers them all. */
export function sameChallenge(a: AuthRequest, b: AuthRequest): boolean {
  return a.host === b.host && a.realm === b.realm && a.scheme === b.scheme && a.isProxy === b.isProxy
}

export interface AuthText {
  title: string
  /** Under the title: who asks, for a proxy; for a site, whose title already says it, only the name the site gives to what it protects (none: no sentence). */
  message?: string
  /** Shown under the fields when the password would be readable on the way. */
  warning?: string
}

export function authText(request: AuthRequest): AuthText {
  const who = t('http-auth.le-proxy-host', { host: request.host })
  const realm = request.realm ? ` (${quoted(request.realm)})` : ''
  return {
    title: request.isProxy ? t('http-auth.connexion-au-proxy') : t('http-auth.connexion-requise'),
    ...(request.isProxy ? { message: t('http-auth.who-demande-un-nom-d-utilisateur-et-un-mot-de', { who, realm }) } : request.realm ? { message: t('http-auth.le-site-indique', { realm: quoted(request.realm) }) } : {}),
    ...(request.secure ? {} : { warning: request.scheme === 'digest' ? t('http-auth.cette-connexion-n-est-pas-chiffree-digest') : t('http-auth.cette-connexion-n-est-pas-chiffree-le-mot-de-passe') })
  }
}

/** Credentials the engine may hand to the page's request: two strings of a sane length (empty is allowed: some servers ask for a token as the password alone). */
export function credentialsOf(value: unknown): Credentials | null {
  const v = value as Partial<Credentials> | null
  if (!v || typeof v.username !== 'string' || typeof v.password !== 'string') return null
  if (v.username.length > AUTH_FIELD_MAX || v.password.length > AUTH_FIELD_MAX) return null
  return { username: v.username, password: v.password }
}

/**
 * Where the login of a proxy may be remembered: the profile of the tab that asks, or null when nothing is to be remembered or handed back. Only a
 * proxy (never a server's login), and never from a private window, a private tab or a container, whose identity is apart.
 */
export function proxyLoginScope(state: { tabs: readonly { id: string; spaceId: string; private?: boolean; container?: string }[]; spaces: readonly { id: string; profileId: string }[] }, pageId: string, request: AuthRequest, privateWindow: boolean): string | null {
  if (!request.isProxy || privateWindow) return null
  const tab = state.tabs.find((t) => t.id === pageId)
  if (!tab || tab.private === true || tab.container) return null
  return state.spaces.find((space) => space.id === tab.spaceId)?.profileId ?? null
}

/**
 * The proxy logins the person asked to be remembered. In memory only: nothing is written, and it is gone when Lucium quits. A login is handed to
 * every request that asks (a page has several in flight at once); it is forgotten when the proxy refuses it, and the person is asked.
 */
export class ProxyLoginMemory {
  private readonly kept = new Map<string, { credentials: Credentials; given: Set<string> }>()

  private key(scope: string, request: AuthRequest): string {
    return JSON.stringify([scope, request.host, request.realm, request.scheme])
  }

  keep(scope: string, request: AuthRequest, credentials: Credentials, pageId: string): void {
    this.kept.set(this.key(scope, request), { credentials, given: new Set([pageId]) })
  }

  recall(scope: string, request: AuthRequest, pageId: string): Credentials | null {
    const entry = this.kept.get(this.key(scope, request))
    entry?.given.add(pageId)
    return entry?.credentials ?? null
  }

  /** A request of `pageId` was refused. A page that was never given the kept login was refused with another one: nothing is forgotten. */
  forget(scope: string, request: AuthRequest, pageId: string): void {
    const key = this.key(scope, request)
    if (this.kept.get(key)?.given.has(pageId)) this.kept.delete(key)
  }
}
