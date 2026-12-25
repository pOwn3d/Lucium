// The signature of the update feed. The server that holds the feed is not the party that is believed: a feed is believed when a key built into the
// application signed it (update-feed-keys.ts). Without that, whoever can write on the server, or answer in its place, could offer a version,
// name a download page, or tell a copy that its version was withdrawn.
//
// Where the signature is, defined on the bytes of the file, not on what a JSON reader makes of them:
//
//   a signed feed  =  BODY  +  ',\n  "signatures": ["<s1>"(, "<sN>")*]\n}\n'        (1 to MAX_SIGNATURES signatures)
//   what is signed =  BODY  +  '\n}\n'                                               (the feed as it was before it was signed)
//
// Each <s> is the Ed25519 signature (node:crypto, 64 bytes, in base64 with its padding: 88 characters) of exactly those signed bytes. The file
// stays one JSON object, which Squirrel.Mac reads as before (it ignores the key). Lucium checks the signatures first and then reads ONLY the
// signed bytes: nothing outside them is ever parsed, so no second "signatures" key, no spacing and no reordering can make two readers disagree.
// One file, replaced in one rename on the server: there is no moment when a feed and its signature do not go together.
//
// Several signatures, because a key changes: a feed is signed by every private key the maintainer holds (the current one, the next one during a
// change, the previous one for the copies that only know that one), and a copy takes the feed when one signature is by one of its keys.
//
// This module imports nothing of the project: the scripts load it as it is (scripts/publish-update.mjs, scripts/feed-key.mjs).

import { spawnSync } from 'node:child_process'
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The key of the feed that carries its signatures. */
export const SIGNATURES_KEY = 'signatures'
/** How many public keys an application may carry: one, or two while the key is being changed. */
export const MAX_PUBLIC_KEYS = 2
/** How many signatures a feed may carry (the current key, the next one, the previous one, and one to spare). */
export const MAX_SIGNATURES = 4

/**
 * The private keys are kept in the keychain of the Mac that publishes, never in a plain file. The names below are those their files had, and still
 * name them: a file of one of these names in the folder is a key left unencrypted, which the publication refuses (scripts/feed-key.mjs --import).
 * The folder is under the home folder, outside the repository, beside the file of the servers and the journal.
 */
export const FEED_KEY_FOLDER = ['Library', 'Application Support', 'lucium-secrets']
/** The private key every feed is signed with. Its public key is in update-feed-keys.ts. */
export const FEED_KEY_FILE = 'feed-key.pem'
/** The key that is taking over, during a change: its public key is in update-feed-keys.ts too. */
export const NEXT_FEED_KEY_FILE = 'feed-key-next.pem'
/** The key that was replaced: still signs, for the copies that carry only its public key, until it is deleted. */
export const PREVIOUS_FEED_KEY_FILE = 'feed-key-previous.pem'

/** The end of a feed before it is signed, and of every signed feed. */
const CLOSING = '\n}\n'
const ONE_SIGNATURE = '[A-Za-z0-9+/]{86}=='
/** The end of a signed feed. Anchored at the end of the file: what comes before it, plus `CLOSING`, is what was signed. */
const TRAILER = new RegExp(`,\\n {2}"${SIGNATURES_KEY}": \\[("${ONE_SIGNATURE}"(?:, "${ONE_SIGNATURE}"){0,${MAX_SIGNATURES - 1}})\\]\\n\\}\\n$`)
/** No trailer is longer than this (four signatures of 88 characters, their quotes and commas, the key). */
const TRAILER_MAX_BYTES = 512
/** The DER header of an Ed25519 public key (SubjectPublicKeyInfo); the 32 bytes of the key follow it. */
const SPKI_HEADER = Buffer.from('302a300506032b6570032100', 'hex')
const PUBLIC_KEY = /^[A-Za-z0-9+/]{43}=$/

function publicKeyObject(key: string): KeyObject | null {
  if (!PUBLIC_KEY.test(key)) return null
  const raw = Buffer.from(key, 'base64')
  if (raw.length !== 32) return null
  return createPublicKey({ key: Buffer.concat([SPKI_HEADER, raw]), format: 'der', type: 'spki' })
}

