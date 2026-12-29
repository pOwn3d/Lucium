// The personal access tokens of the GitLab live folders ("my merge requests"), one per host, kept on this Mac only.
//
// A token is sealed with the keychain of the system before it is written (`SecretBox`, sync/secret-box.ts: `safeStorage` of Electron, which seals
// with a key of the macOS keychain item "Lucium Safe Storage"): the file (0600, in the data folder, beside the state and not part of it) holds
// sealed bytes only, so a copy of the profile on another machine, a backup or a look at the disk reveals no token. The vault helper of the
// passwords (vault-keychain.ts) is not used: it keeps one key behind a fingerprint and asks for it at every read, where a folder looks every
// half hour without anybody there.
//
// Rules this file keeps, each with its test (live-tokens.test.ts):
//  - the token never leaves as text but through `get`, which the look of a "mine" folder alone calls (live-fetch.ts), once per look and only
//    for that folder's host; `has`, `set` and `clear` never open a sealed value;
//  - no log, no error message and no return value holds a token or a part of one: what is logged is a kind;
//  - nothing is written in clear: where the system cannot seal, `set` refuses (a token is never stored unsealed);
//  - everything read from the file is hostile: bounded, parsed again, a damaged file counts as "no token".

import { existsSync, rmSync } from 'node:fs'
import type { Folder, Session, Space } from '@shared/model'
import { isGitlabHost, LIVE_FOLDERS_MAX } from '@shared/live-folders'
import { isLiveToken } from '@shared/live-token'
import { isRecord } from '@shared/record'
import { writePrivateFile } from '../password-vault'
import { readTextBounded } from '../persist'
import type { SecretBox } from '../sync/secret-box'

/** The file beside the state. */
export const LIVE_TOKENS_FILE = 'live-folder-tokens.json'
const FILE_MAX_BYTES = 256 * 1024
/** A sealed token is a few hundred bytes (a token of at most 512 characters, then the sealing). */
const SEALED_MAX_BASE64 = 4096

export type LiveTokenFailure = 'unavailable' | 'unreadable' | 'full'

/** A token that cannot be kept or opened here. The message holds the kind, never a token. */
export class LiveTokenError extends Error {
  constructor(readonly kind: LiveTokenFailure) {
    super(`live folder token: ${kind}`)
    this.name = 'LiveTokenError'
  }
}

export interface LiveTokenPort {
  /** A token is kept for this host. Opens nothing. */
  has(host: string): boolean
  /** Seals and keeps the token of this host (one per host: it replaces the one there). Throws LiveTokenError. */
  set(host: string, token: string): void
  /** Forgets the token of this host. */
  clear(host: string): void
  /** The token of this host, or null when none is kept. Throws LiveTokenError when it is kept but cannot be opened here. */
  get(host: string): string | null
}

interface TokenFile {
  v: 1
  /** host -> the sealed token in base64. */
  tokens: Record<string, string>
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

export class LiveTokens implements LiveTokenPort {
  constructor(
    private readonly path: string,
    private readonly box: () => SecretBox,
    private readonly log: (message: string) => void = (message) => console.warn(message)
  ) {}

  /** The file as it is, or an empty one when there is none or it is not one (a hand-made or damaged file holds no token). */
  private read(): TokenFile {
    const empty: TokenFile = { v: 1, tokens: {} }
    if (!existsSync(this.path)) return empty
    let raw: unknown
    try {
      raw = JSON.parse(readTextBounded(this.path, FILE_MAX_BYTES))
    } catch (error) {
      this.log(`[live-folders] the token file cannot be read: ${error instanceof Error ? error.name : typeof error}`)
      return empty
    }
    if (!isRecord(raw) || raw['v'] !== 1 || !isRecord(raw['tokens'])) return empty
    const tokens: Record<string, string> = {}
    for (const [host, sealed] of Object.entries(raw['tokens'])) {
      if (Object.keys(tokens).length >= LIVE_FOLDERS_MAX) break
      if (isGitlabHost(host) && typeof sealed === 'string' && sealed.length <= SEALED_MAX_BASE64 && BASE64.test(sealed)) tokens[host] = sealed
    }
    return { v: 1, tokens }
  }

  private write(file: TokenFile): void {
    if (Object.keys(file.tokens).length === 0) {
      rmSync(this.path, { force: true })
      return
    }
    writePrivateFile(this.path, `${JSON.stringify(file)}\n`)
  }

  has(host: string): boolean {
    return isGitlabHost(host) && Object.hasOwn(this.read().tokens, host)
  }

