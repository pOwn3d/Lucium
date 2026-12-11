// The mark a tab wears when its profile has a proxy and the tab does not go through it. A container and a private context (a private tab, a private window)
// are sessions of their own: the engine gives them the general proxy, never the one set by hand on a profile. The text of that setting says so (Réglages ›
// Vie privée et sécurité › DNS chiffré et proxy); the mark says it on the tab. The proxy an extension drives is different: it follows its profile into
// them (`appliedForRoute`), so only a private window of a profile no extension routes is marked, while another profile is routed. Pure.

import type { Settings, SidebarState, TabItem } from './model'
import { containerOfTab } from './containers'
import { appliedProxy, type ProxySetting } from './proxy'
import { pilotRoutes } from './extension-proxy'

/** Why a tab goes out through the general proxy: it lives in a container or a private context, or its private window is of a profile without the VPN. */
export type ProxyMarkReason = 'container' | 'private' | 'vpn-private'

/** Where the page of a tab is browsed: the session of its profile, a container's session, or a private context's. */
export type BrowsingContext = 'profile' | 'container' | 'private'

/**
 * The context of a tab. A window that is private (a private window, a guest's) browses every tab in a private context. In a normal window a private tab does,
 * and so does a tab of a container that still exists (the page of a container that was deleted is no longer in one: `containerOfTab`).
 */
export function browsingContextOf(settings: Pick<Settings, 'containers'>, tab: Pick<TabItem, 'container' | 'private'>, privateWindow: boolean): BrowsingContext {
  if (privateWindow || tab.private === true) return 'private'
  return containerOfTab(settings, tab) !== undefined ? 'container' : 'profile'
}

/** The inputs of the rule: the option, the general proxy, the proxy the profile of the tab has of its own (none: it follows the general one), the context. */
export interface ProxyMarkInput {
  /** `proxyEnabled`: off, nothing is configured, and no profile's proxy is used anywhere. */
  enabled: boolean
  general: ProxySetting
  /** The proxy of the profile of the tab: absent when the profile has none of its own. */
  profile: ProxySetting | undefined
  context: BrowsingContext
}

/**
 * Why this tab does not go through the proxy of its profile, or null. Null when the option is off, when the page is browsed in the session of its profile,
 * when the profile has no proxy of its own (it follows the general one, as the tab does), and when its proxy would send the traffic the same way the general
 * one does (nothing is lost then).
 */
export function proxyMarkOf(input: ProxyMarkInput): ProxyMarkReason | null {
  if (!input.enabled || input.context === 'profile' || input.profile === undefined) return null
  return JSON.stringify(appliedProxy(input.profile)) === JSON.stringify(appliedProxy(input.general)) ? null : input.context
}

/**
 * The tabs of a window that wear the mark, with their reason. Empty while no profile has a proxy of its own (the usual case: nothing is computed per tab).
 * `privateWindow`: the window is a private one (its only space belongs to no profile of the user, so it has no proxy of its own to lose).
 * `routeProfile`: the profile that private window was opened from, whose VPN extension routes it too.
 */
export function proxyMarkedTabs(state: Pick<SidebarState, 'tabs' | 'spaces' | 'settings'>, privateWindow: boolean, routeProfile = 'default'): Map<string, ProxyMarkReason> {
  const marks = new Map<string, ProxyMarkReason>()
  const { settings } = state
  const piloted = new Set(pilotRoutes(settings).map((each) => each.profileId))
  const own = settings.proxyEnabled && Object.values(settings.profiles).some((profile) => profile.proxy !== undefined)
  if (!own && piloted.size === 0) return marks
  const profileOf = new Map(state.spaces.map((space) => [space.id, space.profileId ?? 'default'] as const))
  for (const tab of state.tabs) {
    const profileId = profileOf.get(tab.spaceId) ?? 'default'
    const context = browsingContextOf(settings, tab, privateWindow)
    if (context !== 'profile') {
      if (piloted.has(privateWindow ? routeProfile : profileId)) continue
      if (privateWindow && piloted.size > 0) {
        marks.set(tab.id, 'vpn-private')
        continue
      }
    }
    const reason = !own ? null : proxyMarkOf({
      enabled: true,
      general: settings.proxy,
      profile: settings.profiles[profileId]?.proxy,
      context
    })
    if (reason !== null) marks.set(tab.id, reason)
  }
  return marks
}
