// What the Settings page « Synchronisation » (src/renderer/SyncSettings.tsx) and the main process say to each other (docs/synchronisation.md §13.1): the requests the
// page may make, the state the main process gives back, and the check of a request. The synchronisation itself lives in the main process (src/main/sync/); the page
// holds no secret and no key, it asks and it draws. The main process checks every request again (parseSyncRequest) and refuses anything that is not exactly one of these.
//
// Pure: no Electron, no Node.

import { PASSPHRASE_MAX_LENGTH } from './ipc'
import type { FirewallAdvice } from './sync-platform'
import type { SettledConflict } from './sync-conflicts'

/**
 * The categories the person ticks (§10.1). A category passes only when both devices ticked it. `todayTabs` (§27, card 508) is the data side of the shared Today tabs: its
 * row on the page, its sentence and its box at the pairing are the interface cards'. The category `openTabs` of the first design (« Reprendre un onglet du Mac ») is retired [Q8, §27.11]: a stored value is ignored.
 */
export const SYNC_CATEGORIES = ['structure', 'settings', 'archive', 'todayTabs'] as const
export type SyncCategory = (typeof SYNC_CATEGORIES)[number]

/**
/**
 * The categories that cannot be ticked without « Espaces et dossiers » (`structure`): what they carry hangs on a space (`spaceId`: the archive, the Today tabs), and the spaces
 * travel with the structure (§10.1, §27.2). Without it the merge finds no space for them, takes each for dangling (§11.7.1) and removes it. The page greys the row while the
 * structure is unticked and the service refuses it and unticks it with the structure (card 510); a session announces and takes them as common only with the structure,
 * whatever is ticked (`announcedCategories`, `commonCategories`: card 516).
 */
export const NEEDS_STRUCTURE: readonly SyncCategory[] = ['archive', 'todayTabs']

/** [Q2]: only the structure is ticked by default; the settings, the archive and the Today tabs [Q9] are the person's choice, each with its own sentence. */
export const DEFAULT_SYNC_CATEGORIES: Readonly<Record<SyncCategory, boolean>> = { structure: true, settings: false, archive: false, todayTabs: false }

/** What the page asks. `status` is asked about once a second while the page is open (it carries the countdowns); `leave` is sent when the page is left (the sheet of a pairing goes with it). */
export type SyncRequest =
  | { kind: 'status' }
  | { kind: 'enable'; on: boolean }
  | { kind: 'category'; category: SyncCategory; on: boolean }
  | { kind: 'pair-start' }
  | { kind: 'pair-close' }
  /** Copies what the sheet shows. The page sends no text: the main process takes the value from its own state. */
  | { kind: 'copy-address' }
  | { kind: 'copy-code' }
  /** `shareToday`: the box « Partager aussi les onglets d'Aujourd'hui » of the question (§27.8 [Q9]), unticked unless the person ticked it. Only meaningful with `allow`. */
  | { kind: 'answer'; allow: boolean; shareToday?: boolean }
  | { kind: 'forget'; id: string }
  | { kind: 'leave' }
  // ---- the folder shared by the Macs of one person (docs/synchronisation.md §19) ----
  | { kind: 'folder-enable'; on: boolean }
  /** Opens the dialog of the system: the page names no path. */
  | { kind: 'folder-choose' }
  /** `confirmation` null: this Mac joins a group. A string (the phrase typed again, equal to it): a new group starts in the folder. */
  | { kind: 'folder-passphrase'; passphrase: string; confirmation: string | null }
  | { kind: 'folder-forget' }
  /** « Keep the phrase » in the keychain of this machine (off by default). */
  | { kind: 'folder-keep-phrase'; on: boolean }
  | { kind: 'folder-new-identity' }
  /** Reads the folder now: « Réessayer maintenant » after a failed reading. */
  | { kind: 'folder-read' }
  /** The changes that crossed and were settled, with the value set aside: the reply carries them (`conflicts`). */
  | { kind: 'folder-conflicts' }
  /** Puts back the version that lost. The page names the line and nothing else: the main process takes the value from its own list. The reply carries the lines left. */
  | { kind: 'folder-conflict-restore'; id: string }
  // ---- the pairing code of the folder (docs/synchronisation.md §33.5): 128 bits made by the main process, never chosen by the person ----
  /** Starts a group in the empty folder with a code Lucium draws and the phrase typed once (the files are sealed with both); the reply carries the code. */
  | { kind: 'folder-code-new'; passphrase: string }
  /** The code again, while this Mac still holds it in memory (the reply carries it). */
  | { kind: 'folder-code-show' }
  /** A new code for the group: this Mac seals with it from now on; the other Macs enter it to read this one again. The reply carries it. */
  | { kind: 'folder-code-rotate' }
  /** The code typed or pasted on the second device, with the phrase of the group (null: a group begun by 1.1.25 with the code alone). Read again by the main process. */
  | { kind: 'folder-code-join'; code: string; passphrase: string | null }

