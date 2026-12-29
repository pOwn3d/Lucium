// "Check for Updates…": the check reads a feed, compares versions, and says what it found. Two shapes of feed are read:
// - the release file of Squirrel.Mac (`serverType: 'json'`), the one a build with a built-in feed installs from (shell/app-update.ts): the same
//   file is read here first, so that what the check offers is what Squirrel downloads;
// - a GitHub "latest release" answer, for an address given by hand: Lucium then only opens the download page.

import { joinPieces, readPiecesWithin } from './bounded-stream'
import { getLanguage, t, type Language } from './i18n'
import { SHA256_HEX, readFeedIdentity, type FeedTarget, type InstallerKind } from './update-target'
import { compareVersions, isDottedVersion } from './versions'

export interface UpdateOffer {
  version: string
  /** The page to download it by hand (opened in the browser): the feed's `page`, else the archive itself. */
  url: string
  notes: string
  /** The .zip Squirrel.Mac installs (Squirrel's release file only): its presence is what allows "Télécharger et installer". */
  archive?: string
  /** Its size in bytes, when the feed gives it (shown before the download). */
  size?: number
  /** The SHA-256 of the archive, read from the feed (64 lowercase hexadecimal digits); a Windows or Linux feed always has one, an old macOS file may not (Squirrel.Mac checks it itself). */
  sha256?: string
  /** The sort of installer the feed names; only a file that says it (`platform`, `arch`, `kind`: update-target.ts) has one. */
  kind?: InstallerKind
}

const https = (url: unknown): url is string => typeof url === 'string' && /^https:\/\/\S+$/i.test(url)

/**
 * The page of the site where the latest version is downloaded by hand, in the language of the interface. It is where Windows and Linux, which install
 * nothing yet (`updatesByHand`, shared/platform.ts), send a person who asks for updates.
 */
export const DOWNLOAD_PAGES: Readonly<Record<Language, string>> = { fr: 'https://lucium.app/telecharger/', en: 'https://lucium.app/en/download/', es: 'https://lucium.app/en/download/' }

export const downloadPageUrl = (language: Language): string => DOWNLOAD_PAGES[language]

/**
 * A version as Squirrel.Mac compares it with the running one (`NSNumericSearch` on the text, after an exact match of `currentRelease`): digits
 * and dots only. A "v" or a suffix would be read one way here and another way by Squirrel, so such a file is refused.
 */
export const SQUIRREL_VERSION = /^\d+(?:\.\d+){0,3}$/

/**
 * The version Squirrel.Mac really downloaded, read from the `releaseName` of its `update-downloaded` event: the `name` of the release file,
 * "Lucium X.Y.Z" (update-feed-file.ts). Read strictly: that exact shape with a version of `SQUIRREL_VERSION` after the name, so that no other text
 * (a missing name, a blank, a "v", a suffix) is taken for a version. Null when it is not one; the caller says why it falls back.
 */
export function downloadedVersion(releaseName: unknown): string | null {
  if (typeof releaseName !== 'string') return null
  const version = /^Lucium (\S+)$/.exec(releaseName)?.[1]
  return version !== undefined && SQUIRREL_VERSION.test(version) ? version : null
}

/**
 * Squirrel.Mac's release file: `{ currentRelease, releases: [{ version, updateTo: { url, notes, name, pub_date, sha256, size } }] }`. Squirrel
 * reads only the entry whose `version` is exactly `currentRelease`, and downloads its `updateTo.url`; `page` is Lucium's own key (Squirrel
 * ignores it), the page that "Télécharger manuellement" opens. `en: { page, notes }` is Lucium's own as well: what an interface in English
 * shows in place of the French page and notes. A file without it, or with a part of it missing, gives the French ones.
 *
 * The same file serves Windows and Linux, with three more keys of Lucium's own, signed with the rest (update-target.ts): `platform`, `arch` and `kind`.
 * A file that is for another system than `running` is not read at all, and one for Windows or Linux must give the `sha256` and the `size` of its
 * installer: nothing else would tell the copy what it downloaded is what the maintainer published. A `sha256` that is not 64 hexadecimal digits makes
 * the file unreadable, on every system.
 */
