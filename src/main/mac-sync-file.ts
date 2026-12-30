// The file one Mac hands to another (docs/etude-synchro-mac.md §5.1, §5.2, §7): the snapshot `snapshotOf` freezes, sealed with a passphrase. This module watches no folder,
// sets no timer and opens no connection: a file is passed by hand, or written and read every minute by sync/mac-folder.ts. No Electron: every rule can be tested against real files and a real cipher.
//
// Sealed like "Exporter les données" (the same primitives of export-crypto.ts: scrypt, AES-256-GCM, an HMAC `check`, a padded frame, the same bounds on the cost a
// file may ask for) but under ANOTHER format, so that neither file is taken for the other:
//   { format: "lucium-mac-sync", version: 1, kdf, cipher, check, data }
// The format name is in the header the MAC and the cipher authenticate, so renaming it in a file does not turn one kind into the other: a file of this kind cannot be
// opened by the export code (it is not a state), and an export is refused here (`not-a-mac-file`, said apart as `is-an-export`).
//
// What is inside `data` (JSON, sealed, so that the name of the Mac, the order of the files and the content are not readable from outside):
//   { kind: "lucium-mac-sync", mac: { id, name }, sequence, writtenAt, categories, withheld, snapshot }
// - `sequence` only grows from one file of a Mac to the next; a file whose sequence is not above the last one seen for that Mac is refused (an old file put back
//   over a newer one would otherwise undo what the newer one said, §7). What was seen is kept by the caller (`lastSeen`): this module holds no state.
// - `withheld` are the spaces set aside by the writer (locked): the reader must not take what it does not find of them for a deletion.
// - A file is hostile input: its size is checked before it is read, the cost of the key before it is derived, the size of the content, its depth and its number of
//   values before the snapshot is read through `parseSnapshot` and `cleanSnapshot` (the same doors as a session).
// The passphrase is never logged, stored or put in an error message.

import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { SYNC_CATEGORIES, type SyncCategory } from '@shared/sync-ipc'
import { isRecord } from '@shared/record'
import { parseSnapshot, SNAPSHOT_LIMITS, type SyncSnapshot } from '@shared/sync-snapshot'
import { replaceFileDurably } from './durable-write'
import {
  SCRYPT_DEFAULT,
  PASSPHRASE_MAX,
  deriveKeys,
  frame,
  fromBase64,
  isEncryptedExport,
  macOf,
  paddedLength,
  paramsAllowed,
  unframe,
  type ScryptParams
} from './export-crypto'
import { cleanSnapshot, type Cleaned } from './sync/inbound-filter'
import { MAX_CATEGORIES, MAX_DEVICE_NAME_CHARS, MAX_JSON_DEPTH, MAX_SESSION_VALUES, MAX_SNAPSHOT_BYTES } from './sync/limits'

export const MAC_SYNC_FORMAT = 'lucium-mac-sync'
export const MAC_SYNC_VERSION = 1

/** A phrase of another Mac's file is longer than one of an export: it is the only thing that protects a whole browsing state handed from one machine to another. */
export const MAC_SYNC_PASSPHRASE_MIN = 12

/** What the sealed JSON may hold beyond the snapshot: the name and the id of the Mac, the categories, the spaces set aside. */
const METADATA_ALLOWANCE_BYTES = 1024 * 1024
/** The most spaces a Mac sets aside (an honest one has a handful). */
export const MAX_WITHHELD = 1000
const DEVICE_ID = /^[A-Za-z0-9_-]{1,64}$/
const SALT_BYTES = 16
const NONCE_BYTES = 12
const TAG_BYTES = 16
const KEY_BYTES = 32
const LENGTH_BYTES = 4
// The sealed JSON is `{ kind, mac, sequence, …, snapshot }`: eight levels above the value of a field, whose own depth `parseSnapshot` bounds to `MAX_JSON_DEPTH`.
const MAX_PAYLOAD_DEPTH = MAX_JSON_DEPTH + 8

/** The most the sealed bytes of a content of at most `contentBytes` bytes can weigh (the frame is padded, then the tag follows). */
const sealedMax = (contentBytes: number): number => paddedLength(LENGTH_BYTES + contentBytes) + TAG_BYTES

/** What the clear part of an envelope (the format, the cost of the key, the salt, the nonce, the check) may weigh, with room to spare: about 400 bytes are written. */
const ENVELOPE_HEADER_ALLOWANCE_BYTES = 4096

/**
 * The most a file can weigh when its sealed content is at most `contentBytes` bytes: the sealed bytes in base64 (four characters for three bytes) and the clear part. A file
 * of this kind is never heavier, so a heavier one is refused before it is read; it is NOT the 64 MiB an export may weigh (docs/etude-synchro-mac.md §5.4).
 */