/** What became of one file of the folder at the last reading. */
export type FolderFileState =
  /** Opened and taken (or already taken: its sequence is the last one seen). */
  | 'read'
  /** The disk does not hold its content yet (a folder copied by a tool that fetches files on demand): nothing of it is read. */
  | 'not-downloaded'
  /** §7 abuse 3: its sequence is below the last one taken from that Mac. */
  | 'old-version'
  /** Sealed with another passphrase. */
  | 'wrong-passphrase'
  /** Written by a later version of Lucium than this one. */
  | 'newer'
  /** Not a file of this kind, damaged, too large, a link, of a version this one does not read, or written under another Mac's name. */
  | 'unreadable'
  /** Opened only to say who wrote it, because the folder is refused as it is (too many files, identity this Mac cannot open): nothing of it is taken. */
  | 'listed'

export interface FolderFileReport {
  id: string
  state: FolderFileState
  /** What the file said of itself, once opened. */
  name?: string
  sequence?: number
  writtenAt?: number
}

export type FolderState =
  | 'off'
  | 'no-folder'
  | 'no-passphrase'
  | 'app-locked'
  | 'folder-missing'
  | 'no-keychain'
  /** The keychain of this Mac cannot open the identifier it sealed (a copied profile, a keychain made again): nothing is read or written until the person asks for a new identity. */
  | 'identity-unreadable'
  | 'too-many-files'
  /** The phrase opened no file of the folder and the person did not say a new group starts here: nothing is written. */
  | 'not-joined'
  /** A file under this Mac's identifier is newer than the last one it wrote: another Mac uses the same identity. Nothing is written or taken. */
  | 'clone'
  /** The reading stopped on an error (the disk refused to list or to write): `code` says which. Tried again at the next reading. */
  | 'failed'
  | 'ok'

/** Where the folder stands. Holds no secret: identifiers, numbers and kinds, never the passphrase nor the content of a file. */
export interface FolderStatus {
  state: FolderState
  /** With `failed`: the code of the error (`EPERM`, `EBUSY`), never its message, which holds a path. */
  code?: string
  /** With `failed`: too many readings failed in a row, Lucium reads again only when asked. */
  stopped?: boolean
  /** Files of other Macs read (« n fichiers lus »), not readable (« m illisibles »), not downloaded, old versions. */
  read: number
  unreadable: number
  notDownloaded: number
  oldVersions: number
  /** Entities not taken because the clock of the device that wrote them is more than a week ahead. */
  clockAhead?: number
  files: FolderFileReport[]
  /** This Mac wrote its file at this reading. */
  wrote: boolean
  at: number | null
}

/** What the page draws of the folder: the switch, the folder the person chose, whether the phrase is held, the name of this Mac's file, the state and the last conflicts. */
export interface FolderView {
  enabled: boolean
  path: string | null
  hasPassphrase: boolean
  /** The group of this Mac is sealed with a code Lucium drew (never the code itself: a yes or no). */
  hasCode: boolean
  /** The person asked to keep the phrase in the keychain; `phraseKept`: it is sealed there now. */
  keepPhrase: boolean
  phraseKept: boolean
  /** The milliseconds before a code may be tried again after too many wrong ones, or null. */
  codeLockedMs: number | null
  ownFile: string | null
  status: FolderStatus
  /** The elements changed on two Macs since Lucium started: how many can still be compared, and when the last ones were settled. The values are asked for (`folder-conflicts`). */
  lastConflicts: { count: number; at: number } | null
}

/** A settled conflict of the folder, with the name the other Mac gave itself. */
export type FolderConflict = SettledConflict & { from: string }