/**
 * What is wrong with the list of public keys an application is built with; empty when a build may carry it. An empty list is a problem: every
 * copy of such a build refuses every feed.
 */
export function publicKeyProblems(keys: readonly unknown[]): string[] {
  if (keys.length === 0) {
    return ['src/main/update-feed-keys.ts holds no public key: a copy of this build would refuse every update feed. Run `node scripts/feed-key.mjs` once, and put the public key it prints in UPDATE_FEED_PUBLIC_KEYS']
  }
  const problems: string[] = []
  if (keys.length > MAX_PUBLIC_KEYS) problems.push(`src/main/update-feed-keys.ts holds ${keys.length} public keys: ${MAX_PUBLIC_KEYS} at most, and two only while the key is being changed`)
  keys.forEach((key, at) => {
    if (typeof key !== 'string' || !publicKeyObject(key)) problems.push(`key ${at + 1} of src/main/update-feed-keys.ts is not an Ed25519 public key as scripts/feed-key.mjs prints it (32 bytes in base64, 44 characters)`)
    else if (keys.indexOf(key) !== at) problems.push(`key ${at + 1} of src/main/update-feed-keys.ts is there twice`)
  })
  return problems
}

/** A signed feed taken apart: the bytes that were signed, and its signatures. Null when the file does not end as a signed feed ends. */
export function splitSignedFeed(feed: Uint8Array): { signed: Buffer; signatures: string[] } | null {
  const bytes = Buffer.from(feed.buffer, feed.byteOffset, feed.byteLength)
  const tail = bytes.subarray(Math.max(0, bytes.length - TRAILER_MAX_BYTES)).toString('latin1')
  const found = TRAILER.exec(tail)
  if (!found) return null
  const body = bytes.subarray(0, bytes.length - (tail.length - found.index))
  return { signed: Buffer.concat([body, Buffer.from(CLOSING)]), signatures: (found[1] as string).split(', ').map((quoted) => quoted.slice(1, -1)) }
}

export type VerifiedFeed = { ok: true; signed: Uint8Array } | { ok: false; problem: string }

/**
 * The bytes of `feed` that one of `publicKeys` signed, which are the only ones to read; or why the feed is refused. No key at all refuses
 * everything: a build without a key believes no feed.
 */
export function verifyFeed(feed: Uint8Array, publicKeys: readonly string[]): VerifiedFeed {
  const keys = publicKeys.map(publicKeyObject).filter((key): key is KeyObject => key !== null)
  if (keys.length === 0) return { ok: false, problem: 'this build carries no public key for the update feed, so it believes none' }
  const split = splitSignedFeed(feed)
  if (!split) return { ok: false, problem: 'it carries no signature' }
  const signedBy = split.signatures.some((signature) => keys.some((key) => verify(null, split.signed, key, Buffer.from(signature, 'base64'))))
  return signedBy ? { ok: true, signed: split.signed } : { ok: false, problem: `none of its ${split.signatures.length} signature(s) is by a key of this build` }
}

/** The feed as it was before it was signed: the signed bytes of a signed feed, or the text itself when it ends with no signature. */
export function unsignedFeedText(text: string): string {
  return splitSignedFeed(Buffer.from(text, 'utf8'))?.signed.toString('utf8') ?? text
}

/** A new pair: the private key as a PEM text (PKCS#8), to write in a file nobody else reads, and the public key as the application carries it. */
export function newFeedKeyPair(): { privatePem: string; publicKey: string } {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  return { privatePem: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(), publicKey: publicKeyText(publicKey) }
}

const publicKeyText = (key: KeyObject): string => key.export({ format: 'der', type: 'spki' }).subarray(SPKI_HEADER.length).toString('base64')

/** The public key of a private key given as its PEM text. Throws when the text is not an Ed25519 private key; the message never holds the text. */
export function publicKeyOfPrivate(privatePem: string): string {
  return publicKeyText(createPublicKey(ed25519Private(privatePem)))
}

