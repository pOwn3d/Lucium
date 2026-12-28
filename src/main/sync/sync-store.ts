// `sync.json` of the data folder (docs/synchronisation.md §3.3): the switch of the synchronisation (OFF by default, on every device), what is synchronised, the
// port the Mac listens on, and the devices it is paired with. It is next to state.json and never part of it: no export, no backup and no copy of the session carries
// it, and the list of the devices and the settings of the synchronisation are never themselves synchronised (§10.5).
//
// The file is hostile input like any other (bounded, strictly read). A file that cannot be read is moved aside and the synchronisation starts again from its
// defaults: OFF, nothing paired. A device is known by its fingerprint: the name it gave is only what the person reads, and never what recognises it.

import { existsSync } from 'node:fs'
import { posix, win32 } from 'node:path'
import { replaceFileDurably } from '../durable-write'
import { readTextBounded, setAsideOrHold, SMALL_FILE_MAX_BYTES } from '../persist'
import { DEFAULT_SYNC_CATEGORIES, SYNC_CATEGORIES, type SyncCategory } from '@shared/sync-ipc'
import { platformOf, type PlatformId } from '@shared/platform'
import { MAX_DEVICE_ID_CHARS, MAX_DEVICE_NAME_CHARS } from './limits'

const VERSION = 1

export { SYNC_CATEGORIES, type SyncCategory } from '@shared/sync-ipc'
/** [Q2]: only the structure is ticked by default (shared/sync-ipc.ts: the page shows the same figures). */
export const DEFAULT_CATEGORIES: Readonly<Record<SyncCategory, boolean>> = DEFAULT_SYNC_CATEGORIES

/** The ports the Mac may listen on: chosen once at random in the range of the dynamic ports, kept, and drawn again only when it is taken. */
export const PORT_MIN = 49_152
export const PORT_MAX = 65_535

const isPort = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= PORT_MIN && value <= PORT_MAX

/** A person has a Mac and a few iPhones: a list longer than this is a file that is not one of ours. */
export const MAX_PEERS = 16

export interface PeerRecord {
  id: string
  name: string
  platform: 'mac' | 'ios'
  /** The SHA-256 of the certificate of the device, in lower-case hexadecimal (64 characters). */
  fingerprint: string
  pairedAt: number
  lastSessionAt: number | null
}

/**
 * The folder shared by the Macs of one person (docs/etude-synchro-mac.md §5, sync/mac-folder.ts): its own switch, OFF by default; the folder the person chose (never typed:
 * the system's dialog gives it); the identifier of this Mac for the folder, sealed by the keychain (a copied profile does not bring it); the sequence of the last file this
 * Mac wrote and of the last file it took from each other Mac. The passphrase is here only sealed by the keychain,
 * and only while the person asked to keep it (§5.6; off by default, decision of 28 December 2026).
 */
export interface MacFolderConfig {
  enabled: boolean
  path: string | null
  /** The identifier of this Mac for the folder, sealed (base64 of `SecretBox.seal`), or null before the first use. */
  sealedId: string | null
  /** The sequence of the last file this Mac wrote in the folder (0: none yet). */
  sequence: number
  /** The sequence of the last file taken from each other Mac. */
  seen: Record<string, number>
  /** « Keep the phrase » (OFF by default). */
  keepPhrase: boolean
  /** The secret of the group, sealed (base64 of `SecretBox.seal`), or null; never set while `keepPhrase` is off. */
  sealedSecret: string | null
}

/** Four Macs at most in a folder (decision Q3 of the study): this one and three others; more ids remembered than that is a file that is not one of ours. */
export const MAX_FOLDER_SEEN = 16
/** The longest folder path kept (macOS paths stop at 1024 bytes). */
const MAX_FOLDER_PATH_CHARS = 1024
const SEALED_ID_MAX_CHARS = 1024
/** A sealed code and phrase: the longest phrase, escaped and in base64 twice, stays far under it. */
const SEALED_SECRET_MAX_CHARS = 32_768

export interface SyncConfig {
  version: typeof VERSION
  enabled: boolean
  categories: Record<SyncCategory, boolean>
  port: number | null
  peers: PeerRecord[]
  macFolder: MacFolderConfig
}