export interface SyncDeviceView {
  id: string
  name: string
  platform: 'mac' | 'ios'
  pairedAt: number
  lastSessionAt: number | null
}

/** The sheet of « Ajouter un iPhone »: what is drawn, and what is typed when the iPhone has no camera. The secret is in it, and only the page that asked is given it. */
export interface SyncPairingView {
  /** The text the QR carries (`lucium-sync:1/…`): the page draws it, it does not read it. */
  qr: string
  /** The secret as a person types it (`ABCDE-FGHIJ-…`) and the address to go with it (`mac-de-….local:49213`). */
  code: string
  address: string
  /** The milliseconds before the secret expires. */
  remainingMs: number
  /** The secret ran out: the three texts above are empty and the sheet offers a new code. */
  expired: boolean
}

/**
 * The question the Mac asks the person once the iPhone has proved it holds the secret: « Un iPhone nommé « … » demande à s'appairer ». It carries what lets the person
 * tell the iPhone they scanned for from another one (review n° 9 and 21): the six characters the iPhone shows too (docs/synchronisation.md §4.6), and the address the request
 * came from.
 */
export interface SyncConfirmView {
  name: string
  /** Six characters made of the two fingerprints: the iPhone that is really connected shows the same ones. */
  code: string
  /** The source address of the connection, as the system gave it (`192.168.1.40`). */
  address: string
  /**
   * false: « Autoriser » or « Refuser ». true: the person allowed, and the Mac waits for the iPhone's person to compare the code and say yes; nothing is kept before. The
   * sheet keeps the code on screen and offers « Annuler ».
   */
  waiting: boolean
  /** The milliseconds before no answer becomes a refusal. */
  remainingMs: number
}

/** Why the synchronisation could not do what was asked; the page says it in words of the catalogue (`sync.error.<code>`). */
export type SyncProblem = 'unavailable' | 'port' | 'identity' | 'identity-unopenable' | 'locked' | 'network' | 'internal'

/** How the last session ended, for the page to say: `code` is null when it went through. */
export interface SyncLastExchange {
  at: number
  ok: boolean
  /** The Today tabs taken from the other device by this session, and the ones this device kept to itself because the shared set was full (§27.4); 0 when the category is not common. */
  todayTabsReceived: number
  todayTabsUnshared: number
  code: 'divergence' | 'state-too-new' | 'interrupted' | 'locked' | 'other' | null
}

export interface SyncStatus {
  /** Whether the system can seal the key of the device (without it the switch cannot be turned on). */
  available: boolean
  enabled: boolean
  categories: Record<SyncCategory, boolean>
  /** Whether the Mac listens now: the switch is on, the application is unlocked, and an iPhone is paired (or a pairing is open). There is no window to open any more (§6.1). */
  listening: boolean
  /** What the person may have to allow in the firewall of the system so that the iPhone reaches this computer (`windows-prompt`: the question of Windows); Lucium adds no rule. */
  firewall: FirewallAdvice
  pairing: SyncPairingView | null
  /** A pairing was tried and nothing was kept: `phone` when the iPhone ended it, `other` otherwise. Said until the next try or the expiry of the code; null: nothing to say. */
  pairingFailure: 'phone' | 'other' | null
  confirm: SyncConfirmView | null
  devices: SyncDeviceView[]
  /** The identity was made again (a restored profile, a keychain that refused): the devices that were paired are forgotten and have to be paired again. */
  identityReplaced: boolean
  /** An iPhone that has just been paired, by name; the page says it once. */
  justPaired: string | null
  /** How the last session ended, or null before any. */
  lastExchange: SyncLastExchange | null
  /** The other device closed the tab this one showed (§27.5, [Q11]): when, for the line « Fermé sur l'iPhone ». Forgotten with the device, and when the page is left. */
  closedShown: { at: number } | null
  /** The last thing that went wrong when the page asked for something, or null. */
  problem: SyncProblem | null
}

/** `code`: only the reply to a request of the code that gives it (new, show, rotate); the page keeps it while its sheet is open and nowhere else. */
export type SyncReply = { ok: true; status: SyncStatus; folder?: FolderView; code?: string; conflicts?: FolderConflict[] } | { ok: false; message: string; status: SyncStatus | null; folder?: FolderView }

