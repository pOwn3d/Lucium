// What the engine does for a VPN extension that drives the proxy of a profile (shared/extension-proxy.ts): the calls of `chrome.proxy.settings`, the
// login of its proxy (the priming of a session, and the requests with no page), the WebRTC policy of the pages of the profile and the errors of the
// proxy. The route itself is set by `ProxyApplier` from the plan of the settings, like any other proxy. Electron-free: the engine hands it what it
// needs of a session, and the tests drive it the same way.
//
// One rule holds the process alive: a request of `net.request` over https that is asked for a proxy login and gets no credentials freezes it
// (Electron 45.5.0). The priming request is plain http, follows no redirect, and always answers its question once the event is over.

import {
  appliedRoute,
  isPilotChallenge,
  isPilotOf,
  isProxyError,
  isWebRtcValue,
  NOT_ALLOWED,
  PILOTED_WEBRTC,
  pilotShownName,
  PRIME_URL,
  proxyAnswer,
  readProxySet,
  routeOf,
  soleProfileFor,
  type ProxyPilot,
  type ProxyRoute,
  type SettingAnswer,
  type WebRtcValue
} from '@shared/extension-proxy'
import type { AppliedProxy } from '@shared/proxy'
import { loginOfListeners, PILOT_ASKS_AGAIN, type AuthAnswer } from '@shared/web-request-blocking'
import type { ProxyLogin } from './extension-net'

export const PRIME_TIMEOUT_MS = 15_000
/** `onProxyError` once for a burst: a page that fails fails with all of its resources. */
export const PROXY_ERROR_GAP_MS = 2000

export interface ProxyAuthInfo {
  isProxy: boolean
  scheme: string
  host: string
  port: number
  realm: string
}

/** The part of the `request` of `net.request` the priming uses. */
export interface PrimingRequest {
  on(event: 'login', listener: (info: ProxyAuthInfo, callback: (username?: string, password?: string) => void) => void): unknown
  on(event: 'response', listener: (response: { statusCode: number; on(event: string, listener: () => void): unknown }) => void): unknown
  on(event: 'redirect' | 'error' | 'abort', listener: () => void): unknown
  end(): void
  abort(): void
}

/** The extensions of a profile session, as far as the pilot needs them (ExtensionNet). */
export interface PilotNet {
  pilot: ProxyPilot | undefined
  listensForLogins(extensionId: string): boolean
  proxyLogin(login: ProxyLogin): Promise<AuthAnswer | null> | null
}

export interface PilotHost {
  /** The change of the proxy of a session still under way. */
  settled(session: object): Promise<void> | undefined
  isOn(session: object, applied: AppliedProxy): boolean
  request(session: object, url: string): PrimingRequest
  /** Holds every page of a session to a WebRTC policy, or lets them be again (null). */
  forceWebRtc(session: object, policy: WebRtcValue | null): void
  /** An event of the extension, its worker started if it is stopped. */
  emit(profileId: string, extensionId: string, api: string, event: string, args: unknown[]): void
  /** The proxy of a profile failed a request: the person is shown the banner again. */
  failure(profileId: string): void
  /** The person takes the proxy of a profile back. */
  stop(profileId: string, extensionId: string): void
  /** The hooks of a session are installed again: the errors of the requests are watched while an extension routes it. */
  rehook(session: object): void
  /** The proxy servers the settings give to anything but a pilot (`scheme://host:port`). */
  otherServers(): string[]
}

/** The question of `app.on('login')`: `contents` is absent for a request with no page (a worker, a download, an extension). */
export interface AppLogin {
  preventDefault(): void
  contents: { session: object; listenerCount(event: string): number } | null | undefined
  details: { url: string; firstAuthAttempt?: boolean; responseHeaders?: Record<string, string | string[]> }
  info: ProxyAuthInfo
  callback: (username?: string, password?: string) => void
}