export const envelopeMax = (contentBytes: number): number => Math.ceil(sealedMax(contentBytes) / 3) * 4 + ENVELOPE_HEADER_ALLOWANCE_BYTES

const CONTENT_BYTES_MAX = MAX_SNAPSHOT_BYTES + METADATA_ALLOWANCE_BYTES

/** What a file may weigh, what its sealed JSON may weigh, how many values it may hold. A test passes smaller ones. */
export interface MacSyncLimits {
  fileBytes: number
  contentBytes: number
  values: number
}
export const MAC_SYNC_LIMITS: MacSyncLimits = { fileBytes: envelopeMax(CONTENT_BYTES_MAX), contentBytes: CONTENT_BYTES_MAX, values: MAX_SESSION_VALUES }

export type MacSyncErrorKind =
  | 'weak-passphrase'
  | 'not-a-mac-file'
  | 'is-an-export'
  | 'unsupported'
  | 'too-costly'
  | 'wrong-passphrase'
  | 'tampered'
  | 'too-large'
  | 'too-deep'
  | 'invalid-content'
  | 'stale-sequence'

/** An error with a kind the interface turns into a sentence; its `message` never holds the passphrase, nor any content of the file. */
export class MacSyncError extends Error {
  constructor(readonly kind: MacSyncErrorKind, message: string, readonly newer = false) {
    super(message)
    this.name = 'MacSyncError'
  }
}

/** What a Mac writes. */
export interface MacSyncContent {
  mac: { id: string; name: string }
  /** Above the sequence of every file this Mac wrote before (the caller keeps the last one). */
  sequence: number
  /** The clock of the writer, in milliseconds. */
  writtenAt: number
  /** The categories the snapshot was made for (`SnapshotOptions.categories`). */
  categories: readonly SyncCategory[]
  /** The spaces set aside (`withheldSpaces`): nothing of them is in the snapshot. */
  withheld: readonly string[]
  /** What `snapshotOf` returned. */
  snapshot: SyncSnapshot
}

/** What a Mac reads from the file of another: the content, with the snapshot cleaned for this Mac (`cleanSnapshot`). */
export interface MacSyncRead {
  mac: { id: string; name: string }
  sequence: number
  writtenAt: number
  categories: SyncCategory[]
  withheld: string[]
  /** The snapshot as `cleanSnapshot` leaves it: what a session would have kept of it. */
  snapshot: SyncSnapshot
  /** What `cleanSnapshot` left out, and why. */
  refused: Cleaned['refused']
}

export interface SealOptions {
  /** Defaults to `SCRYPT_DEFAULT`; a test passes a cheaper one (it still has to be within the limits a file may ask for). */
  params?: ScryptParams
  /** Where the salt and the nonce come from; the tests put their own. */
  random?: (bytes: number) => Buffer
  limits?: Partial<MacSyncLimits>
}

export interface OpenOptions {
  /** The clock of this Mac, for the marks that are in the future (`cleanSnapshot`). */
  now: number
  /** The last sequence seen for that Mac (its file was applied), or null/undefined for a Mac never seen. A file that is not above it is refused. */
  lastSeen?: (macId: string) => number | null | undefined
  /** The base of this Mac with the other: an entity refused for its marks, its address or its value stands in as the base holds it (`cleanSnapshot`). */
  base?: SyncSnapshot | null
  limits?: Partial<MacSyncLimits>
}

/** The limits of a file: the defaults, a given bound replacing its own; the weight of a file follows the bound of its content unless it is given too. */
export const macSyncLimits = (limits?: Partial<MacSyncLimits>): MacSyncLimits => {
  const contentBytes = limits?.contentBytes ?? MAC_SYNC_LIMITS.contentBytes
  return { ...MAC_SYNC_LIMITS, fileBytes: envelopeMax(contentBytes), ...limits }
}
const limitsOf = macSyncLimits

/** The passphrase is a text of at least `MAC_SYNC_PASSPHRASE_MIN` characters (blank ones count: it is the user's secret, not ours to trim). */
export function checkMacSyncPassphrase(passphrase: unknown): string {
  if (typeof passphrase !== 'string' || [...passphrase.normalize('NFKC')].length < MAC_SYNC_PASSPHRASE_MIN) throw new MacSyncError('weak-passphrase', 'passphrase too short')
  if (passphrase.length > PASSPHRASE_MAX) throw new MacSyncError('weak-passphrase', 'passphrase too long')
  return passphrase
}

// ---------- the content ----------

