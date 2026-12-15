// The banner of the proxy an extension holds a profile to is said once per launch of the application, for each profile and extension: it hides by itself
// and does not come back, even when the extension changes its proxy. Nothing is written to disk: the memory is the launch's.

/** The identity of a banner: a profile and the extension that drives its proxy. */
export function proxyMarkKey(profileId: string, extensionId: string): string {
  return `${profileId}\u0000${extensionId}`
}

/** True when the banner of this profile and extension has not been shown since the application started. */
export function proxyMarkIsDue(seen: ReadonlySet<string>, profileId: string, extensionId: string): boolean {
  return !seen.has(proxyMarkKey(profileId, extensionId))
}

/** Remembers that the banner was shown; returns the same set, to be read by `proxyMarkIsDue`. */
export function rememberProxyMark(seen: Set<string>, profileId: string, extensionId: string): Set<string> {
  seen.add(proxyMarkKey(profileId, extensionId))
  return seen
}