const DEVICE_ID = /^[A-Za-z0-9_-]{1,64}$/
const FINGERPRINT = /^[0-9a-f]{64}$/

const folderDefaults = (): MacFolderConfig => ({ enabled: false, path: null, sealedId: null, sequence: 0, seen: {}, keepPhrase: false, sealedSecret: null })
const defaults = (): SyncConfig => ({ version: VERSION, enabled: false, categories: { ...DEFAULT_CATEGORIES }, port: null, peers: [], macFolder: folderDefaults() })

/**
 * A drive path (`C:\…`, `C:/…`) or a network path (`\\server\share\…`): the two shapes the dialog of Windows gives. `win32.isAbsolute` alone also takes `\dir` and `/dir`,
 * which name a folder of whatever drive happens to be current: the folder of a synchronisation must not move with it.
 */
const WINDOWS_FOLDER = /^(?:[A-Za-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/

/**
 * An absolute path the dialog of the system gave: no control character, no `..` part, bounded. `platform` says which system's rules read it (the one this process runs on
 * unless a test plays another): a path is absolute for Windows or for the others, whatever machine the test runs on.
 */
export function isFolderPath(value: unknown, platform: PlatformId = platformOf(process.platform)): value is string {
  return (
    typeof value === 'string' &&
    (platform === 'win32' ? WINDOWS_FOLDER.test(value) && win32.isAbsolute(value) : posix.isAbsolute(value)) &&
    value.length <= MAX_FOLDER_PATH_CHARS &&
    !/[\u0000-\u001f\u007f]/.test(value) &&
    !value.split(/[\\/]/).some((part) => part === '..' || part === '.')
  )
}

const isSequence = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

/**
 * The settings of the folder, or the defaults (OFF) when there are none. Settings that are not right THROW, like any other part of the file: the file is then set aside and the
 * person told (`SyncStore.read`). Starting the folder again from its defaults on its own would forget the identifier (the next one is another file in the folder, one of the
 * four), the sequences (a file of the past is taken again) and the Macs seen, without a word.
 */
function readMacFolder(value: unknown, platform: PlatformId): MacFolderConfig {
  if (value === undefined) return folderDefaults()
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('the settings of the folder are not an object')
  // A file written before « keep the phrase » has neither field.
  const { enabled, path, sealedId, sequence, seen, keepPhrase = false, sealedSecret = null } = value as Record<string, unknown>
  if (typeof keepPhrase !== 'boolean') throw new Error('the switch of the phrase is not a boolean')
  if (sealedSecret !== null && (typeof sealedSecret !== 'string' || sealedSecret.length > SEALED_SECRET_MAX_CHARS || !/^[A-Za-z0-9+/]+={0,2}$/.test(sealedSecret))) throw new Error('the sealed phrase is not base64')
  if (typeof enabled !== 'boolean') throw new Error('the switch of the folder is not a boolean')
  if (path !== null && !isFolderPath(path, platform)) throw new Error('the folder is not an absolute path')
  if (sealedId !== null && (typeof sealedId !== 'string' || sealedId.length > SEALED_ID_MAX_CHARS || !/^[A-Za-z0-9+/]+={0,2}$/.test(sealedId))) throw new Error('the sealed identifier is not base64')
  if (!isSequence(sequence)) throw new Error('the sequence of the folder is not a whole number')
  if (typeof seen !== 'object' || seen === null || Array.isArray(seen) || Object.keys(seen).length > MAX_FOLDER_SEEN) throw new Error('seen is not a short record')
  const kept: Record<string, number> = {}
  for (const [id, one] of Object.entries(seen)) {
    if (!DEVICE_ID.test(id) || !isSequence(one)) throw new Error('a sequence seen is not valid')
    kept[id] = one
  }
  return { enabled, path, sealedId, sequence, seen: kept, keepPhrase, sealedSecret: keepPhrase ? sealedSecret : null }
}

function readPeer(value: unknown): PeerRecord | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { id, name, platform, fingerprint, pairedAt, lastSessionAt } = value as Record<string, unknown>
  if (typeof id !== 'string' || !DEVICE_ID.test(id) || id.length > MAX_DEVICE_ID_CHARS) return null
  if (typeof name !== 'string' || name.length === 0 || [...name].length > MAX_DEVICE_NAME_CHARS) return null
  if (platform !== 'mac' && platform !== 'ios') return null
  if (typeof fingerprint !== 'string' || !FINGERPRINT.test(fingerprint)) return null
  if (typeof pairedAt !== 'number' || !Number.isFinite(pairedAt)) return null
  if (lastSessionAt !== null && (typeof lastSessionAt !== 'number' || !Number.isFinite(lastSessionAt))) return null
  return { id, name, platform, fingerprint, pairedAt, lastSessionAt }
}

/** The configuration a text holds. Throws on anything that is not a file of this version: the caller sets the file aside. */
function parseConfig(text: string, platform: PlatformId): SyncConfig {
  const raw: unknown = JSON.parse(text)
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new Error('not an object')
  const r = raw as Record<string, unknown>
  if (r['version'] !== VERSION) throw new Error(`version ${String(r['version'])} is not ${VERSION}`)
  const categories = { ...DEFAULT_CATEGORIES }
  const given = r['categories']
  if (typeof given === 'object' && given !== null && !Array.isArray(given)) {
    for (const category of SYNC_CATEGORIES) if (typeof (given as Record<string, unknown>)[category] === 'boolean') categories[category] = (given as Record<string, boolean>)[category] as boolean
  }
  const port = r['port']
  if (port !== null && !isPort(port)) throw new Error('port out of range')
  if (!Array.isArray(r['peers']) || r['peers'].length > MAX_PEERS) throw new Error('peers is not a short list')
  const peers = r['peers'].map(readPeer)
  if (peers.some((peer) => peer === null)) throw new Error('a device of the list is not valid')
  const list = peers as PeerRecord[]
  if (new Set(list.map((peer) => peer.fingerprint)).size !== list.length || new Set(list.map((peer) => peer.id)).size !== list.length) throw new Error('a device is listed twice')
  return { version: VERSION, enabled: r['enabled'] === true, categories, port, peers: list, macFolder: readMacFolder(r['macFolder'], platform) }
}

export class SyncStore {
  private current: SyncConfig

  /** `platform`: the system whose paths the folder follows; a test plays another (the real one by default). */
  constructor(
    private readonly path: string,
    private readonly platform: PlatformId = platformOf(process.platform)
  ) {
    this.current = this.read()
  }

  private read(): SyncConfig {
    if (!existsSync(this.path)) return defaults()
    try {
      return parseConfig(readTextBounded(this.path, SMALL_FILE_MAX_BYTES), this.platform)
    } catch (error) {
      // Never silently discarded: the file is moved aside (and the person told, persistence-notices.ts), and the synchronisation starts again OFF with nothing paired.
      setAsideOrHold(this.path, error, 'sync')
      return defaults()
    }
  }

  /** A copy: what the caller changes is not the store's. */
  config(): SyncConfig {
    return {
      ...this.current,
      categories: { ...this.current.categories },
      peers: this.current.peers.map((peer) => ({ ...peer })),
      macFolder: { ...this.current.macFolder, seen: { ...this.current.macFolder.seen } }
    }
  }

  /** The new configuration is written first and only then becomes the current one: a write that fails leaves the store as it was, and throws. */
  private commit(next: SyncConfig): void {
    replaceFileDurably(this.path, `${JSON.stringify(next, null, 2)}\n`)
    this.current = next
  }

  private change(edit: (draft: SyncConfig) => void): void {
    const draft = this.config()
    edit(draft)
    this.commit(draft)
  }

  setEnabled(enabled: boolean): void {
    this.change((draft) => void (draft.enabled = enabled))
  }

  setCategory(category: SyncCategory, on: boolean): void {
    this.change((draft) => void (draft.categories[category] = on))
  }

  /** The port: drawn once with `pick` and kept. `replacePort` draws another one, when the first is taken at the launch. */
  port(pick: () => number): number {
    if (this.current.port !== null) return this.current.port
    const port = pick()
    this.replacePort(port)
    return port
  }

  replacePort(port: number): void {
    if (!isPort(port)) throw new Error(`${String(port)} is not a port of the dynamic range`)
    this.change((draft) => void (draft.port = port))
  }

  peers(): PeerRecord[] {
    return this.config().peers
  }

  findByFingerprint(fingerprint: string): PeerRecord | undefined {
    return this.current.peers.find((peer) => peer.fingerprint === fingerprint)
  }

  /**
   * Keeps a device paired. The same device paired again (same identifier, or same fingerprint) takes the place of its old entry, which is how a person pairs again
   * after a reinstallation; another device is added. Throws when the list is full: the person forgets one first.
   */
  addPeer(peer: PeerRecord): void {
    this.change((draft) => {
      draft.peers = draft.peers.filter((one) => one.id !== peer.id && one.fingerprint !== peer.fingerprint)
      if (draft.peers.length >= MAX_PEERS) throw new Error(`more than ${MAX_PEERS} devices are paired`)
      draft.peers.push({ ...peer })
    })
  }

  /** Whether the device was in the list. A device forgotten here is refused at the next connection, whatever the other side still believes (§12). */
  forgetPeer(id: string): boolean {
    if (!this.current.peers.some((peer) => peer.id === id)) return false
    this.change((draft) => void (draft.peers = draft.peers.filter((peer) => peer.id !== id)))
    return true
  }

  /** The list is forgotten whole (an identity that was replaced: the fingerprints it listed were of the old one). */
  clearPeers(): void {
    if (this.current.peers.length > 0) this.change((draft) => void (draft.peers = []))
  }

  macFolder(): MacFolderConfig {
    return this.config().macFolder
  }

  setMacFolderEnabled(enabled: boolean): void {
    this.change((draft) => void (draft.macFolder.enabled = enabled))
  }

  /** Off drops the sealed secret with it. */
  setMacFolderKeepPhrase(keep: boolean): void {
    this.change((draft) => {
      draft.macFolder.keepPhrase = keep
      if (!keep) draft.macFolder.sealedSecret = null
    })
  }

  /** The sealed secret, or null. Kept only while the switch is on; throws on a text the next launch would refuse (the whole file would be set aside). */
  setMacFolderSecret(sealed: string | null): void {
    if (sealed !== null && (sealed.length > SEALED_SECRET_MAX_CHARS || !/^[A-Za-z0-9+/]+={0,2}$/.test(sealed))) throw new Error('not a sealed phrase')
    this.change((draft) => void (draft.macFolder.sealedSecret = draft.macFolder.keepPhrase ? sealed : null))
  }

  /** The folder the dialog of the system gave. Throws on a path that is not absolute and plain. */
  setMacFolderPath(path: string | null): void {
    if (path !== null && !isFolderPath(path, this.platform)) throw new Error('the folder is not an absolute path')
    this.change((draft) => void (draft.macFolder.path = path))
  }

  /** A new identifier for the folder: the sequence starts again (it is the one of that identifier). */
  /** What this Mac exchanged through the folder is forgotten: the next reading takes every file again, and this Mac writes a new file under a new identifier. */
  forgetMacFolderExchanges(): void {
    this.change((draft) => {
      draft.macFolder.sealedId = null
      draft.macFolder.sequence = 0
      draft.macFolder.seen = {}
    })
  }

  setMacFolderIdentity(sealedId: string): void {
    this.change((draft) => {
      draft.macFolder.sealedId = sealedId
      draft.macFolder.sequence = 0
    })
  }

  recordMacFolderWritten(sequence: number): void {
    if (!isSequence(sequence)) throw new Error('not a sequence')
    this.change((draft) => void (draft.macFolder.sequence = Math.max(draft.macFolder.sequence, sequence)))
  }

  recordMacFolderSeen(id: string, sequence: number): void {
    if (!DEVICE_ID.test(id) || !isSequence(sequence)) throw new Error('not a Mac and a sequence')
    this.change((draft) => {
      const seen = draft.macFolder.seen
      seen[id] = Math.max(seen[id] ?? 0, sequence)
      // Bounded: the Macs seen first are forgotten first (an object keeps its keys in the order they were added).
      for (const old of Object.keys(seen).slice(0, Math.max(0, Object.keys(seen).length - MAX_FOLDER_SEEN))) delete seen[old]
    })
  }

  /** The end of a session that went through: when the list shows « il y a 2 min ». */
  touchSession(id: string, at: number): void {
    if (!this.current.peers.some((peer) => peer.id === id)) return
    this.change((draft) => {
      const peer = draft.peers.find((one) => one.id === id)
      if (peer !== undefined) peer.lastSessionAt = at
    })
  }
}