/** The number of values and the depth of a parsed JSON, without recursion; stops as soon as a bound is crossed. */
function bounded(root: unknown, limits: MacSyncLimits): void {
  const stack: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 1 }]
  let values = 0
  while (stack.length > 0) {
    const { value, depth } = stack.pop() as { value: unknown; depth: number }
    if (++values > limits.values) throw new MacSyncError('too-large', 'too many values')
    if (typeof value !== 'object' || value === null) continue
    if (depth > MAX_PAYLOAD_DEPTH) throw new MacSyncError('too-deep', 'content nested too deep')
    for (const member of Array.isArray(value) ? value : Object.values(value)) stack.push({ value: member, depth: depth + 1 })
  }
}

const hasControl = (text: string): boolean => /[\u0000-\u001f\u007f]/.test(text)

/** The sealed JSON, read: its shape, its bounds, the snapshot through `parseSnapshot`. Throws `MacSyncError`. */
function readContent(value: unknown, limits: MacSyncLimits): Omit<MacSyncRead, 'refused'> {
  bounded(value, limits)
  if (!isRecord(value) || value['kind'] !== MAC_SYNC_FORMAT) throw new MacSyncError('invalid-content', 'not the content of a file of this kind')
  const { mac, sequence, writtenAt, categories, withheld } = value
  if (!isRecord(mac) || typeof mac['id'] !== 'string' || !DEVICE_ID.test(mac['id'])) throw new MacSyncError('invalid-content', 'the identifier of the Mac is not valid')
  const name = mac['name']
  if (typeof name !== 'string' || name.length < 1 || name.length > MAX_DEVICE_NAME_CHARS || hasControl(name)) throw new MacSyncError('invalid-content', 'the name of the Mac is not valid')
  if (typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1) throw new MacSyncError('invalid-content', 'the sequence is not a whole number from 1')
  if (typeof writtenAt !== 'number' || !Number.isSafeInteger(writtenAt) || writtenAt < 0) throw new MacSyncError('invalid-content', 'the time is not valid')
  if (!Array.isArray(categories) || categories.length > MAX_CATEGORIES || !categories.every((one) => (SYNC_CATEGORIES as readonly unknown[]).includes(one)) || new Set(categories).size !== categories.length) {
    throw new MacSyncError('invalid-content', 'the categories are not valid')
  }
  if (!Array.isArray(withheld) || withheld.length > MAX_WITHHELD || !withheld.every((id) => typeof id === 'string' && id.length >= 1 && id.length <= SNAPSHOT_LIMITS.maxIdChars && !hasControl(id))) {
    throw new MacSyncError('invalid-content', 'the spaces set aside are not valid')
  }
  const parsed = parseSnapshot(value['snapshot'])
  if ('problem' in parsed) throw new MacSyncError('invalid-content', `the snapshot is not valid: ${parsed.problem}`)
  return { mac: { id: mac['id'], name }, sequence, writtenAt, categories: categories as SyncCategory[], withheld: withheld as string[], snapshot: parsed.snapshot }
}

// ---------- the envelope ----------

/** The header the MAC and the cipher authenticate: everything of the envelope except `check` and `data`, in a fixed order. */
function headerBytes(params: ScryptParams, salt: Buffer, nonce: Buffer): Buffer {
  return Buffer.from(JSON.stringify([MAC_SYNC_FORMAT, MAC_SYNC_VERSION, 'scrypt', params.N, params.r, params.p, salt.toString('base64'), 'aes-256-gcm', nonce.toString('base64')]), 'utf8')
}

/**
 * The text of the file for `content`, sealed with `passphrase`. Refuses what a reader would refuse (the same checks run on what is about to be written), so that no
 * file is written that the other Mac cannot open. Throws `MacSyncError`.
 */