function ed25519Private(privatePem: string): KeyObject {
  let key: KeyObject
  try {
    key = createPrivateKey({ key: privatePem, format: 'pem' })
  } catch (error) {
    // Only the code of the error: its message is OpenSSL's, and nothing of the file is to be printed.
    throw new Error(`not a private key in PEM (${(error as NodeJS.ErrnoException).code ?? 'unreadable'})`)
  }
  if (key.asymmetricKeyType !== 'ed25519') throw new Error(`a key of the type ${key.asymmetricKeyType ?? 'unknown'}, not ed25519`)
  return key
}

/**
 * `unsigned` with one signature by each private key. `unsigned` must be the JSON object the publication writes (it ends with a closing brace on
 * its own line) and carry no "signatures" key yet: the result is that object with the key added at its end.
 */
export function signFeedText(unsigned: string, privatePems: readonly string[]): string {
  if (privatePems.length === 0 || privatePems.length > MAX_SIGNATURES) throw new Error(`a feed carries 1 to ${MAX_SIGNATURES} signatures, not ${privatePems.length}`)
  if (!unsigned.endsWith(CLOSING) || splitSignedFeed(Buffer.from(unsigned, 'utf8'))) throw new Error('the feed to sign is not an unsigned JSON object that ends with a closing brace on its own line')
  const parsed: unknown = JSON.parse(unsigned)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed) || Object.keys(parsed).length === 0 || SIGNATURES_KEY in parsed) {
    throw new Error(`the feed to sign is not a JSON object with keys and without "${SIGNATURES_KEY}"`)
  }
  const bytes = Buffer.from(unsigned, 'utf8')
  const signatures = privatePems.map((pem) => sign(null, bytes, ed25519Private(pem)).toString('base64'))
  return `${unsigned.slice(0, -CLOSING.length)},\n  "${SIGNATURES_KEY}": [${signatures.map((signature) => `"${signature}"`).join(', ')}]${CLOSING}`
}

/** Where the private keys are kept. Each is named as its file was (FEED_KEY_FILE and the two others). */
export interface FeedKeyStore {
  /** The PEM of the key, null when there is none. Throws when the store cannot be asked. */
  read: (name: string) => string | null
  /** Keeps a key under a free name, never in place of another. Throws when it was not kept as given. */
  add: (name: string, pem: string) => void
}

/** The service of the items of the keychain; the account of each is the name of the key without ".pem". */
export const FEED_KEY_SERVICE = 'lucium-update-feed-key'
/** The exit status of `security` for an item that is not there. */
const ITEM_NOT_FOUND = 44

/** One run of `security`, the tool of macOS for the keychain: its standard input, its exit status and its standard output. */
export type SecurityTool = (args: string[], input?: string) => { status: number | null; stdout: string }

// Its error output is dropped: nothing it says is to be printed beside a key.
const securityTool: SecurityTool = (args, input) => {
  const done = spawnSync('/usr/bin/security', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'ignore'] })
  return { status: done.status, stdout: done.stdout ?? '' }
}

/**
 * The login keychain. A key is encrypted there at rest, so a copy of the files or of a backup does not give it away; a program running as the
 * maintainer while the keychain is unlocked can still ask for it, which is what a publication without a typed passphrase means.
 */
export function keychainKeyStore(security: SecurityTool = securityTool): FeedKeyStore {
  const account = (name: string): string => name.replace(/\.pem$/, '')
  const read = (name: string): string | null => {
    const done = security(['find-generic-password', '-s', FEED_KEY_SERVICE, '-a', account(name), '-w'])
    if (done.status === ITEM_NOT_FOUND) return null
    if (done.status !== 0) throw new Error(`the keychain could not be asked for ${account(name)} (security: ${done.status ?? 'not started'}): the login keychain of the Mac that publishes must be unlocked`)
    // Kept in base64: a PEM has several lines.
    return Buffer.from(done.stdout.trim(), 'base64').toString('utf8')
  }
  return {
    read,
    add: (name, pem) => {
      // On the standard input of `security -i`, never among its arguments, which every process of the Mac can list.
      security(['-i'], `add-generic-password -s ${FEED_KEY_SERVICE} -a ${account(name)} -w ${Buffer.from(pem, 'utf8').toString('base64')}\n`)
      // The status of `security -i` is not relied on: the key is read back.
      if (read(name) !== pem) throw new Error(`${account(name)} was not kept in the keychain`)
    }
  }
}

