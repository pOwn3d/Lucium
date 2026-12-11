// The rules of `chrome.userScripts`, as pure functions: what a registration may say, on which pages a script runs, and the switch of an extension.
// This is code the person did not review, run inside web pages: an extension has none of it until the person allows that extension in that profile
// (off by default), and it never reaches a private window, a page of Lucium or of an extension, the Chrome Web Store or Google's sign-in.

import { insidePath } from './extension-page'
import { globMatch, hasHostAccess, isMatchPattern, matchPattern, type ExtensionAccess } from './extension-access'
import { isGoogleSignInUrl } from './google-sign-in'
import type { ProfileOverrides } from './profiles'
import { isRecord } from './record'
import type { UserRunAt } from './user-scripts-wire'

export const USER_SCRIPT_LIMITS = {
  scripts: 1000,
  worlds: 64,
  patterns: 1000,
  sources: 100,
  /** Characters of code one extension may keep registered in a profile. */
  code: 32 * 1024 * 1024,
  id: 256,
  csp: 4096
} as const

export type UserScriptSource = { code: string } | { file: string }

export interface UserScript {
  id: string
  matches: string[]
  excludeMatches?: string[]
  includeGlobs?: string[]
  excludeGlobs?: string[]
  js: UserScriptSource[]
  allFrames: boolean
  runAt: UserRunAt
  world: 'MAIN' | 'USER_SCRIPT'
  worldId?: string
}

export interface UserWorldConfig {
  worldId?: string
  csp?: string
  messaging?: boolean
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string }
const no = (error: string): { ok: false; error: string } => ({ ok: false, error })

const RUN_AT: readonly string[] = ['document_start', 'document_end', 'document_idle']

function texts(raw: unknown, name: string, check: (value: string) => boolean): Parsed<string[] | undefined> {
  if (raw === undefined || raw === null) return { ok: true, value: undefined }
  if (!Array.isArray(raw) || raw.length > USER_SCRIPT_LIMITS.patterns || !raw.every((entry) => typeof entry === 'string' && entry !== '' && check(entry))) return no(`Invalid value for '${name}'.`)
  return { ok: true, value: [...(raw as string[])] }
}

function sources(raw: unknown): Parsed<UserScriptSource[]> {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > USER_SCRIPT_LIMITS.sources) return no("'js' must list at least one source.")
  const out: UserScriptSource[] = []
  for (const entry of raw) {
    if (!isRecord(entry) || (entry['code'] === undefined) === (entry['file'] === undefined)) return no("A source must have exactly one of 'code' or 'file'.")
    if (typeof entry['code'] === 'string') out.push({ code: entry['code'] })
    else {
      const file = insidePath(entry['file'])
      if (file === undefined) return no("Invalid value for 'file': a path inside the extension is expected.")
      out.push({ file })
    }
  }
  return { ok: true, value: out }
}

const isWorldId = (value: unknown): value is string => typeof value === 'string' && value !== '' && value.length <= USER_SCRIPT_LIMITS.id && !value.startsWith('_')

/**
 * One script of `register` (complete) or of `update` (`previous`: what is registered, whose fields the update keeps when it says nothing of them).
 */
export function parseUserScript(raw: unknown, previous?: UserScript): Parsed<UserScript> {
  if (!isRecord(raw)) return no('A user script must be an object.')
  const id = raw['id']
  if (typeof id !== 'string' || id === '' || id.length > USER_SCRIPT_LIMITS.id) return no('A user script must have an id.')
  if (id.startsWith('_')) return no(`Script's ID '${id}' must not start with '_'`)
  const said = (key: string): unknown => (raw[key] === undefined || raw[key] === null ? (previous as unknown as Record<string, unknown> | undefined)?.[key] : raw[key])
  const matches = texts(said('matches'), 'matches', isMatchPattern)
  if (!matches.ok) return matches
  const excludeMatches = texts(said('excludeMatches'), 'excludeMatches', isMatchPattern)
  if (!excludeMatches.ok) return excludeMatches
  const includeGlobs = texts(said('includeGlobs'), 'includeGlobs', (glob) => glob.length <= 2048)
  if (!includeGlobs.ok) return includeGlobs
  const excludeGlobs = texts(said('excludeGlobs'), 'excludeGlobs', (glob) => glob.length <= 2048)
  if (!excludeGlobs.ok) return excludeGlobs
  if (!matches.value?.length) return no(`User script with ID '${id}' must specify at least one match.`)
  const js = sources(said('js'))
  if (!js.ok) return no(`User script with ID '${id}': ${js.error}`)
  const runAt = said('runAt') ?? 'document_idle'
  if (typeof runAt !== 'string' || !RUN_AT.includes(runAt)) return no("Invalid value for 'runAt'.")
  const world = said('world') ?? 'USER_SCRIPT'
  if (world !== 'MAIN' && world !== 'USER_SCRIPT') return no("Invalid value for 'world'.")
  const allFrames = said('allFrames') ?? false
  if (typeof allFrames !== 'boolean') return no("Invalid value for 'allFrames'.")
  const worldId = said('worldId')
  if (worldId !== undefined && worldId !== '' && !isWorldId(worldId)) return no("Invalid value for 'worldId'.")
  if (world === 'MAIN' && isWorldId(worldId)) return no("'worldId' cannot be set for the MAIN world.")
  return {
    ok: true,
    value: {
      id,
      matches: matches.value,
      ...(excludeMatches.value ? { excludeMatches: excludeMatches.value } : {}),
      ...(includeGlobs.value ? { includeGlobs: includeGlobs.value } : {}),
      ...(excludeGlobs.value ? { excludeGlobs: excludeGlobs.value } : {}),
      js: js.value,
      allFrames,
      runAt: runAt as UserRunAt,
      world,
      ...(isWorldId(worldId) ? { worldId } : {})
    }
  }
}