export async function sealMacSyncFile(content: MacSyncContent, passphrase: string, options: SealOptions = {}): Promise<string> {
  checkMacSyncPassphrase(passphrase)
  const limits = limitsOf(options.limits)
  const params = options.params ?? SCRYPT_DEFAULT
  if (!paramsAllowed(params)) throw new MacSyncError('too-costly', 'key derivation parameters out of bounds')
  const json = JSON.stringify({ kind: MAC_SYNC_FORMAT, mac: content.mac, sequence: content.sequence, writtenAt: content.writtenAt, categories: content.categories, withheld: content.withheld, snapshot: content.snapshot })
  if (Buffer.byteLength(json, 'utf8') > limits.contentBytes) throw new MacSyncError('too-large', 'content too large')
  readContent(JSON.parse(json), limits)
  const random = options.random ?? randomBytes
  // A new salt and a new nonce for every file: a key is never used for two files, and a nonce is never used twice under a key.
  const salt = random(SALT_BYTES)
  const nonce = random(NONCE_BYTES)
  const header = headerBytes(params, salt, nonce)
  const { key, macKey } = await deriveKeys(passphrase, salt, params)
  const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG_BYTES })
  cipher.setAAD(header)
  const body = Buffer.concat([cipher.update(frame(Buffer.from(json, 'utf8'))), cipher.final()])
  const text = `${JSON.stringify({
    format: MAC_SYNC_FORMAT,
    version: MAC_SYNC_VERSION,
    kdf: { name: 'scrypt', ...params, salt: salt.toString('base64') },
    cipher: { name: 'aes-256-gcm', nonce: nonce.toString('base64') },
    check: macOf(macKey, header).toString('base64'),
    data: Buffer.concat([body, cipher.getAuthTag()]).toString('base64')
  })}\n`
  // A reader refuses a larger file: rather than write one nobody could open, say so.
  if (Buffer.byteLength(text, 'utf8') > limits.fileBytes) throw new MacSyncError('too-large', 'file too large')
  return text
}

/** Seals `content` and puts the file in place of the one at `path` (written whole beside it, then moved over it). */
export async function writeMacSyncFile(path: string, content: MacSyncContent, passphrase: string, options: SealOptions = {}): Promise<void> {
  replaceFileDurably(path, await sealMacSyncFile(content, passphrase, options))
}

interface Parsed {
  params: ScryptParams
  salt: Buffer
  nonce: Buffer
  check: Buffer
  sealed: Buffer
}

/** Reads and bounds the envelope; no key is derived here. */
function parseEnvelope(value: unknown, limits: MacSyncLimits): Parsed {
  if (isEncryptedExport(value)) throw new MacSyncError('is-an-export', 'this is an export of the data, not the file of a Mac')
  if (!isRecord(value) || value['format'] !== MAC_SYNC_FORMAT) throw new MacSyncError('not-a-mac-file', 'not the file of a Mac')
  if (value['version'] !== MAC_SYNC_VERSION) throw new MacSyncError('unsupported', 'unsupported version', typeof value['version'] === 'number' && value['version'] > MAC_SYNC_VERSION)
  const kdf = value['kdf']
  const cipher = value['cipher']
  if (!isRecord(kdf) || !isRecord(cipher) || kdf['name'] !== 'scrypt' || cipher['name'] !== 'aes-256-gcm') throw new MacSyncError('unsupported', 'unsupported algorithms')
  const params: ScryptParams = { N: kdf['N'] as number, r: kdf['r'] as number, p: kdf['p'] as number }
  if (!paramsAllowed(params)) throw new MacSyncError('too-costly', 'key derivation parameters out of bounds')
  const salt = fromBase64(kdf['salt'], { exactly: SALT_BYTES })
  const nonce = fromBase64(cipher['nonce'], { exactly: NONCE_BYTES })
  const check = fromBase64(value['check'], { exactly: KEY_BYTES })
  const data = value['data']
  // The size of the sealed bytes is checked from the text, before they are decoded: base64 is four characters for three bytes.
  if (typeof data === 'string' && data.length > Math.ceil(sealedMax(limits.contentBytes) / 3) * 4) throw new MacSyncError('too-large', 'content too large')
  const sealed = fromBase64(data, { atMost: sealedMax(limits.contentBytes) })
  if (!salt || !nonce || !check || !sealed || sealed.length < TAG_BYTES + LENGTH_BYTES) throw new MacSyncError('not-a-mac-file', 'malformed envelope')
  return { params, salt, nonce, check, sealed }
}

/** The JSON text sealed in an envelope (already parsed). Throws `MacSyncError`. */
async function openEnvelope(value: unknown, passphrase: string, limits: MacSyncLimits): Promise<string> {
  const { params, salt, nonce, check, sealed } = parseEnvelope(value, limits)
  const header = headerBytes(params, salt, nonce)
  const { key, macKey } = await deriveKeys(typeof passphrase === 'string' ? passphrase : '', salt, params)
  const expected = macOf(macKey, header)
  if (expected.length !== check.length || !timingSafeEqual(expected, check)) throw new MacSyncError('wrong-passphrase', 'check mismatch')
  const decipher = createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG_BYTES })
  decipher.setAAD(header)
  decipher.setAuthTag(sealed.subarray(sealed.length - TAG_BYTES))
  let framed: Buffer
  try {
    framed = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - TAG_BYTES)), decipher.final()])
  } catch {
    throw new MacSyncError('tampered', 'authentication failed')
  }
  let plain: Buffer
  try {
    plain = unframe(framed)
  } catch {
    throw new MacSyncError('tampered', 'bad frame')
  }
  if (plain.length > limits.contentBytes) throw new MacSyncError('too-large', 'content too large')
  return plain.toString('utf8')
}

