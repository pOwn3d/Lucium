// The erasure of a profile's session (« Effacer les données de navigation », « Tout effacer »), typed against the few methods of Electron's session it
// uses so that the rule of the spared sites is tested without Electron. With no spared site it is the plain `clearData()` it always was; with some, the
// storage of their origins survives and so do their cookies (kept by the cookie manager's rule: the engine's origin filter does not follow cookie domains).

import { CLEAR_ALL_STORAGE_TYPES, keptOrigins, spareKept } from '@shared/clear-all'
import { tp } from '@shared/i18n'
import { listCookies, removeCookies, type CookieJarSession } from './cookie-book'

export interface ClearableSession extends CookieJarSession {
  clearData(options: { excludeOrigins?: string[]; dataTypes?: Array<(typeof CLEAR_ALL_STORAGE_TYPES)[number] | 'cookies'> }): Promise<void>
  /** Without `storages`, every kind of storage of the origin: the only call that reaches the licences of protected video. */
  clearStorageData(options: { origin: string }): Promise<void>
}

/** What the box « Cookies et données des sites » takes besides the cookies: neither the cache (its own box) nor the list of downloads. */
const SITE_DATA_TYPES = CLEAR_ALL_STORAGE_TYPES.filter((type) => type !== 'cache' && type !== 'downloads')

export interface ClearProfileOptions {
  /** Origins the erasure never touches (the extensions loaded in the profile: wiping their storage would break them). */
  extensionOrigins: readonly string[]
  /** The sites « Tout effacer » spares (shared/clear-all.ts); empty for every other erasure. */
  keepHosts: readonly string[]
  /** One of the two boxes of the clear sheet alone; without it, everything the session holds. */
  only?: 'cache' | 'siteData'
  /** Hosts found holding storage on disk (engine/storage-hosts.ts): a site with no cookie left may still hold a video licence. */
  storageHosts?: readonly string[]
}

const isWithin = (host: string, domain: string): boolean => host === domain || host.endsWith(`.${domain}`)

/**
 * The licences of protected video are named by no data type, so an erasure that lists types leaves them: they go origin by origin, for every
 * site that is to be erased. A spared site, its subdomains and its parent domains are never named: this call takes their cookies too.
 */
async function eraseByOrigin(ses: ClearableSession, hosts: Iterable<string>, keepHosts: readonly string[]): Promise<void> {
  for (const host of new Set(hosts)) {
    const name = host.replace(/:\d+$/, '')
    if (!name || keepHosts.some((kept) => isWithin(name, kept) || isWithin(kept, name))) continue
    for (const scheme of ['https', 'http']) await ses.clearStorageData({ origin: `${scheme}://${host}` })
  }
}

/** Erases what the session holds. Throws when a cookie of a site that was to go could not be removed: the caller never says « erased » for it. */
export async function clearProfileSession(ses: ClearableSession, { extensionOrigins, keepHosts, only, storageHosts = [] }: ClearProfileOptions): Promise<void> {
  const excluded = [...extensionOrigins, ...keptOrigins(keepHosts)]
  const spareOrigins = excluded.length > 0 ? { excludeOrigins: excluded } : {}
  if (only === 'cache') return ses.clearData({ ...spareOrigins, dataTypes: ['cache'] })
  const cookieHosts = async (): Promise<string[]> => (await listCookies(ses)).map((cookie) => cookie.domain.replace(/^\./, ''))
  if (only === 'siteData' && keepHosts.length === 0) {
    // Read before the cookies go.
    const hosts = [...(await cookieHosts()), ...storageHosts]
    await ses.clearData({ ...spareOrigins, dataTypes: [...SITE_DATA_TYPES, 'cookies'] })
    return eraseByOrigin(ses, hosts, keepHosts)
  }
  if (keepHosts.length === 0) {
    await ses.clearData(extensionOrigins.length > 0 ? { excludeOrigins: [...extensionOrigins] } : {})
    return
  }
  await ses.clearData({ excludeOrigins: excluded, dataTypes: only === 'siteData' ? [...SITE_DATA_TYPES] : [...CLEAR_ALL_STORAGE_TYPES] })
  const doomed = spareKept(await listCookies(ses), keepHosts)
  await eraseByOrigin(ses, [...doomed.map((cookie) => cookie.domain.replace(/^\./, '')), ...storageHosts], keepHosts)
  const { failed } = await removeCookies(ses, doomed)
  if (failed > 0) throw new Error(tp('clear-all.cookies-non-effaces', failed))
}
