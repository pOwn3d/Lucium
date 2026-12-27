// Erasing what a profile holds, and cleaning the profiles no space uses. No Electron here: the session, the history and the open tabs
// come in through `ProfileEraseDeps`, so each rule is tested with stand-ins (profile-erase.test.ts).

import { TIMED_OUT, withDeadline } from '@shared/deadline'
import { t, tp } from '@shared/i18n'
import { forgetTranslations } from './translation-traces'

/**
 * How long the session may take to erase. It can wait for ever: when macOS asks for the keychain item of the cookies (a build whose signature it
 * does not know), Chromium's cookie store answers nothing until the person does, `clearData` included.
 */
export const ERASE_LIMIT_MS = 60_000

/**
 * The session gave no answer in time, and everything else went. A deletion goes on from there: the folders of a retired profile are removed at the
 * next launch, without asking the session anything.
 */
export class EngineSilentError extends Error {}

export interface ProfileEraseDeps {
  /** The offline copies of the pages read in the profile's session; answers whether nothing of them is left on disk. */
  eraseOfflineCopies(profileId: string): boolean
  /** Cookies, storage and cache of the profile's session. */
  clearEngine(profileId: string): Promise<void>
  /** The visit history of the profile and its file; answers whether nothing of it is left on disk. */
  eraseHistory(profileId: string): boolean
  /** The tabs of the profile reload, so that they do not keep showing a signed-in page. */
  reloadTabs(profileId: string): void
}

/**
 * Erases a profile's session data and its visit history. Both are tried whatever happens to the other, and the tabs reload when the
 * session was cleared; what could not be erased is thrown at the end (and logged with the profile), so that the caller never says
 * "erased" for a profile that kept something.
 */
export async function eraseProfile(deps: ProfileEraseDeps, profileId: string): Promise<void> {
  // The texts of the pages translated in this session are browsing traces too (translation-traces.ts): they go first, whatever happens next.
  forgetTranslations()
  // The text of the pages kept for later is on the disk: it goes before anything that can fail.
  const copiesKept = !deps.eraseOfflineCopies(profileId)
  // Why the session was not cleared, if it was not.
  let sessionKept: string | null = null
  let silent = false
  try {
    // The erasure cannot be stopped: past the limit it may still finish, on a profile kept listed (clearing) or retired (deleting).
    if ((await withDeadline(ERASE_LIMIT_MS, () => deps.clearEngine(profileId))) === TIMED_OUT) {
      silent = true
      throw new Error(t('profile-erase.pas-de-reponse-du-moteur'))
    }
  } catch (error) {
    console.error(`[profile] cannot erase the cookies and storage of profile ${profileId}:`, error)
    sessionKept = String((error as Error)?.message ?? error)
  }
  const historyKept = !deps.eraseHistory(profileId)
  if (sessionKept === null) deps.reloadTabs(profileId)
  // One sentence for each case: what was kept is named in the order of the language, not joined from pieces.
  if (sessionKept !== null && historyKept) throw new Error(t('profile-erase.impossible-d-effacer-les-cookies-et-le-stockage-reason-et-l-historique', { reason: sessionKept }))
  if (sessionKept !== null) {
    const message = t('profile-erase.impossible-d-effacer-les-cookies-et-le-stockage-reason', { reason: sessionKept })
    throw silent && !copiesKept ? new EngineSilentError(message) : new Error(message)
  }
  if (historyKept) throw new Error(t('profile-erase.impossible-d-effacer-l-historique-de-ce-profil'))
  if (copiesKept) throw new Error(t('profile-erase.impossible-d-effacer-les-copies-hors-ligne'))
}

/**
 * Erases each of these profiles (the ones no space uses). One that cannot be erased does not stop the others; they are named in the
 * error thrown at the end. Answers how many were cleaned.
 */
export async function eraseProfiles(erase: (profileId: string) => Promise<void>, profileIds: readonly string[]): Promise<number> {
  const failed: string[] = []
  for (const id of profileIds) {
    try {
      await erase(id)
    } catch (error) {
      console.error(`[profile] cannot clean the unused profile ${id}:`, error)
      failed.push(id)
    }
  }
  if (failed.length > 0) {
    const ids = failed.join(', ')
    throw new Error(tp('profile-erase.impossible-de-nettoyer-les-profils', failed.length, { ids }))
  }
  return profileIds.length
}

export interface BrowsingHistoryDeps {
  /** The visit history of the profile and its file; answers whether nothing of it is left on disk. */
  eraseHistory(profileId: string): boolean
  /** The sites of the “Récents” list of the panel “Effacer les données du site…”. */
  recentSites(): readonly string[]
  /** Empties that list in the settings. */
  forgetRecentSites(): void
  /** The sites already offered their search (`searchDiscoverySeen`): hosts of pages that were visited. */
  offeredSearchSites(): readonly string[]
  /** Empties that list in the settings: a site visited again is offered its search once more. */
  forgetOfferedSearchSites(): void
  /** The sites « Toujours pour ce site ? » was asked about in the floating window (`miniWindowAsked`): hosts of pages that were visited. */
  askedFloatSites(): readonly string[]
  /** Empties that list in the settings: a site floated again is asked about once more. The list the user typed (`miniWindowSites`) stays. */
  forgetAskedFloatSites(): void
  /** Forgets the days of last visit kept for « Oublier les autorisations des sites non visités »: a trace of the sites visited, like the history. */
  forgetSiteVisits(): void
}

/**
 * “Effacer l’historique de navigation…”: the history of the profile, and with it the “Récents” list of the site-data panel, which keeps in
 * the state file the addresses of sites the user visited and wanted to forget. The list is common to every profile (it cannot tell whose site
 * a name is), so it goes whichever profile's history is erased. It goes even when the history could not be fully erased or the erasure threw:
 * the user asked to forget, and the list is a convenience that costs a few clicks to rebuild. The same goes, for the same reasons, for the sites
 * already offered their search and those asked about for the floating window: up to two hundred hosts of visited pages each, kept in the state file with no other way to empty them. Answers what
 * `eraseHistory` answered.
 */
export function eraseBrowsingHistory(deps: BrowsingHistoryDeps, profileId: string): boolean {
  try {
    return deps.eraseHistory(profileId)
  } finally {
    if (deps.recentSites().length > 0) deps.forgetRecentSites()
    if (deps.offeredSearchSites().length > 0) deps.forgetOfferedSearchSites()
    if (deps.askedFloatSites().length > 0) deps.forgetAskedFloatSites()
    deps.forgetSiteVisits()
    // The texts of the pages translated in this session say what was read as the history does (translation-traces.ts).
    forgetTranslations()
  }
}