function parseSquirrelFeed(feed: Record<string, unknown>, running: FeedTarget): UpdateOffer | null {
  const identity = readFeedIdentity(feed, running)
  if (!identity.ok) return null
  const current = feed['currentRelease']
  const releases = feed['releases']
  if (typeof current !== 'string' || !SQUIRREL_VERSION.test(current) || !Array.isArray(releases)) return null
  const entry = releases.find((release): release is Record<string, unknown> => typeof release === 'object' && release !== null && (release as Record<string, unknown>)['version'] === current)
  const updateTo = entry?.['updateTo']
  if (typeof updateTo !== 'object' || updateTo === null) return null
  const target = updateTo as Record<string, unknown>
  const archive = target['url']
  if (!https(archive)) return null
  const size = target['size']
  const sha256 = target['sha256']
  if (sha256 !== undefined && !(typeof sha256 === 'string' && SHA256_HEX.test(sha256))) return null
  const validSize = typeof size === 'number' && Number.isSafeInteger(size) && size > 0
  // What a file written for macOS before these keys existed leaves to Squirrel.Mac (it discards a download whose sum or size differ) a file that names its system must give.
  if (!identity.legacy && (sha256 === undefined || !validSize)) return null
  const page = feed['page']
  const en = feed['en']
  const english: Record<string, unknown> = getLanguage() !== 'fr' && typeof en === 'object' && en !== null ? (en as Record<string, unknown>) : {}
  const englishPage = english['page']
  const englishNotes = english['notes']
  return {
    version: current,
    url: https(englishPage) ? englishPage : https(page) ? page : archive,
    notes: typeof englishNotes === 'string' && englishNotes.trim() !== '' ? englishNotes : typeof target['notes'] === 'string' ? target['notes'] : '',
    archive,
    ...(validSize ? { size } : {}),
    ...(sha256 !== undefined ? { sha256 } : {}),
    ...(identity.legacy ? {} : { kind: identity.kind })
  }
}

export type UpdateOutcome =
  | { kind: 'not-configured' }
  | { kind: 'up-to-date'; current: string }
  | { kind: 'available'; current: string; offer: UpdateOffer }
  /** The running version was withdrawn; `newer` says whether the version to install is above it (the only direction Squirrel.Mac installs in). */
  | { kind: 'withdrawn'; current: string; offer: UpdateOffer; newer: boolean }
  | { kind: 'failed'; reason: string }

/**
 * Reads Squirrel.Mac's release file (`currentRelease`, `releases`) when it is for the system this copy runs on (`running`), or a feed in the shape of a
 * GitHub "latest release" answer (`tag_name`, `html_url`, `body`: it only names a page, whatever the system). Anything else is a feed we cannot read: null.
 */
export function parseFeed(raw: unknown, running: FeedTarget): UpdateOffer | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const feed = raw as Record<string, unknown>
  if ('currentRelease' in feed || 'releases' in feed) return parseSquirrelFeed(feed, running)
  const version = typeof feed['tag_name'] === 'string' ? feed['tag_name'] : typeof feed['version'] === 'string' ? feed['version'] : null
  const url = typeof feed['html_url'] === 'string' ? feed['html_url'] : typeof feed['url'] === 'string' ? feed['url'] : null
  if (!version || !url || !/^https:\/\//i.test(url) || !isDottedVersion(version)) return null
  return { version: version.trim().replace(/^v/, ''), url, notes: typeof feed['body'] === 'string' ? feed['body'] : '' }
}