/** The public keys of an operation of scripts/feed-key.mjs, or why it was refused. Nothing of a private key is in either. */
export type FeedKeyAnswer = { ok: true; keys: { file: string; publicKey: string }[] } | { ok: false; problem: string }

const KEY_FILES = [FEED_KEY_FILE, NEXT_FEED_KEY_FILE, PREVIOUS_FEED_KEY_FILE]
const keyName = (file: string): string => file.replace(/\.pem$/, '')
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))
/** lstat, not exists: a link that leads nowhere is still a name that is taken. */
const isThere = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false }) !== undefined
const plainFileProblem = (path: string): string =>
  `${path} is a private key in a plain file: keep it in the keychain with \`node scripts/feed-key.mjs --import\`, check its backup, then delete the file`

/** Makes a key in the keychain (FEED_KEY_FILE, or NEXT_FEED_KEY_FILE beside it). Writes no file and never replaces a key. */
export function makeFeedKey(dir: string, store: FeedKeyStore, file: string): FeedKeyAnswer {
  try {
    const path = join(dir, file)
    if (isThere(path)) return { ok: false, problem: plainFileProblem(path) }
    if (store.read(file) !== null) return { ok: false, problem: `${keyName(file)} is there already, and is never replaced: installed copies believe the feeds it signs` }
    if (file !== FEED_KEY_FILE && store.read(FEED_KEY_FILE) === null) {
      return { ok: false, problem: `the keychain holds no ${keyName(FEED_KEY_FILE)}: --next makes the key that takes over from it. Without a first key, run the script with no option` }
    }
    const pair = newFeedKeyPair()
    store.add(file, pair.privatePem)
    return { ok: true, keys: [{ file, publicKey: pair.publicKey }] }
  } catch (error) {
    return { ok: false, problem: messageOf(error) }
  }
}

/** Keeps in the keychain the keys left in files of the folder. Every file is checked before the first one is kept; no file is deleted. */
export function importFeedKeys(dir: string, store: FeedKeyStore): FeedKeyAnswer {
  const found: { file: string; pem: string; publicKey: string; held: boolean }[] = []
  for (const file of KEY_FILES) {
    const path = join(dir, file)
    const stat = lstatSync(path, { throwIfNoEntry: false })
    if (!stat) continue
    if (!stat.isFile()) return { ok: false, problem: `${path} is not a plain file (a link or a folder): a private key is a file of its own` }
    try {
      const pem = readFileSync(path, 'utf8')
      const publicKey = publicKeyOfPrivate(pem)
      const kept = store.read(file)
      if (kept !== null && publicKeyOfPrivate(kept) !== publicKey) return { ok: false, problem: `the keychain already holds another key under the name ${keyName(file)}: it is never replaced` }
      found.push({ file, pem, publicKey, held: kept !== null })
    } catch (error) {
      return { ok: false, problem: `${path} cannot be used: ${messageOf(error)}` }
    }
  }
  if (found.length === 0) return { ok: false, problem: `No key file of the feed in ${dir}` }
  try {
    for (const key of found) if (!key.held) store.add(key.file, key.pem)
  } catch (error) {
    return { ok: false, problem: messageOf(error) }
  }
  return { ok: true, keys: found.map(({ file, publicKey }) => ({ file, publicKey })) }
}

/** The public half of each key of the keychain. */
export function shownFeedKeys(store: FeedKeyStore): FeedKeyAnswer {
  const keys: { file: string; publicKey: string }[] = []
  for (const file of KEY_FILES) {
    try {
      const pem = store.read(file)
      if (pem !== null) keys.push({ file, publicKey: publicKeyOfPrivate(pem) })
    } catch (error) {
      return { ok: false, problem: `${keyName(file)} cannot be used: ${messageOf(error)}` }
    }
  }
  return keys.length > 0 ? { ok: true, keys } : { ok: false, problem: 'No key of the feed in the keychain: `node scripts/feed-key.mjs` makes one, `--import` brings in one kept in a file' }
}

