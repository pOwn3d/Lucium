// A VPN extension that drives the proxy of one profile (`chrome.proxy.settings`), as pure rules. Off for every extension until the person allows
// it in the details of that extension; one extension per profile. What it sets is one HTTPS proxy and the hosts that go direct, nothing else: the
// value is read again here, whatever the context of the extension sends. The server and the list are kept with the settings (never a login) so that
// they are set again at the next launch, before a page opens. The route is given back only by the extension (`clear`) or by the person (the switch,
// « Arrêter »): a stopped, updated or removed extension leaves it in place, and the pages fail rather than leave by another road.

import { isTestableProxy, parseProxyAddress, type AppliedProxy } from './proxy'

export interface ProxyRoute {
  /** `host:port` of an HTTPS proxy. */
  server: string
  /** Hosts that go direct, as `chrome.proxy` writes them. */
  bypass: string[]
}

/** The extension a profile lets drive its proxy, and what it last set. `server` is absent while it holds nothing. */
export interface ProxyPilot {
  id: string
  /** The name the person saw when allowing it: the mark of the window says it even once the extension is gone. */
  name: string
  server?: string
  bypass?: string[]
  /** The folder of the extension changed while it held a route: nothing is granted to it any more, and the route is cut until the person stops it. */
  gone?: true
  /** Goes with `gone`. A cut saved without it was written by a former version, for an uninstall too, and is not read back. */
  changed?: true
}

/** How long a name the banner of the proxy shows. */
export const PILOT_SHOWN_NAME_MAX = 24

/** The name the banner shows: the short name of the extension when it has one, cut with an ellipsis when it is still long. */
export function pilotShownName(name: string, shortName?: string): string {
  const chosen = [...((shortName ?? '').trim() || name.trim())]
  return chosen.length > PILOT_SHOWN_NAME_MAX ? `${chosen.slice(0, PILOT_SHOWN_NAME_MAX - 1).join('').trimEnd()}…` : chosen.join('')
}

export type LevelOfControl = 'not_controllable' | 'controllable_by_this_extension' | 'controlled_by_this_extension'

export interface SettingAnswer {
  value: unknown
  levelOfControl: LevelOfControl
}

const EXTENSION_ID = /^[a-p]{32}$/
export const PILOT_BYPASS_MAX = 100
const BYPASS_RULE = /^(?:<local>|[A-Za-z0-9.*:/\-_[\]]{1,253})$/
const NAME_MAX = 80

export const NOT_ALLOWED = 'Lucium does not let an extension change this setting of the browser.'
export const ONLY_ONE_HTTPS_PROXY = 'Lucium only lets an extension set one HTTPS proxy (mode "fixed_servers", rules.singleProxy with scheme "https", and an optional bypassList).'

/** Plain http, so that a proxy that asks for a login cannot freeze the process (an https request of `net.request` without one does). Only the proxy sees it: `.invalid` resolves nowhere. */
export const PRIME_URL = 'http://lucium-proxy.invalid/'

/** What the pages of a piloted profile are held to: WebRTC sends no UDP around the proxy. */
export const PILOTED_WEBRTC = 'disable_non_proxied_udp'
export const WEBRTC_VALUES = ['default', 'default_public_and_private_interfaces', 'default_public_interface_only', 'disable_non_proxied_udp'] as const
export type WebRtcValue = (typeof WEBRTC_VALUES)[number]
export const isWebRtcValue = (value: unknown): value is WebRtcValue => (WEBRTC_VALUES as readonly unknown[]).includes(value)

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** `host:port` of a proxy an extension may name, or null. */
function cleanServer(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const parsed = parseProxyAddress(`https://${input}`)
  return parsed && isTestableProxy(parsed) ? parsed.address.slice('https://'.length) : null
}

function cleanRules(input: unknown): string[] | null {
  if (input === undefined) return []
  if (!Array.isArray(input) || input.length > PILOT_BYPASS_MAX) return null
  return input.every((rule): rule is string => typeof rule === 'string' && BYPASS_RULE.test(rule)) ? [...new Set(input)] : null
}

export type ProxySet = { ok: true; route: ProxyRoute | null } | { ok: false; error: string }

/**
 * `chrome.proxy.settings.set(details)`, read. `route: null` gives the proxy back (mode "system"). One refused part refuses the whole call: a rule
 * that is dropped, or a scheme that is replaced, would send traffic where the extension did not say.
 */
export function readProxySet(details: unknown): ProxySet {
  const refused: ProxySet = { ok: false, error: ONLY_ONE_HTTPS_PROXY }
  if (!isRecord(details) || !isRecord(details['value'])) return refused
  const scope = details['scope']
  if (scope !== undefined && scope !== 'regular' && scope !== 'regular_only') return refused
  const value = details['value']
  if (value['mode'] === 'system') return { ok: true, route: null }
  const rules = value['rules']
  if (value['mode'] !== 'fixed_servers' || value['pacScript'] !== undefined || !isRecord(rules)) return refused
  if (Object.keys(rules).some((key) => key !== 'singleProxy' && key !== 'bypassList' && rules[key] !== undefined)) return refused
  const single = rules['singleProxy']
  if (!isRecord(single) || single['scheme'] !== 'https' || typeof single['host'] !== 'string') return refused
  const port = single['port'] ?? 443
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) return refused
  const host = single['host'].includes(':') && !single['host'].startsWith('[') ? `[${single['host']}]` : single['host']
  const server = cleanServer(`${host}:${port}`)
  const bypass = cleanRules(rules['bypassList'])
  return server !== null && bypass !== null ? { ok: true, route: { server, bypass } } : refused
}