/**
 * The versions the release file says were withdrawn (`withdrawn`, Lucium's own key, written by `publish-update.mjs --withdraw` and carried by every
 * later publication; Squirrel ignores it). It travels in the file the check reads anyway: no other request tells a copy that its version is
 * withdrawn. The list is taken whole or not at all: an array of versions of digits and dots, and anything else in it means the file was not
 * written by the publication, so nothing of the list is believed. A feed in the shape of a GitHub answer carries none.
 */
export function withdrawnVersions(raw: unknown): string[] {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return []
  const list = (raw as Record<string, unknown>)['withdrawn']
  if (!Array.isArray(list) || !list.every((version): version is string => typeof version === 'string' && SQUIRREL_VERSION.test(version))) return []
  return list
}

/**
 * The first version that carries the fix of a flaw that is being exploited (`security`, Lucium's own key, written into the release file by
 * `publish-update.mjs --security-version` before it is signed, carried by the later publications; Squirrel ignores it). A plain version, or nothing: any other value (a flag, a number, a text) means the file was not
 * written by the publication, so nothing of it is believed. The file is signed as a whole: the key cannot be added on the way.
 */
export const securityFixVersion = (raw: unknown): string | null => versionKey(raw, 'security')

function versionKey(raw: unknown, key: string): string | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const version = (raw as Record<string, unknown>)[key]
  return typeof version === 'string' && SQUIRREL_VERSION.test(version) ? version : null
}

/**
 * Whether the version offered brings security fixes the running one lacks: the feed names the last version whose notes carry a « Security »
 * section (`securityNotes`, written by publish-update.mjs from CHANGELOG.md). Not the urgency of `security`: the notice keeps its words.
 */
export function bringsSecurityFixes(raw: unknown, current: string, offered: string): boolean {
  const last = versionKey(raw, 'securityNotes')
  return last !== null && compareVersions(current, last) < 0 && compareVersions(offered, last) >= 0
}

/** Whether the update is urgent: the running version is below the fix the feed names, and the version offered carries it. */
export function urgentSecurityFix(raw: unknown, current: string, offered: string): boolean {
  const fix = securityFixVersion(raw)
  return fix !== null && compareVersions(current, fix) < 0 && compareVersions(offered, fix) >= 0
}

/**
 * How the feed is asked for: no cookie or HTTP credential of the application's session goes with the request (`net.fetch` sends them by
 * default), and neither the request nor the answer touches the cache on the disk, so that a check always reads what the server says now.
 */
export function feedFetchInit(signal: AbortSignal): { cache: 'no-store'; credentials: 'omit'; headers: { accept: string }; signal: AbortSignal } {
  return { cache: 'no-store', credentials: 'omit', headers: { accept: 'application/json' }, signal }
}

/** What the feed answered, as `updateOutcome` reads it. */
export type FeedAnswer = { ok: true; json: unknown } | { ok: false; reason: string; /** The HTTP status of a server that answered with a refusal. */ status?: number }

/** The part of a fetch `Response` the check reads. */
export interface FeedResponse {
  ok: boolean
  status: number
  /** The address the answer came from, after any redirect. */
  url: string
  /** The size the server declares (`content-length`), when it does. */
  headers?: { get(name: string): string | null }
  /** The body as it arrives: read up to FEED_MAX_BYTES, never more. A response without one (a test's) is read by `arrayBuffer()`. */
  body?: ReadableStream<Uint8Array> | null
  arrayBuffer(): Promise<ArrayBuffer>
}

/**
 * The check of the signature of a feed (main/update-feed-signature.ts, with the public keys built into the application): the bytes that a key
 * signed, which are the only ones read, or null when the feed is refused. It says why in the log; the user is told one sober sentence.
 */
export type FeedSignatureCheck = (feed: Uint8Array) => Uint8Array | null

/**
 * The most a release file may weigh. Squirrel's file and a "latest release" answer are a few kilobytes; a feed that answers more is not
 * one, and a body of gigabytes read whole would hold the main process once a day.
 */
export const FEED_MAX_BYTES = 64 * 1024