/** What the publication asks of the keys (src/main/publish-update.ts, `PublishDeps.feedKeys`). */
export interface FeedKeys {
  /** Signs a feed with every private key of the keychain; `keys` says how many. A problem instead when a key is missing, left in a plain file, or not one the builds carry. */
  sign: (unsigned: string) => { ok: true; text: string; keys: number } | { ok: false; problem: string }
  /** The signed part of a feed read from the server, when a key of the builds or of the keychain signed it; null otherwise. */
  signedPart: (text: string) => string | null
}

/**
 * The keys of a publication: the private ones in the keychain (`store`), read at the moment a feed is signed and never before, and `publicKeys`, the
 * ones the builds carry. `dir` is the folder where a key must not be left in a plain file. Nothing of a private key is ever returned or put in a
 * message.
 */
export function feedKeysIn(dir: string, publicKeys: readonly string[], store: FeedKeyStore = keychainKeyStore()): FeedKeys {
  /** The private keys with their public halves, or what is wrong. */
  const load = (): { ok: true; keys: { file: string; pem: string; publicKey: string }[] } | { ok: false; problem: string } => {
    const listed = publicKeyProblems(publicKeys)
    if (listed.length > 0) return { ok: false, problem: listed.join('\n    ') }
    const keys: { file: string; pem: string; publicKey: string }[] = []
    for (const file of KEY_FILES) {
      const path = join(dir, file)
      if (isThere(path)) return { ok: false, problem: plainFileProblem(path) }
      let pem: string | null
      let publicKey: string
      try {
        pem = store.read(file)
        if (pem === null) {
          if (file !== FEED_KEY_FILE) continue
          return { ok: false, problem: `the keychain holds no ${keyName(file)}: it is the private key the feed is signed with. \`node scripts/feed-key.mjs\` makes it; a key kept in a file is brought in with \`--import\`` }
        }
        publicKey = publicKeyOfPrivate(pem)
      } catch (error) {
        return { ok: false, problem: `${keyName(file)} cannot be used: ${messageOf(error)}` }
      }
      // The previous key is the one the builds no longer carry: only the two others must be in the list.
      if (file !== PREVIOUS_FEED_KEY_FILE && !publicKeys.includes(publicKey)) {
        return { ok: false, problem: `the public key of ${keyName(file)} (${publicKey}) is not in src/main/update-feed-keys.ts: the copies would refuse a feed it signs` }
      }
      keys.push({ file, pem, publicKey })
    }
    return { ok: true, keys }
  }
  return {
    sign: (unsigned) => {
      const loaded = load()
      if (!loaded.ok) return loaded
      let text: string
      try {
        text = signFeedText(unsigned, loaded.keys.map((key) => key.pem))
      } catch (error) {
        return { ok: false, problem: error instanceof Error ? error.message : String(error) }
      }
      // What a copy will do with it: a signature that does not check here would be refused everywhere.
      const checked = verifyFeed(Buffer.from(text, 'utf8'), publicKeys)
      if (!checked.ok || Buffer.from(checked.signed).toString('utf8') !== unsigned) return { ok: false, problem: 'the feed that was just signed does not check against the public keys of src/main/update-feed-keys.ts' }
      return { ok: true, text, keys: loaded.keys.length }
    },
    signedPart: (text) => {
      const loaded = load()
      // A feed signed by the previous key is still one of ours: its public half is derived from the key of the keychain.
      const accepted = [...publicKeys, ...(loaded.ok ? loaded.keys.map((key) => key.publicKey) : [])]
      const checked = verifyFeed(Buffer.from(text, 'utf8'), [...new Set(accepted)])
      return checked.ok ? Buffer.from(checked.signed).toString('utf8') : null
    }
  }
}