export function parseWorldConfig(raw: unknown): Parsed<UserWorldConfig> {
  if (!isRecord(raw)) return no('The properties of a world must be an object.')
  const { worldId, csp, messaging } = raw
  if (worldId !== undefined && worldId !== '' && !isWorldId(worldId)) return no("Invalid value for 'worldId'.")
  if (csp !== undefined && (typeof csp !== 'string' || csp.length > USER_SCRIPT_LIMITS.csp || /[\r\n\0]/.test(csp))) return no("Invalid value for 'csp'.")
  if (messaging !== undefined && typeof messaging !== 'boolean') return no("Invalid value for 'messaging'.")
  return { ok: true, value: { ...(isWorldId(worldId) ? { worldId } : {}), ...(csp !== undefined ? { csp } : {}), ...(messaging !== undefined ? { messaging } : {}) } }
}

/** The pages a user script may run in at all, whatever it asks: pages of the web, never the Chrome Web Store nor Google's sign-in. */
export function isUserScriptPage(url: string): boolean {
  if (typeof url !== 'string' || !URL.canParse(url)) return false
  const { protocol, hostname, pathname } = new URL(url)
  if (protocol !== 'http:' && protocol !== 'https:') return false
  const host = hostname.replace(/\.$/, '')
  if (host === 'chromewebstore.google.com' || (host === 'chrome.google.com' && pathname.startsWith('/webstore'))) return false
  return !isGoogleSignInUrl(url)
}

/** `*` any run of characters, `?` any one, as the globs of a user script are read. Bounded like the other globs. */
export function userGlobMatches(glob: string, url: string): boolean {
  if (!glob.includes('?')) return globMatch(glob, url, { maxPattern: 2048, maxText: 8192, maxSteps: 200_000 })
  if (glob.length > 2048 || url.length > 8192) return false
  let p = 0
  let t = 0
  let star = -1
  let mark = 0
  let steps = 0
  while (t < url.length) {
    if (++steps > 200_000) return false
    if (p < glob.length && glob[p] === '*') {
      star = p++
      mark = t
    } else if (p < glob.length && (glob[p] === '?' || glob[p] === url[t])) {
      p++
      t++
    } else if (star >= 0) {
      p = star + 1
      t = ++mark
    } else return false
  }
  while (p < glob.length && glob[p] === '*') p++
  return p === glob.length
}

/**
 * Whether a registered script runs on this page: a page user scripts may reach, one the extension has a host permission for (a registration
 * never widens what the extension may read), and one the script itself names.
 */
export function userScriptRunsOn(script: UserScript, access: ExtensionAccess, url: string): boolean {
  if (!isUserScriptPage(url) || !hasHostAccess(access, url)) return false
  if (!script.matches.some((pattern) => matchPattern(pattern, url))) return false
  if (script.excludeMatches?.some((pattern) => matchPattern(pattern, url))) return false
  if (script.includeGlobs?.length && !script.includeGlobs.some((glob) => userGlobMatches(glob, url))) return false
  return !script.excludeGlobs?.some((glob) => userGlobMatches(glob, url))
}

/** The line of the details of an extension that lets it run user scripts in a profile: there only when the manifest asks for `userScripts`, on only when the person allowed it. */
export function userScriptsSwitch(facts: { permissions: ReadonlyArray<{ id: string }> } | null | undefined, profiles: ProfileOverrides, profileId: string, extensionId: string): { shown: boolean; on: boolean } {
  return { shown: facts?.permissions.some((permission) => permission.id === 'userScripts') === true, on: profiles[profileId]?.userScriptExtensions?.includes(extensionId) === true }
}