/** A saved or sent route, or null. */
export function cleanRoute(raw: unknown): ProxyRoute | null {
  if (!isRecord(raw)) return null
  const server = cleanServer(raw['server'])
  const bypass = cleanRules(raw['bypass'])
  return server !== null && bypass !== null ? { server, bypass } : null
}

export const pilotName = (name: unknown, id: string): string => {
  const clean = typeof name === 'string' ? name.replace(/\p{Cc}|\p{Cf}/gu, '').trim().slice(0, NAME_MAX) : ''
  return clean === '' ? id : clean
}

/** What a state file may say about the pilot of a profile. A route that cannot be read cuts nothing loose: the pilot keeps its switch, with no route. */
export function cleanPilot(raw: unknown): ProxyPilot | null {
  if (!isRecord(raw) || typeof raw['id'] !== 'string' || !EXTENSION_ID.test(raw['id'])) return null
  // Former versions kept the route of an uninstalled extension, cut: that proxy is given back at the launch.
  if (raw['gone'] === true && raw['changed'] !== true) return null
  const route = cleanRoute(raw)
  return { id: raw['id'], name: pilotName(raw['name'], raw['id']), ...(route ?? {}), ...(route && raw['gone'] === true ? { gone: true as const, changed: true as const } : {}) }
}

export const routeOf = (pilot: ProxyPilot | undefined): ProxyRoute | null => (pilot?.server !== undefined ? { server: pilot.server, bypass: pilot.bypass ?? [] } : null)

/** What `session.setProxy` takes for the route of a pilot. No `<local>` is added: the list is the extension's. */
export function appliedRoute(route: ProxyRoute): AppliedProxy {
  return { mode: 'fixed_servers', proxyRules: `https://${route.server}`, ...(route.bypass.length > 0 ? { proxyBypassRules: route.bypass.join(',') } : {}) }
}

/** The value `chrome.proxy.settings.get` shows for a route. */
export function routeValue(route: ProxyRoute): unknown {
  const at = route.server.lastIndexOf(':')
  return { mode: 'fixed_servers', rules: { singleProxy: { scheme: 'https', host: route.server.slice(0, at), port: Number(route.server.slice(at + 1)) }, bypassList: [...route.bypass] } }
}

/** Whether this extension is the one that may drive the proxy now. */
export const isPilotOf = (pilot: ProxyPilot | undefined, extensionId: string): boolean => pilot?.id === extensionId && !pilot.gone

/** A proxy on this machine's discard port, where nothing listens: Chromium never falls back to a direct connection from a fixed proxy. */
export const CUT_ROUTE: AppliedProxy = { mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9' }

/** `chrome.proxy.settings.get` for an extension of a profile. */
export function proxyAnswer(pilot: ProxyPilot | undefined, extensionId: string): SettingAnswer {
  if (!isPilotOf(pilot, extensionId)) return { value: { mode: 'system' }, levelOfControl: 'not_controllable' }
  const route = routeOf(pilot)
  return route ? { value: routeValue(route), levelOfControl: 'controlled_by_this_extension' } : { value: { mode: 'system' }, levelOfControl: 'controllable_by_this_extension' }
}

/** Whether a proxy that asks for a login is the one the pilot of the profile set: its login is asked of that extension, and of no other. */
export function isPilotChallenge(pilot: ProxyPilot | undefined, host: string, port: number): boolean {
  if (pilot?.server === undefined || pilot.gone) return false
  const name = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host
  return pilot.server.toLowerCase() === `${name}:${port}`.toLowerCase()
}

/** The failures of the network a pilot is told of (`chrome.proxy.onProxyError`). */
export const isProxyError = (error: unknown): boolean => typeof error === 'string' && /ERR_(PROXY_[A-Z_]+|TUNNEL_CONNECTION_FAILED)$/.test(error)

interface PilotedSettings {
  profiles: Record<string, { proxyPilot?: ProxyPilot }>
}

/** The profiles whose traffic an extension sends through its proxy now. */
export function pilotRoutes(settings: PilotedSettings): Array<{ profileId: string; pilot: ProxyPilot; route: ProxyRoute }> {
  return Object.entries(settings.profiles).flatMap(([profileId, own]) => {
    const route = routeOf(own.proxyPilot)
    return own.proxyPilot && route ? [{ profileId, pilot: own.proxyPilot, route }] : []
  })
}

/**
 * Whether the requests Lucium makes on its own about what the person browses (search suggestions, icons of sites, live folders) are held back:
 * they belong to no profile, and would leave by the person's own address while a VPN extension routes a profile.
 */
export const holdsOwnLookups = (settings: PilotedSettings): boolean => pilotRoutes(settings).length > 0

/**
 * The only profile a login with no page can be of: the one piloted to this very server, when no other route of the settings names it. Null when
 * there is none or more than one: the credentials of one profile are never given on a guess.
 */
export function soleProfileFor(pilots: Readonly<Record<string, ProxyPilot>>, otherServers: readonly string[], host: string, port: number): string | null {
  const matching = Object.entries(pilots).filter(([, pilot]) => isPilotChallenge(pilot, host, port))
  if (matching.length !== 1) return null
  const server = matching[0]![1].server!.toLowerCase()
  return otherServers.some((other) => other.toLowerCase().endsWith(`//${server}`)) ? null : matching[0]![0]
}