  set(host: string, token: string): void {
    if (!isGitlabHost(host) || !isLiveToken(token)) throw new LiveTokenError('unreadable')
    const box = this.box()
    if (!box.available()) throw new LiveTokenError('unavailable')
    let sealed: string
    try {
      sealed = box.seal(Buffer.from(token, 'utf8')).toString('base64')
    } catch (error) {
      this.log(`[live-folders] the keychain could not seal a token: ${error instanceof Error ? error.name : typeof error}`)
      throw new LiveTokenError('unavailable')
    }
    const file = this.read()
    if (!Object.hasOwn(file.tokens, host) && Object.keys(file.tokens).length >= LIVE_FOLDERS_MAX) throw new LiveTokenError('full')
    this.write({ v: 1, tokens: { ...file.tokens, [host]: sealed } })
  }

  clear(host: string): void {
    if (!isGitlabHost(host)) return
    const file = this.read()
    if (!Object.hasOwn(file.tokens, host)) return
    const { [host]: _gone, ...rest } = file.tokens
    this.write({ v: 1, tokens: rest })
  }

  /** Forgets every token whose host is not in `hosts`. Opens nothing. */
  keepOnly(hosts: ReadonlySet<string>): void {
    const file = this.read()
    const gone = Object.keys(file.tokens).filter((host) => !hosts.has(host))
    if (gone.length === 0) return
    for (const host of gone) delete file.tokens[host]
    this.write(file)
  }

  get(host: string): string | null {
    if (!isGitlabHost(host)) return null
    const { tokens } = this.read()
    const sealed = Object.hasOwn(tokens, host) ? tokens[host] : undefined
    if (sealed === undefined) return null
    let token: string
    try {
      const box = this.box()
      if (!box.available()) throw new LiveTokenError('unavailable')
      token = box.open(Buffer.from(sealed, 'base64')).toString('utf8')
    } catch (error) {
      // Another machine, another user, a keychain that refuses: the person puts the token again. The log keeps the kind, never a value.
      this.log(`[live-folders] a sealed token cannot be opened here: ${error instanceof Error ? error.name : typeof error}`)
      throw new LiveTokenError('unreadable')
    }
    // What the keychain gave back is checked like what a person typed: a value that is not a token is never put in a header.
    if (!isLiveToken(token)) throw new LiveTokenError('unreadable')
    return token
  }
}

/** The hosts whose « mine » folders are in a state. */
export function mineHosts(folders: readonly Folder[]): Set<string> {
  return new Set(folders.flatMap((folder) => (folder.live?.source.kind === 'gitlab' && folder.live.source.mode === 'mine' ? [folder.live.source.host] : [])))
}

type KeptFolders = { folders: readonly Folder[]; sessions?: readonly Session[] }

/** Every folder a state keeps: a space put aside comes back with its folders, which still need their token. */
const keptFolders = (state: KeptFolders): Folder[] => [...state.folders, ...(state.sessions ?? []).flatMap((session) => session.space?.folders ?? [])]

/** The folders, shown or put aside, of the spaces of every profile but these: what an erasure of these profiles leaves in use. */
export function foldersOutsideProfiles(state: KeptFolders & { spaces: readonly Space[] }, profileIds: readonly string[]): Folder[] {
  const erased = new Set(state.spaces.filter((space) => profileIds.includes(space.profileId)).map((space) => space.id))
  const aside = (state.sessions ?? []).flatMap((session) => (session.space && !profileIds.includes(session.space.space.profileId) ? session.space.folders : []))
  return [...state.folders.filter((folder) => !erased.has(folder.spaceId)), ...aside]
}

/**
 * A token goes with the last folder of its host, those of the spaces put aside included. Only a folder seen to leave removes one: a state that was not read at launch removes nothing.
 */
export function followLiveTokens(
  store: { get(): KeptFolders; subscribe(listener: (state: KeptFolders) => void): () => void },
  tokens: () => Pick<LiveTokens, 'clear'>,
  log: (message: string, error: unknown) => void = console.error
): () => void {
  let { folders, sessions } = store.get()
  let before = mineHosts(keptFolders(store.get()))
  return store.subscribe((state) => {
    // Nothing to compare while the folders and the sessions are the same lists.
    if (state.folders === folders && state.sessions === sessions) return
    folders = state.folders
    sessions = state.sessions
    const now = mineHosts(keptFolders(state))
    for (const host of before) {
      if (now.has(host)) continue
      try {
        tokens().clear(host)
      } catch (error) {
        log('[live-folders] a token that no folder uses could not be removed:', error)
      }
    }
    before = now
  })
}
