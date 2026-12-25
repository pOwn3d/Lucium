// The erasure of a profile's session (« Effacer les données de navigation », « Tout effacer »), typed against the few methods of Electron's session it
// uses so that the rule of the spared sites is tested without Electron. With no spared site it is the plain `clearData()` it always was; with some, the
// storage of their origins survives and so do their cookies (kept by the cookie manager's rule: the engine's origin filter does not follow cookie domains).

import { CLEAR_ALL_STORAGE_TYPES, keptOrigins, spareKept } from '@shared/clear-all'
import { tp } from '@shared/i18n'
import { listCookies, removeCookies, type CookieJarSession } from './cookie-book'

export interface ClearableSession extends CookieJarSession {
  clearData(options: { excludeOrigins?: string[]; dataTypes?: Array<(typeof CLEAR_ALL_STORAGE_TYPES)[number] | 'cookies'> }): Promise<void>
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
}

/** Erases what the session holds. Throws when a cookie of a site that was to go could not be removed: the caller never says « erased » for it. */
export async function clearProfileSession(ses: ClearableSession, { extensionOrigins, keepHosts, only }: ClearProfileOptions): Promise<void> {
  const excluded = [...extensionOrigins, ...keptOrigins(keepHosts)]
  const spareOrigins = excluded.length > 0 ? { excludeOrigins: excluded } : {}
  if (only === 'cache') return ses.clearData({ ...spareOrigins, dataTypes: ['cache'] })
  if (only === 'siteData' && keepHosts.length === 0) return ses.clearData({ ...spareOrigins, dataTypes: [...SITE_DATA_TYPES, 'cookies'] })
  if (keepHosts.length === 0) {
    await ses.clearData(extensionOrigins.length > 0 ? { excludeOrigins: [...extensionOrigins] } : {})
    return
  }
  await ses.clearData({ excludeOrigins: excluded, dataTypes: only === 'siteData' ? [...SITE_DATA_TYPES] : [...CLEAR_ALL_STORAGE_TYPES] })
  const doomed = spareKept(await listCookies(ses), keepHosts)
  const { failed } = await removeCookies(ses, doomed)
  if (failed > 0) throw new Error(tp('clear-all.cookies-non-effaces', failed))
}