/** The extension that routes a session now, by the name the banner shows: what the error page of a proxy that fails names. */
export const routedBy = new WeakMap<object, string>()
/** « Arrêter le proxy » for a session an extension routes: what the button of its error page does. Resolves once the session changed route. */
export const stopRouting = new WeakMap<object, () => Promise<void>>()

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export class ProxyPilots {
  private pilots = new Map<string, ProxyPilot>()
  private configured = false
  // The sessions are kept here as they are made: the engine lists a profile only once its session is wholly set up, after the first questions.
  private readonly known = new Map<string, { session: object; net: PilotNet }>()
  private readonly ids = new WeakMap<object, string>()
  /** The private contexts and containers, which take the route of a profile and load no extension. */
  private readonly covered = new Map<object, string>()
  private readonly asked = new Map<string, WebRtcValue>()
  private readonly primed = new WeakMap<object, string>()
  private readonly priming = new WeakSet<object>()
  private readonly lastError = new Map<string, number>()
  /** Writes the route an extension set in the settings, and has the plan applied. Set by the shell. */
  private routeHandler: ((profileId: string, extensionId: string, route: ProxyRoute | null) => void) | null = null

  constructor(private readonly host: PilotHost) {}

  onRoute(handler: (profileId: string, extensionId: string, route: ProxyRoute | null) => void): void {
    this.routeHandler = handler
  }

  of(profileId: string): ProxyPilot | undefined {
    return this.pilots.get(profileId)
  }

  /** The profiles whose settings name this extension as the one that drives their proxy. */
  profilesOf(extensionId: string): string[] {
    return [...this.pilots].flatMap(([profileId, pilot]) => (pilot.id === extensionId ? [profileId] : []))
  }

  /** Whether a session is routed by an extension now. */
  routes(session: object): boolean {
    const profileId = this.ids.get(session)
    return profileId !== undefined && routeOf(this.pilots.get(profileId)) !== null
  }

  /** What the settings say now, by profile id. */
  configure(next: Readonly<Record<string, ProxyPilot>>): void {
    const before = this.pilots
    this.pilots = new Map(Object.entries(next))
    for (const profileId of new Set([...before.keys(), ...this.pilots.keys()])) {
      const was = before.get(profileId)
      const now = this.pilots.get(profileId)
      if (JSON.stringify(was) === JSON.stringify(now)) continue
      if (was?.id !== now?.id) this.asked.delete(profileId)
      this.apply(profileId)
      // At the launch nothing changed for the extension: it reads the setting when it starts.
      if (!this.configured) continue
      for (const id of new Set([was?.id, now?.id])) {
        if (id !== undefined && JSON.stringify(proxyAnswer(was, id)) !== JSON.stringify(proxyAnswer(now, id))) this.host.emit(profileId, id, 'proxy', 'settings.onChange', [proxyAnswer(now, id)])
      }
    }
    this.configured = true
  }

  /** The session of a profile was made, with its extensions. */
  attach(profileId: string, session: object, net: PilotNet): void {
    this.known.set(profileId, { session, net })
    this.ids.set(session, profileId)
    this.apply(profileId)
  }

  /** A private context or a container of a profile was made: it is held and signed in like the profile's own session. */
  cover(profileId: string, session: object): void {
    this.covered.set(session, profileId)
    this.ids.set(session, profileId)
    this.holdWebRtc(profileId, session)
    this.nameRoute(profileId, session)
    void this.prime(profileId)
  }

  uncover(session: object): void {
    if (!this.covered.delete(session)) return
    this.ids.delete(session)
    this.primed.delete(session)
    routedBy.delete(session)
    stopRouting.delete(session)
    this.host.forceWebRtc(session, null)
  }

  private sessionsOf(profileId: string): object[] {
    const own = this.known.get(profileId)?.session
    return [...(own ? [own] : []), ...[...this.covered].filter(([, id]) => id === profileId).map(([session]) => session)]
  }

  /** Gives the sessions of a profile what its pilot asks of them. */
  private apply(profileId: string): void {
    const profile = this.known.get(profileId)
    const pilot = this.pilots.get(profileId)
    if (profile) profile.net.pilot = pilot
    for (const session of this.sessionsOf(profileId)) {
      this.holdWebRtc(profileId, session)
      this.nameRoute(profileId, session)
      if (routeOf(pilot) === null) this.primed.delete(session)
    }
    if (profile) this.host.rehook(profile.session)
    void this.prime(profileId)
  }

  private nameRoute(profileId: string, session: object): void {
    const pilot = this.pilots.get(profileId)
    if (pilot && routeOf(pilot) !== null) {
      routedBy.set(session, pilotShownName(pilot.name))
      stopRouting.set(session, async () => {
        this.host.stop(profileId, pilot.id)
        await this.host.settled(session)
      })
    } else {
      routedBy.delete(session)
      stopRouting.delete(session)
    }
  }

  private webRtcOf(profileId: string): WebRtcValue | null {
    return routeOf(this.pilots.get(profileId)) !== null ? PILOTED_WEBRTC : (this.asked.get(profileId) ?? null)
  }

  private holdWebRtc(profileId: string, session: object): void {
    this.host.forceWebRtc(session, this.webRtcOf(profileId))
  }

  /** The plan of the proxies was applied: the sessions that are now on a pilot's proxy are primed. */
  routesApplied(): void {
    for (const profileId of this.pilots.keys()) void this.prime(profileId)
  }

  /** The pilot of a profile put its listener of the logins. */
  listening(profileId: string, extensionId: string): void {
    if (this.pilots.get(profileId)?.id === extensionId) void this.prime(profileId)
  }

  /**
   * Asks the proxy for a page that does not exist, with the login the extension gives: the session keeps it, and the requests that have no page
   * (workers, downloads, the icons) go through without asking. Never rejects.
   */
  async prime(profileId: string): Promise<void> {
    await Promise.all(this.sessionsOf(profileId).map((session) => this.primeSession(profileId, session)))
  }

  private async primeSession(profileId: string, session: object): Promise<void> {
    const pilot = this.pilots.get(profileId)
    const route = routeOf(pilot)
    const profile = this.known.get(profileId)
    if (!pilot || !route || !profile || !profile.net.listensForLogins(pilot.id)) return
    const { net } = profile
    if (this.primed.get(session) === route.server || this.priming.has(session)) return
    this.priming.add(session)
    try {
      await this.host.settled(session)
      // Not on the proxy (it could not be set, or the settings changed meanwhile): the request would leave by another road.
      if (!this.host.isOn(session, appliedRoute(route))) return
      if (await this.ask(session, net, pilot)) this.primed.set(session, route.server)
      else console.warn(`[proxy] the proxy of profile ${profileId} did not take the login of ${pilot.id}: the requests with no page may fail`)
    } catch (error) {
      console.warn(`[proxy] cannot sign profile ${profileId} in to its proxy:`, errorText(error))
    } finally {
      this.priming.delete(session)
      // Another server was set while this one was asked: that one was skipped, it is asked now.
      const now = routeOf(this.pilots.get(profileId))
      if (now && now.server !== route.server) void this.primeSession(profileId, session)
    }
  }

  private ask(session: object, net: PilotNet, pilot: ProxyPilot): Promise<boolean> {
    return new Promise((resolve) => {
      const request = this.host.request(session, PRIME_URL)
      let asks = 0
      let done = false
      const finish = (accepted: boolean): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve(accepted)
      }
      const timer = setTimeout(() => {
        finish(false)
        request.abort()
      }, PRIME_TIMEOUT_MS)
      request.on('login', (info, callback) => {
        const give = (answer: AuthAnswer | null): void =>
          void setImmediate(() => {
            const login = loginOfListeners(answer, true)
            if (login !== null && login !== 'cancel') callback(login.username, login.password)
            else callback()
          })
        // Bounded: a wrong password given again at every question loops (some thirty attempts in ten seconds). The net is told of one refusal
        // more than it answers, so that it learns the last answer was wrong; this bound is one above its own.
        if (asks > PILOT_ASKS_AGAIN + 1 || !info.isProxy || !isPilotChallenge(pilot, info.host, info.port)) return give(null)
        const again = asks++ > 0
        const asked = net.proxyLogin({ url: PRIME_URL, isRequestForNavigation: false, pageUrl: '', tabId: -1, scheme: info.scheme, realm: info.realm, host: info.host, port: info.port, ...(again ? { again } : {}) })
        if (!asked) return give(null)
        asked.then(give, (error: unknown) => {
          console.warn('[proxy] cannot ask the extension for the login of its proxy:', errorText(error))
          give(null)
        })
      })
      request.on('response', (response) => {
        response.on('data', () => {})
        response.on('end', () => finish(response.statusCode !== 407))
      })
      request.on('redirect', () => {
        finish(false)
        request.abort()
      })
      request.on('error', () => finish(false))
      request.on('abort', () => finish(false))
      request.end()
    })
  }

  /**
   * A login nobody of a page answers. A request with no page does not say which profile it comes from: it is answered only when a single profile is
   * routed to this very server, and always once the event is over; the extension is asked again a bounded number of times when the proxy does not take
   * its login. Anything else is left to Chromium, which refuses it.
   */
  login({ preventDefault, contents, details, info, callback }: AppLogin): void {
    if (!info.isProxy || (contents && contents.listenerCount('login') > 0)) return
    const profileId = contents ? this.ids.get(contents.session) : soleProfileFor(Object.fromEntries(this.pilots), this.host.otherServers(), info.host, info.port)
    if (profileId === undefined || profileId === null || !isPilotChallenge(this.pilots.get(profileId), info.host, info.port)) return
    const net = this.known.get(profileId)?.net
    if (!net) return
    preventDefault()
    const refuse = (): void => void setImmediate(() => callback())
    // The extension is told nothing of a private context or a container: neither the address nor what the answer carried. A request with no page
    // does not say where it comes from: while such a context of the profile is open, it is taken for one of its own.
    const hidden = contents ? this.covered.has(contents.session) : [...this.covered.values()].includes(profileId)
    const asked = net.proxyLogin({ url: hidden ? PRIME_URL : details.url, isRequestForNavigation: false, pageUrl: '', tabId: -1, scheme: info.scheme, realm: info.realm, host: info.host, port: info.port, ...(details.responseHeaders && !hidden ? { responseHeaders: details.responseHeaders } : {}), ...(details.firstAuthAttempt === false ? { again: true } : {}) })
    if (!asked) return refuse()
    asked.then(
      (answer) => {
        const login = loginOfListeners(answer, true)
        if (login !== null && login !== 'cancel') setImmediate(() => callback(login.username, login.password))
        else refuse()
      },
      (error: unknown) => {
        console.warn('[proxy] cannot ask the extension for the login of its proxy:', errorText(error))
        refuse()
      }
    )
  }

  /**
   * The login a page of a private context or a container is asked for. Null unless it is the proxy of the extension of its profile: that
   * extension alone is asked, with nothing of the page.
   */
  coveredLogin(session: object, login: ProxyLogin): Promise<AuthAnswer | null> | null {
    const profileId = this.covered.get(session)
    if (profileId === undefined || !isPilotChallenge(this.pilots.get(profileId), login.host, login.port)) return null
    return this.known.get(profileId)?.net.proxyLogin({ url: PRIME_URL, isRequestForNavigation: false, pageUrl: '', tabId: -1, scheme: login.scheme, realm: login.realm, host: login.host, port: login.port, ...(login.again ? { again: true } : {}) }) ?? null
  }

  /** A request of a routed session failed on the proxy: the pilot is told (`chrome.proxy.onProxyError`). */
  failed(session: object, error: unknown, now = Date.now()): void {
    const profileId = this.ids.get(session)
    const pilot = profileId === undefined ? undefined : this.pilots.get(profileId)
    if (profileId === undefined || !pilot || routeOf(pilot) === null || !isProxyError(error)) return
    if (now - (this.lastError.get(profileId) ?? -PROXY_ERROR_GAP_MS) < PROXY_ERROR_GAP_MS) return
    this.lastError.set(profileId, now)
    this.host.failure(profileId)
    this.host.emit(profileId, pilot.id, 'proxy', 'onProxyError', [{ fatal: true, error: String(error), details: '' }])
  }

  /** `chrome.proxy.settings.*` (`api` « proxy ») and `chrome.privacy.network.webRTCIPHandlingPolicy.*` (`api` « privacy »). */
  async call(profileId: string, extensionId: string, api: string, method: string, args: readonly unknown[]): Promise<SettingAnswer | void> {
    const pilot = this.pilots.get(profileId)
    const allowed = isPilotOf(pilot, extensionId)
    if (api === 'privacy') return this.webRtcCall(profileId, allowed, method, args[0])
    if (method === 'get') return proxyAnswer(pilot, extensionId)
    if (method === 'clear') {
      if (allowed && routeOf(pilot) !== null) await this.hold(profileId, extensionId, null)
      return
    }
    if (!allowed) throw new Error(NOT_ALLOWED)
    const read = readProxySet(args[0])
    if (!read.ok) throw new Error(read.error)
    await this.hold(profileId, extensionId, read.route)
  }

  private async hold(profileId: string, extensionId: string, route: ProxyRoute | null): Promise<void> {
    if (!this.routeHandler) throw new Error('Lucium is not ready to set a proxy.')
    this.routeHandler(profileId, extensionId, route)
    const session = this.known.get(profileId)?.session
    if (!session) return
    await this.host.settled(session)
    // A success is only said of a session that is really on the proxy; one it could not be put on is cut off the network (ProxyApplier).
    if (route && !this.host.isOn(session, appliedRoute(route))) throw new Error('The proxy could not be set.')
  }

  private webRtcCall(profileId: string, allowed: boolean, method: string, details: unknown): SettingAnswer | void {
    const session = this.known.get(profileId)?.session
    if (method === 'webRtcGet') {
      const held = this.webRtcOf(profileId)
      if (!allowed) return { value: 'default', levelOfControl: 'not_controllable' }
      return { value: held ?? 'default', levelOfControl: held === null ? 'controllable_by_this_extension' : 'controlled_by_this_extension' }
    }
    if (method === 'webRtcClear') {
      if (!allowed) return
      this.asked.delete(profileId)
    } else {
      const value = typeof details === 'object' && details !== null ? (details as { value?: unknown }).value : undefined
      if (!allowed || !isWebRtcValue(value)) throw new Error(NOT_ALLOWED)
      this.asked.set(profileId, value)
    }
    // While it routes the profile the strictest policy stands, whatever was asked.
    if (session) this.holdWebRtc(profileId, session)
  }
}