const DEVICE_ID = /^[A-Za-z0-9_-]{1,64}$/
/** A text of a passphrase's size; its least length is the business of the seal (`checkMacSyncPassphrase`), which says it in words. */
const isPhrase = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= PASSPHRASE_MAX_LENGTH
/** What a pasted code may be made of: the letters and digits of the alphabet, spaces and dashes, 26 characters once those are taken out. The main process reads it for real (`readFolderCode`). */
export const isCodeText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 64 && /^[A-Za-z2-7\s-]+$/.test(value) && value.replace(/[\s-]+/g, '').length === 26
/** The phrase that goes with a code: the same text, shorter so that code and phrase together stay under the limit of the seal (`FOLDER_PHRASE_MAX`, held together by a test). */
export const FOLDER_PHRASE_LIMIT = 512
const isFolderPhrase = (value: unknown): value is string => isPhrase(value) && value.length <= FOLDER_PHRASE_LIMIT
const hasOnly = (value: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(value).every((key) => keys.includes(key))

/**
 * The request a message holds, or null: it must be exactly one of the kinds above, with exactly the fields of its kind and each of the right type. A request with a
 * field more, a category that does not exist, an identifier that is not one, or an object that is not plain (an array, a null) is refused.
 */
export function parseSyncRequest(raw: unknown): SyncRequest | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const request = raw as Record<string, unknown>
  // Own fields only: a value that the object inherits is not something the page sent.
  const own = (key: string): unknown => (Object.hasOwn(request, key) ? request[key] : undefined)
  const kind = own('kind')
  switch (kind) {
    case 'status':
    case 'pair-start':
    case 'pair-close':
    case 'copy-address':
    case 'copy-code':
    case 'leave':
    case 'folder-choose':
    case 'folder-forget':
    case 'folder-new-identity':
    case 'folder-read':
    case 'folder-conflicts':
    case 'folder-code-show':
    case 'folder-code-rotate':
      return hasOnly(request, ['kind']) ? { kind } : null
    case 'folder-code-new': {
      const passphrase = own('passphrase')
      return hasOnly(request, ['kind', 'passphrase']) && isFolderPhrase(passphrase) ? { kind, passphrase } : null
    }
    case 'folder-code-join': {
      const code = own('code')
      const passphrase = own('passphrase')
      return hasOnly(request, ['kind', 'code', 'passphrase']) && isCodeText(code) && (passphrase === null || isFolderPhrase(passphrase)) ? { kind, code, passphrase } : null
    }
    case 'folder-conflict-restore': {
      const id = own('id')
      return hasOnly(request, ['kind', 'id']) && typeof id === 'string' && id.length > 0 && id.length <= 1024 ? { kind, id } : null
    }
    case 'folder-keep-phrase':
    case 'folder-enable':
      return hasOnly(request, ['kind', 'on']) && typeof own('on') === 'boolean' ? { kind, on: own('on') as boolean } : null
    case 'folder-passphrase': {
      const passphrase = own('passphrase')
      const confirmation = own('confirmation')
      if (!hasOnly(request, ['kind', 'passphrase', 'confirmation']) || !isPhrase(passphrase)) return null
      // A group is started only with the same phrase typed twice, checked here again: a typo would seal the file with a phrase nobody knows.
      return confirmation === null || confirmation === passphrase ? { kind, passphrase, confirmation: confirmation as string | null } : null
    }
    case 'enable':
      return hasOnly(request, ['kind', 'on']) && typeof own('on') === 'boolean' ? { kind, on: own('on') as boolean } : null
    case 'category': {
      const category = own('category')
      return hasOnly(request, ['kind', 'category', 'on']) && (SYNC_CATEGORIES as readonly unknown[]).includes(category) && typeof own('on') === 'boolean' ? { kind, category: category as SyncCategory, on: own('on') as boolean } : null
    }
    case 'answer': {
      const share = own('shareToday')
      if (!hasOnly(request, ['kind', 'allow', 'shareToday']) || typeof own('allow') !== 'boolean') return null
      if (share === undefined) return { kind, allow: own('allow') as boolean }
      return typeof share === 'boolean' ? { kind, allow: own('allow') as boolean, shareToday: share } : null
    }
    case 'forget': {
      const id = own('id')
      return hasOnly(request, ['kind', 'id']) && typeof id === 'string' && DEVICE_ID.test(id) ? { kind, id } : null
    }
    default:
      return null
  }
}
