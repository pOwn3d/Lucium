// Which session the page of a private tab or of a container lives in, so that a profile whose proxy an extension drives keeps that proxy there too.
// A session has one proxy. A private context is therefore one profile's; a container keeps one session for every profile, except for a profile other
// than the main one while an extension drives its proxy or the main one's: two routes cannot share it, so that profile gets its own (its own
// cookies in that container). Pure.

import type { ProfileOverrides } from './profiles'

/** The key of the session a tab of `profileId` in a container lives in: the container's id, or `<id>.<profile>` for a session of the profile's own. */
export function containerSessionKey(profiles: ProfileOverrides, containerId: string, profileId: string): string {
  const driven = (id: string): boolean => profiles[id]?.proxyPilot !== undefined
  return profileId !== 'default' && (driven(profileId) || driven('default')) ? `${containerId}.${profileId}` : containerId
}

/**
 * Whether erasing `erased` takes the sessions the containers share too: they go when every profile that has spaces and browses in them is erased.
 * The main profile need not have a space, nor be among the erased: what nobody left uses is not kept.
 */
export function erasesSharedContainers(profiles: ProfileOverrides, inUse: readonly string[], erased: readonly string[]): boolean {
  return inUse.every((id) => erased.includes(id) || containerSessionKey(profiles, 'x', id) !== 'x')
}

/**
 * Where a private context stands for a permission before any question: web notifications are refused, as private browsing does elsewhere (a
 * notification stays in the system's notification centre, under the name of the site). Everything else is asked.
 */
export const privateStanding = (permission: string): 'deny' | undefined => (permission === 'notifications' ? 'deny' : undefined)