/** An envelope has at most this many members and elements in all (about ten are written): a file with more is not one, and is not parsed. */
const ENVELOPE_MEMBERS_MAX = 32
/** `{ format, …, kdf: { … }, cipher: { … } }`: two levels of objects, no array. */
const ENVELOPE_DEPTH_MAX = 2

/**
 * Whether the text has the SHAPE of an envelope, looked at without building anything: no array, objects nested at most twice, a handful of members. `JSON.parse` of a
 * file the folder holds is the first thing done with it, before any key and before any check of its form, and its memory is not bounded by the size of the file but by what
 * the file says: 64 MiB of `[` or of `[],` or of `"1":1,` are hundreds of times as many bytes of objects. What the envelope has in large is ONE string, and a string is
 * skipped by looking for its closing quote. Throws `MacSyncError('not-a-mac-file')`.
 */
export function assertEnvelopeShape(text: string): void {
  const refuse = (): never => {
    throw new MacSyncError('not-a-mac-file', 'not the shape of a file of a Mac')
  }
  let depth = 0
  let members = 0
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at)
    if (code === 0x22) {
      // A string: its end is the next quote that no backslash escapes (an odd run of backslashes before it escapes it).
      let end = at
      for (;;) {
        end = text.indexOf('"', end + 1)
        if (end === -1) return refuse()
        let slashes = 0
        while (text.charCodeAt(end - 1 - slashes) === 0x5c) slashes++
        if (slashes % 2 === 0) break
      }
      at = end
    } else if (code === 0x7b) {
      if (++depth > ENVELOPE_DEPTH_MAX) return refuse()
    } else if (code === 0x7d) {
      if (--depth < 0) return refuse()
    } else if (code === 0x5b) return refuse()
    else if (code === 0x2c && ++members > ENVELOPE_MEMBERS_MAX) return refuse()
  }
}

/**
 * What the text of a file holds (the file as it was read): opened with the passphrase, bounded, read through `parseSnapshot`, cleaned for this Mac, and refused when
 * its sequence is not above the last one seen for that Mac. Throws `MacSyncError`; nothing is recorded: the caller records `sequence` once it has applied the file.
 */
export async function openMacSyncText(text: string, passphrase: string, options: OpenOptions): Promise<MacSyncRead> {
  const limits = limitsOf(options.limits)
  // Before anything is built from the text: a file of the folder is hostile and nobody has proven yet that it was sealed with the phrase.
  assertEnvelopeShape(text)
  let parsed: unknown
  try {
    parsed = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    throw new MacSyncError('not-a-mac-file', 'not JSON')
  }
  const json = await openEnvelope(parsed, passphrase, limits)
  let inner: unknown
  try {
    inner = JSON.parse(json)
  } catch {
    // The text passed the authentication, so this application wrote it: a content that is not JSON is a file made by hand.
    throw new MacSyncError('invalid-content', 'the content is not JSON')
  }
  const content = readContent(inner, limits)
  const seen = options.lastSeen?.(content.mac.id)
  if (typeof seen === 'number' && content.sequence <= seen) throw new MacSyncError('stale-sequence', 'the file is not newer than the last one seen for that Mac')
  const cleaned = cleanSnapshot(content.snapshot, options.now, options.base ?? null)
  return { mac: content.mac, sequence: content.sequence, writtenAt: content.writtenAt, categories: content.categories, withheld: content.withheld, snapshot: cleaned.snapshot, refused: cleaned.refused }
}

/** `openMacSyncText` for a file chosen by the person: its size is checked before it is read. */
export async function readMacSyncFile(path: string, passphrase: string, options: OpenOptions): Promise<MacSyncRead> {
  const limits = limitsOf(options.limits)
  let text: string
  try {
    const info = statSync(path)
    if (!info.isFile()) throw new MacSyncError('not-a-mac-file', 'not a regular file')
    if (info.size > limits.fileBytes) throw new MacSyncError('too-large', 'file too large')
    text = readFileSync(path, 'utf8')
  } catch (error) {
    if (error instanceof MacSyncError) throw error
    // The system's reason (no such file, no right to read) is the one the person needs; it holds the path, never the passphrase.
    throw new Error(`cannot read ${path}: ${String((error as Error).message ?? error)}`, { cause: error })
  }
  return openMacSyncText(text, passphrase, options)
}