/** The bytes of the feed, read up to FEED_MAX_BYTES; `TOO_LARGE` when it is larger (declared or counted). */
async function boundedBytes(response: FeedResponse): Promise<Uint8Array | typeof TOO_LARGE> {
  const declared = Number(response.headers?.get('content-length') ?? Number.NaN)
  if (Number.isFinite(declared) && declared > FEED_MAX_BYTES) return TOO_LARGE
  if (!response.body) {
    const whole = new Uint8Array(await response.arrayBuffer())
    return whole.byteLength > FEED_MAX_BYTES ? TOO_LARGE : whole
  }
  const reader = response.body.getReader()
  const pieces = await readPiecesWithin(reader, FEED_MAX_BYTES)
  if (pieces === null) {
    // The refusal is the answer either way (the caller reports it); a stream that cannot even be cancelled is only logged.
    await reader.cancel().catch((error: unknown) => console.warn('[update] cannot cancel the body of a feed that is too large:', error))
    return TOO_LARGE
  }
  return joinPieces(pieces)
}

const TOO_LARGE: unique symbol = Symbol('too large')

/**
 * The answer of a feed that was asked for over https. A redirect to plain http is refused: that hop could be swapped on the way, and
 * so could the download page the feed names. A feed that no key of the application signed is refused whatever it says and wherever it comes
 * from (the stable channel, the test one, an address given by hand): it offers nothing and withdraws nothing. Only the signed bytes are read as
 * JSON. A failure to read the body is thrown, for the caller to report.
 */
export async function feedAnswer(requested: string, response: FeedResponse, signedBy: FeedSignatureCheck): Promise<FeedAnswer> {
  if (/^https:\/\//i.test(requested.trim()) && response.url && !/^https:\/\//i.test(response.url)) {
    return { ok: false, reason: t('update-check.le-flux-de-mises-a-jour-a-redirige-vers-une') }
  }
  if (!response.ok) return { ok: false, reason: t('update-check.reponse-status', { status: response.status }), status: response.status }
  const bytes = await boundedBytes(response)
  if (bytes === TOO_LARGE) return { ok: false, reason: t('update-check.le-flux-de-mises-a-jour-est-trop-gros', { size: String(FEED_MAX_BYTES / 1024) }) }
  const signed = signedBy(bytes)
  if (signed === null) return { ok: false, reason: t('update-check.le-flux-de-mises-a-jour-n-a-pas-de-signature-valide') }
  return { ok: true, json: JSON.parse(new TextDecoder().decode(signed)) as unknown }
}

/**
 * The result of a check, given the running version, the system it runs on and what the feed answered (`feed` undefined: no feed configured). A feed
 * for another system is not readable. A running version the feed lists as withdrawn is told so, whether the version the feed offers is above it or below it.
 */
export function updateOutcome(current: string, feedUrl: string, answer: FeedAnswer | null, running: FeedTarget): UpdateOutcome {
  if (!feedUrl.trim()) return { kind: 'not-configured' }
  // A feed read over plain http could be swapped on the way: the download page it names would be too.
  if (!/^https:\/\//i.test(feedUrl.trim())) return { kind: 'failed', reason: t('update-check.l-adresse-du-flux-de-mises-a-jour-doit-commencer') }
  if (!answer) return { kind: 'failed', reason: t('update-check.aucune-reponse') }
  if (!answer.ok) return { kind: 'failed', reason: answer.reason }
  const offer = parseFeed(answer.json, running)
  if (!offer) return { kind: 'failed', reason: t('update-check.le-flux-de-mises-a-jour-n-est-pas-lisible') }
  const order = compareVersions(offer.version, current)
  // The version the file offers is never a withdrawn one for the copies that run it: the file in place is the last word of the channel.
  if (order !== 0 && withdrawnVersions(answer.json).some((version) => compareVersions(version, current) === 0)) {
    return { kind: 'withdrawn', current, offer, newer: order > 0 }
  }
  return order > 0 ? { kind: 'available', current, offer } : { kind: 'up-to-date', current }
}
