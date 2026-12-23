// The request rules and the request events of the extensions of one profile, applied by the application's own hooks (see shared/net-rules.ts for
// why Electron cannot apply them itself while the application watches the requests). One object per session of a profile. It holds, for each
// extension: its static rulesets (read from its folder, the enabled ones kept on the disk), its dynamic and session rules (the extension still
// registers them with Chromium, which stores them; its shim sends a copy here after every change and when its worker starts), and the listeners
// its contexts put on chrome.webRequest. The hooks of the session ask it what to do with a request and tell it what happened to one.
//
// Electron-free: the engine hands it requests as plain objects (electron-engine-network.ts), and the tests drive it the same way.
//
// A listener of chrome.webRequest is told about a request. A blocking one (a Manifest V2 extension that holds webRequestBlocking, on one of the
// four events that take an answer; any extension that holds webRequestAuthProvider, on onAuthRequired) is asked: the hook waits for the answers
// of the contexts that hold one, `BLOCKING_WAIT_MS` at most (`AUTH_WAIT_MS` for a login), and they are combined as Chromium combines them
// (shared/web-request-blocking.ts). Any other blocking listener (Manifest V3) is told only, and the journal says so once. chrome.declarativeNetRequest.onRuleMatchedDebug stays silent.

import { accessOf, hasHostAccess, matchPattern } from '@shared/extension-access'
import {
  applyHeaderChanges,
  combineOutcomes,
  headerRules,
  judge,
  NET_RESOURCE_TYPES,
  prepareRequest,
  readNetRule,
  RuleIndex,
  ruleCovers,
  type HeaderChanges,
  type NetRequest,
  type NetResourceType,
  type NetRule,
  type Outcome,
  type PreparedRequest,
  REGEX_URL_MAX,
  type RuleGivenUp,
  type RuleGivenUpListener,
  type RuleOwner
} from '@shared/net-rules'
import { t } from '@shared/i18n'
import { isPilotChallenge, type ProxyPilot } from '@shared/extension-proxy'
import { requestBodyOf, type UploadPart } from '@shared/extension-request-body'
import {
  AUTH_WAIT_MS,
  PILOT_LOGIN_WAIT_MS,
  BLOCKING_WAIT_MS,
  isBlockableEvent,
  mayAnswerLogins,
  mayBlockRequests,
  mergeAuth,
  mergeBeforeRequest,
  mergeRequestHeaders,
  mergeResponseHeaders,
  PENDING_ASKS_MAX,
  PILOT_ASKS_AGAIN,
  PILOT_RESEND_MS,
  PILOT_RESENDS,
  PILOT_SAME_REQUEST_MS,
  readBlockingResponse,
  RESPONSES_MAX,
  SLOW_PAUSE_MS,
  SLOW_STRIKES,
  SlowListeners,
  AuthAnswers,
  type AuthAnswer,
  type BlockableEvent,
  type BlockingResponse,
  type ExtensionResponses,
  type Ignored,
  type RequestHeadersVerdict,
  type RequestVerdict,
  type ResponseHeadersVerdict
} from '@shared/web-request-blocking'

/**
 * The line the journal of an extension gets when one of its rules was kept from a request by its budget. It names the rule and never the
 * address or its length: said again for the same rule, it is the same sentence, which the journal keeps once.
 */
export function ruleGivenUpNote(ruleId: number, why: RuleGivenUp, limit: number): string {
  return why === 'steps' ? t('extpage.regle-reseau-hors-etapes', { id: String(ruleId) }) : t('extpage.regle-reseau-adresse-longue', { id: String(ruleId), limit: String(limit) })
}

/**
 * What the blocking listeners of onAuthRequired answered, by session, until the page that receives the answer of the server asks for the login
 * (electron-page.ts): the request is known by its id where the listeners are asked, and by its address alone where the login is asked.
 */
export const listenerLogins = new AuthAnswers<object>()

/** The listeners of a session, for the questions that do not come from a hook of the requests: the login of a proxy (electron-page.ts). */
export const sessionNets = new WeakMap<object, Pick<ExtensionNet, 'proxyLogin'>>()

/** A login a proxy asks, as the `login` event tells it. */
export interface ProxyLogin {
  url: string
  isRequestForNavigation: boolean
  /** The address of the page that asks. */
  pageUrl: string
  tabId: number
  scheme: string
  realm: string
  /** The proxy. */
  host: string
  port: number
  /** The headers the proxy sent with its question, when the browser tells them. */
  responseHeaders?: Record<string, string | string[]>
  /** Another 407 of a request already asked about: the proxy did not take the login. Only the pilot of the proxy is asked again. */
  again?: boolean
}

/** The events of chrome.webRequest. */
export const WEB_REQUEST_EVENTS = ['onBeforeRequest', 'onBeforeSendHeaders', 'onSendHeaders', 'onHeadersReceived', 'onAuthRequired', 'onBeforeRedirect', 'onResponseStarted', 'onCompleted', 'onErrorOccurred'] as const

export type WebRequestEvent = (typeof WEB_REQUEST_EVENTS)[number]

const EVENT_SET: ReadonlySet<string> = new Set(WEB_REQUEST_EVENTS)

/** The limits of the extension platform, kept here too: an extension cannot make the application hold more than it could make Chrome hold. */
export const NET_LIMITS = { sessionRules: 5000, dynamicRules: 30_000, staticRules: 330_000, disabledRules: 5000, rulesets: 100, enabledRulesets: 50, listenersPerContext: 64, rulesetBytes: 64 * 1024 * 1024, matchedRulesKept: 500, actionCountsKept: 256 } as const

/** A document a request sits in: the frame that asks, then each frame above it. */
export interface FrameDocument {
  url: string
  top: boolean
}

/** A request as the hooks of the session hand it over. */
export interface HookRequest extends NetRequest {
  id: number
  /** The documents the request sits in, the nearest first. For the navigation of a frame: the frames above the one being loaded. */
  documents: readonly FrameDocument[]
  frameId: number
  parentFrameId: number
  timeStamp: number
  /** The upload of the request, as the engine tells it (referenced, not copied: it is read only for an extension that asked for it). */
  upload?: readonly UploadPart[]
}

/** What an event adds to the request it is about. */
export interface EventExtras {
  requestHeaders?: Record<string, string | string[]>
  responseHeaders?: Record<string, string | string[]>
  statusCode?: number
  statusLine?: string
  ip?: string
  fromCache?: boolean
  redirectUrl?: string
  error?: string
  /** The login asked, when it is not read from the answer (the proxy of a tunnel answers inside it). */
  challenge?: AuthChallenge
}

export interface AuthChallenge {
  isProxy: boolean
  scheme: string
  realm?: string
  challenger: { host: string; port: number }
}

/** What the object needs of the world around it. */
export interface ExtensionNetHost {
  /** The JSON of a ruleset file of an extension, read from its folder. */
  readRuleset(path: string): Promise<unknown>
  /** What was kept for an extension the last time (`save`), if anything. */
  saved(extensionId: string): string | undefined
  save(extensionId: string, value: string | undefined): void
  /** The site of an address (its registrable domain), null for none. */
  siteOf(address: string): string | null
  /** The hooks the session needs have changed (`needs`). */
  changed(): void
  /**
   * Hands an event of chrome.webRequest to the contexts of an extension. `wake` when its worker listens but is stopped. `contexts`: the contexts
   * whose listeners cover the request. `ask`: the token the contexts with a blocking listener answer with (`answer`), when they are asked.
   */
  send(extensionId: string, event: WebRequestEvent, details: Record<string, unknown>, wake: boolean, contexts: readonly string[], ask?: string): void
  warn(message: string): void
  /**
   * A rule of an extension was kept from a request by its budget, for the first time: the journal of the extension says so, in the words the
   * person reads. `ruleId` is the id the extension gave the rule; `limit` is the longest address its expression is run on (`length` only).
   */
  ruleGivenUp(extensionId: string, ruleId: number, why: RuleGivenUp, addressLength: number, limit: number): void
  /** An extension put a listener that answers logins. */
  loginListener?(extensionId: string): void
  /**
   * The count of what the rules of an extension did on a tab is to be shown as the text of its toolbar button (`setExtensionActionOptions`): `text` is the count, or
   * empty when there is none (a new page). Never called for an extension that did not ask for it.
   */
  badge?(extensionId: string, tabId: number, text: string): void
}

interface Ruleset {
  path: string
  /** Null until its file was read. */
  index: RuleIndex | null
  count: number
  loading: boolean
}

interface Listener {
  event: WebRequestEvent
  urls: readonly string[]
  types: ReadonlySet<string> | null
  tabId: number | null
  requestHeaders: boolean
  responseHeaders: boolean
  /** It asked for `requestBody` (`onBeforeRequest` only). */
  requestBody: boolean
  /** It asked to block, and its answer is applied (see `mayBlockRequests`). */
  blocking: boolean
}

/** A request whose blocking listeners were asked, until they all answered or the time is up. */
interface PendingAsk {
  token: string
  event: BlockableEvent
  /** The contexts that still owe an answer, by extension. */
  waiting: Map<string, Set<string>>
  responses: Map<string, BlockingResponse[]>
  timer: ReturnType<typeof setTimeout> | null
  /** The times the question is put again (`PILOT_RESEND_MS`), cleared with the ask. */
  resends: Array<ReturnType<typeof setTimeout>>
  resolve: (result: AskResult) => void
}

/** What the blocking listeners answered, by extension in the order of precedence (the one loaded last first), and who was too late. */
export interface AskResult {
  answers: ExtensionResponses[]
  late: string[]
}

interface Entry {
  owner: RuleOwner
  folder: string
  rulesets: Map<string, Ruleset>
  enabled: Set<string>
  /** The rules of a static ruleset the extension switched off one by one, by ruleset. */
  disabledRules: Map<string, Set<number>>
  session: RuleIndex
  dynamic: RuleIndex
  /** The listeners of each context of the extension that is alive. */
  listeners: Map<string, Listener[]>
  /** The listeners of its worker when it last stopped: a request they cover starts it again. */
  asleep: Listener[]
  /** The context those listeners were put by: the worker keeps it when it starts again, and answers a login under it. */
  asleepContext: string | null
  /** How many rules were left out, and why, for the journal. */
  refused: { malformed: number; unsupported: number; backtracking: number }
  /** The journal was told that this extension asks to block with a listener, which is not applied. */
  toldBlocking: boolean
  /** Its blocking listeners are asked (`mayBlockRequests`). */
  canBlock: boolean
  /** Its blocking listeners of onAuthRequired are asked (`mayAnswerLogins`). */
  canAnswerLogins: boolean
  /** What the journal was told of its answers that were not applied (an event and a reason), once each. */
  toldIgnored: Set<string>
  /** The rules that decided a request, the latest `NET_LIMITS.matchedRulesKept` of them (`getMatchedRules`). */
  matched: MatchedRule[]
  /** `setExtensionActionOptions({ displayActionCountAsBadgeText })`: the count of actions on a tab is the text of the toolbar button. Kept with the choices on rulesets. */
  countAsBadge: boolean
  /** What the rules did on the page each tab shows (blocked, redirected, headers changed; not what they let through): the action count. Starts again with a navigation of the tab. */
  actions: Map<number, number>
}

/** One match, as `getMatchedRules` tells it. `timeStamp` is the request's. */
interface MatchedRule {
  ruleId: number
  rulesetId: string
  tabId: number
  timeStamp: number
}

const EMPTY = new RuleIndex([])

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Which hooks a session needs for its extensions. */
export interface NetNeeds {
  /** Some extension has a rule: the requests must be judged before they leave. */
  rules: boolean
  requestHeaders: boolean
  responseHeaders: boolean
  events: ReadonlySet<WebRequestEvent>
}

export class ExtensionNet {
  /** The extension the person lets drive the proxy of this profile (shared/extension-proxy.ts): the login of its proxy is asked of it alone. */
  pilot: ProxyPilot | undefined
  /** The logins that wait for the pilot to put its listener (at the launch, it may not even be loaded yet). */
  private readonly pilotWaits = new Map<string, Array<() => void>>()
  private readonly entries = new Map<string, Entry>()
  /** What the session was last told (the key of `announce`): at first, that nothing is needed. */
  private lastNeeds = 'false:false:false:'
  /** The requests whose blocking listeners are being waited for, by token. */
  private readonly asks = new Map<string, PendingAsk>()
  private askCount = 0
  private proxyLogins = 0
  /** The requests the pilot was asked a login for, by address, proxy and tab (see `pilotRequestId`). */
  private readonly pilotAsks = new Map<string, { id: number; again: number; againAt: number; last: number }>()
  /** The proxy that refused every answer given for one request, and when the last of them was given. */
  private pilotRefusal: { server: string; at: number } | null = null
  private readonly slow = new SlowListeners()
  /** The journal was told that the asks waiting at once reached their bound (told again once it went down). */
  private toldCrowded = false

  constructor(private readonly host: ExtensionNetHost) {}

  // ---------------------------------------------------------------- the extensions of the profile ----------------------------------------------------------------

  /** An extension was loaded in the profile: its static rulesets are read, the ones it had enabled last time first. */
  add(extensionId: string, folder: string, manifest: unknown): void {
    const access = accessOf(manifest)
    const withRules = access.permissions.has('declarativeNetRequest')
    const own = `chrome-extension://${extensionId}`
    const owner: RuleOwner = {
      id: extensionId,
      canAccess: (address) => address === own || address.startsWith(`${own}/`) || hasHostAccess(access, address),
      hostAccessOnly: !withRules
    }
    const entry: Entry = {
      owner,
      folder,
      rulesets: new Map(),
      enabled: new Set(),
      disabledRules: new Map(),
      session: EMPTY,
      dynamic: EMPTY,
      listeners: new Map(),
      asleep: [],
      asleepContext: null,
      refused: { malformed: 0, unsupported: 0, backtracking: 0 },
      toldBlocking: false,
      canBlock: mayBlockRequests(manifest),
      canAnswerLogins: mayAnswerLogins(manifest),
      toldIgnored: new Set(),
      matched: [],
      countAsBadge: false,
      actions: new Map()
    }
    this.entries.set(extensionId, entry)
    if (!withRules && !access.permissions.has('declarativeNetRequestWithHostAccess')) return
    const declared = isRecord(manifest) && isRecord(manifest['declarative_net_request']) ? manifest['declarative_net_request']['rule_resources'] : undefined
    const byManifest = new Set<string>()
    for (const resource of Array.isArray(declared) ? declared.slice(0, NET_LIMITS.rulesets) : []) {
      if (!isRecord(resource) || typeof resource['id'] !== 'string' || typeof resource['path'] !== 'string' || resource['id'].startsWith('_')) continue
      const path = insideFolder(folder, resource['path'])
      if (path === null) {
        this.host.warn(`the ruleset "${resource['id']}" of ${extensionId} names a file outside its folder, so it is left out`)
        continue
      }
      entry.rulesets.set(resource['id'], { path, index: null, count: 0, loading: false })
      if (resource['enabled'] === true) byManifest.add(resource['id'])
    }
    const kept = this.kept(extensionId)
    entry.countAsBadge = kept?.countAsBadge === true
    entry.enabled = new Set([...(kept?.enabled ?? byManifest)].filter((id) => entry.rulesets.has(id)).slice(0, NET_LIMITS.enabledRulesets))
    for (const [id, rules] of Object.entries(kept?.disabledRules ?? {})) if (entry.rulesets.has(id)) entry.disabledRules.set(id, new Set(rules))
    for (const id of entry.enabled) void this.loadRuleset(extensionId, entry, id)
    this.announce()
  }

  /** An extension left the profile. Its choices stay on the disk unless it was removed for good (`forget`). The requests waiting for it go on without it. */
  remove(extensionId: string): void {
    this.slow.forget(extensionId)
    for (const pending of [...this.asks.values()]) {
      pending.responses.delete(extensionId)
      if (pending.waiting.delete(extensionId) && pending.waiting.size === 0) this.settle(pending)
    }
    if (this.entries.delete(extensionId)) this.announce()
  }

  /** An extension was uninstalled: the rulesets it had enabled are forgotten with it. */
  forget(extensionId: string): void {
    this.host.save(extensionId, undefined)
    this.remove(extensionId)
  }

  has(extensionId: string): boolean {
    return this.entries.has(extensionId)
  }

  private kept(extensionId: string): { enabled: string[]; disabledRules: Record<string, number[]>; countAsBadge: boolean } | null {
    const text = this.host.saved(extensionId)
    if (text === undefined) return null
    try {
      const value: unknown = JSON.parse(text)
      if (!isRecord(value) || !Array.isArray(value['enabled'])) throw new Error('not the expected shape')
      const disabledRules: Record<string, number[]> = {}
      if (isRecord(value['disabledRules'])) for (const [id, rules] of Object.entries(value['disabledRules'])) if (Array.isArray(rules)) disabledRules[id] = rules.filter((rule): rule is number => Number.isInteger(rule)).slice(0, NET_LIMITS.disabledRules)
      return { enabled: value['enabled'].filter((id): id is string => typeof id === 'string'), disabledRules, countAsBadge: value['countAsBadge'] === true }
    } catch (error) {
      this.host.warn(`what ${extensionId} had enabled of its rulesets cannot be read, so its manifest decides again: ${error instanceof Error ? error.message : String(error)}`)
      return null
    }
  }

  private keep(extensionId: string, entry: Entry): void {
    const disabledRules = Object.fromEntries([...entry.disabledRules].filter(([, rules]) => rules.size > 0).map(([id, rules]) => [id, [...rules]]))
    this.host.save(extensionId, JSON.stringify({ enabled: [...entry.enabled], disabledRules, ...(entry.countAsBadge ? { countAsBadge: true } : {}) }))
  }

  private async loadRuleset(extensionId: string, entry: Entry, id: string): Promise<void> {
    const ruleset = entry.rulesets.get(id)
    if (!ruleset || ruleset.loading) return
    ruleset.loading = true
    let raw: unknown
    try {
      raw = await this.host.readRuleset(ruleset.path)
    } catch (error) {
      this.host.warn(`the ruleset "${id}" of ${extensionId} cannot be read, so none of its rules is applied: ${error instanceof Error ? error.message : String(error)}`)
      raw = []
    }
    ruleset.loading = false
    const disabled = entry.disabledRules.get(id)
    const rules = this.read(entry, Array.isArray(raw) ? raw : [], NET_LIMITS.staticRules).filter((rule) => !disabled?.has(rule.id))
    ruleset.index = new RuleIndex(rules)
    ruleset.count = rules.length
    this.announce()
  }

  private read(entry: Entry, raw: readonly unknown[], max: number): NetRule[] {
    const rules: NetRule[] = []
    /** The ids of the rules whose regular expression is refused, for the journal. */
    const slow: unknown[] = []
    for (const item of raw.slice(0, max)) {
      const rule = readNetRule(item)
      if (typeof rule !== 'string') rules.push(rule)
      else {
        entry.refused[rule] += 1
        if (rule === 'backtracking') slow.push(isRecord(item) ? item['id'] : undefined)
      }
    }
    // Said where the rules are read (a static ruleset, or the copy of the dynamic and session rules), once for the lot.
    if (slow.length > 0) this.host.warn(`${slow.length} rule(s) of ${entry.owner.id} are left out: their regular expression could take forever on some addresses (a repetition inside a repetition, a look-around, a back-reference, or too many repetitions one after the other); rule ids: ${slow.slice(0, 8).join(', ')}${slow.length > 8 ? '…' : ''}`)
    return rules
  }

  // ---------------------------------------------------------------- chrome.declarativeNetRequest, the part answered here ----------------------------------------------------------------

  /** The copy of the dynamic and session rules of an extension, as Chromium holds them after a change. */
  mirror(extensionId: string, copy: unknown): void {
    const entry = this.rulesEntry(extensionId)
    if (!isRecord(copy)) throw new Error('The rules were not handed over as lists.')
    entry.refused = { malformed: 0, unsupported: 0, backtracking: 0 }
    entry.session = new RuleIndex(this.read(entry, Array.isArray(copy['session']) ? copy['session'] : [], NET_LIMITS.sessionRules))
    // Only a session rule may name tabs.
    entry.dynamic = new RuleIndex(this.read(entry, Array.isArray(copy['dynamic']) ? copy['dynamic'] : [], NET_LIMITS.dynamicRules).filter((rule) => !rule.tabIds && !rule.excludedTabIds))
    if (entry.refused.unsupported > 0) this.host.warn(`${entry.refused.unsupported} rule(s) of ${extensionId} use a condition on the headers of the answer that cannot be judged here (upgradeScheme or allowAllRequests with such a condition, or more conditions than a rule may hold): they are left out`)
    this.announce()
  }

  enabledRulesets(extensionId: string): string[] {
    return [...this.rulesEntry(extensionId).enabled]
  }

  updateEnabledRulesets(extensionId: string, options: unknown): void {
    const entry = this.rulesEntry(extensionId)
    const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [])
    const disable = isRecord(options) ? list(options['disableRulesetIds']) : []
    const enable = isRecord(options) ? list(options['enableRulesetIds']) : []
    for (const id of [...disable, ...enable]) if (!entry.rulesets.has(id)) throw new Error(`Invalid ruleset id: ${id}.`)
    const next = new Set(entry.enabled)
    for (const id of disable) next.delete(id)
    for (const id of enable) next.add(id)
    if (next.size > NET_LIMITS.enabledRulesets) throw new Error('The number of enabled static rulesets exceeds the enabled ruleset count limit.')
    entry.enabled = next
    this.keep(extensionId, entry)
    for (const id of enable) if (entry.rulesets.get(id)?.index === null) void this.loadRuleset(extensionId, entry, id)
    this.announce()
  }

  updateStaticRules(extensionId: string, options: unknown): void {
    const entry = this.rulesEntry(extensionId)
    const id = isRecord(options) ? options['rulesetId'] : undefined
    if (typeof id !== 'string' || !entry.rulesets.has(id)) throw new Error(`Invalid ruleset id: ${String(id)}.`)
    const ids = (value: unknown): number[] => (Array.isArray(value) ? value.filter((rule): rule is number => Number.isInteger(rule)) : [])
    const disabled = new Set(entry.disabledRules.get(id))
    for (const rule of ids((options as Record<string, unknown>)['disableRuleIds'])) disabled.add(rule)
    for (const rule of ids((options as Record<string, unknown>)['enableRuleIds'])) disabled.delete(rule)
    // The limit of the platform, for the whole extension: what is kept of its choices stays small.
    let others = 0
    for (const [ruleset, rules] of entry.disabledRules) if (ruleset !== id) others += rules.size
    if (others + disabled.size > NET_LIMITS.disabledRules) throw new Error('The number of disabled static rules exceeds the disabled rule count limit.')
    entry.disabledRules.set(id, disabled)
    this.keep(extensionId, entry)
    // The ruleset is read again without the rules that were switched off (or with the ones switched back on).
    const ruleset = entry.rulesets.get(id)
    if (ruleset) {
      ruleset.index = null
      if (entry.enabled.has(id)) void this.loadRuleset(extensionId, entry, id)
    }
  }

  disabledRuleIds(extensionId: string, options: unknown): number[] {
    const entry = this.rulesEntry(extensionId)
    const id = isRecord(options) ? options['rulesetId'] : undefined
    if (typeof id !== 'string' || !entry.rulesets.has(id)) throw new Error(`Invalid ruleset id: ${String(id)}.`)
    return [...(entry.disabledRules.get(id) ?? [])]
  }

  availableStaticRuleCount(extensionId: string): number {
    const entry = this.rulesEntry(extensionId)
    let used = 0
    for (const id of entry.enabled) used += entry.rulesets.get(id)?.count ?? 0
    return Math.max(0, NET_LIMITS.staticRules - used)
  }

  /** Keeps that a rule decided a request, for `getMatchedRules`: the latest ones only. */
  private recordMatch(entry: Entry, rule: NetRule, request: HookRequest): void {
    const rulesetId = entry.session.has(rule) ? '_session' : entry.dynamic.has(rule) ? '_dynamic' : ([...entry.enabled].find((id) => entry.rulesets.get(id)?.index?.has(rule)) ?? null)
    if (rulesetId === null) return
    entry.matched.push({ ruleId: rule.id, rulesetId, tabId: request.tabId, timeStamp: request.timeStamp })
    if (entry.matched.length > NET_LIMITS.matchedRulesKept) entry.matched.splice(0, entry.matched.length - NET_LIMITS.matchedRulesKept)
    // What a rule let through is not an action; anything else it did is counted for the tab it was done on.
    if (rule.kind !== 'allow' && rule.kind !== 'allowAllRequests') this.countAction(entry, request.tabId, 1)
  }

  /** Adds to the action count of a tab (`increment` may be negative, the count stays at 0 or more), and shows it when the extension asked for that. */
  private countAction(entry: Entry, tabId: number, increment: number): void {
    // A request that belongs to no tab has no button to show it on.
    if (tabId < 0) return
    const count = Math.max(0, (entry.actions.get(tabId) ?? 0) + increment)
    // Bounded: the tabs of a long session are not all kept (the oldest count goes first, as a Map keeps the order of insertion).
    entry.actions.delete(tabId)
    entry.actions.set(tabId, count)
    if (entry.actions.size > NET_LIMITS.actionCountsKept) entry.actions.delete(entry.actions.keys().next().value as number)
    if (entry.countAsBadge) this.showCount(entry, tabId, count)
  }

  /** The count as the text of the button: nothing for 0, and "999+" past 3 digits, as the badge of Chrome holds so few characters. */
  private showCount(entry: Entry, tabId: number, count: number): void {
    try {
      this.host.badge?.(entry.owner.id, tabId, count === 0 ? '' : count > 999 ? '999+' : String(count))
    } catch (error) {
      // The button keeps what it showed; the count is still kept, and the next action shows it.
      this.host.warn(`the action count of ${entry.owner.id} could not be shown on its button: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /** A tab starts a new page: what the rules did on the one before is forgotten, and the button shows it. */
  private newPage(tabId: number): void {
    if (tabId < 0) return
    for (const entry of this.entries.values()) {
      if (!entry.actions.delete(tabId)) continue
      if (entry.countAsBadge) this.showCount(entry, tabId, 0)
    }
  }

  /**
   * `chrome.declarativeNetRequest.setExtensionActionOptions(options)`: `displayActionCountAsBadgeText` shows the action count of each tab as the text of the
   * button (the choice is kept from one launch to the next, as on the platform), and `tabUpdate` adds `increment` to the count of a tab.
   */
  setActionOptions(extensionId: string, options: unknown): void {
    const entry = this.rulesEntry(extensionId)
    const fail = (): never => {
      throw new Error("Invalid value for argument 1. Property 'displayActionCountAsBadgeText' or 'tabUpdate': Expected a boolean, or an object with an integer 'tabId' and an integer 'increment'.")
    }
    if (!isRecord(options)) return fail()
    const display = options['displayActionCountAsBadgeText']
    const update = options['tabUpdate']
    if (display !== undefined && typeof display !== 'boolean') return fail()
    if (update !== undefined && (!isRecord(update) || !Number.isInteger(update['tabId']) || !Number.isInteger(update['increment']))) return fail()
    if (typeof display === 'boolean' && display !== entry.countAsBadge) {
      entry.countAsBadge = display
      this.keep(extensionId, entry)
      // The button shows the counts there are now, or sheds them.
      for (const [tabId, count] of entry.actions) this.showCount(entry, tabId, display ? count : 0)
    }
    if (isRecord(update)) this.countAction(entry, update['tabId'] as number, update['increment'] as number)
  }

  /** `chrome.declarativeNetRequest.getMatchedRules(filter)`: the rules that decided a request of the extension, oldest first; `filter.tabId` and `filter.minTimeStamp` narrow them. */
  matchedRules(extensionId: string, filter: unknown): { rulesMatchedInfo: Array<{ rule: { ruleId: number; rulesetId: string }; tabId: number; timeStamp: number }> } {
    const entry = this.rulesEntry(extensionId)
    const given = filter === undefined ? {} : filter
    const number = (value: unknown): boolean => value === undefined || (typeof value === 'number' && Number.isFinite(value))
    if (!isRecord(given) || !number(given['tabId']) || !number(given['minTimeStamp'])) throw new Error("Invalid value for argument 1. Property 'tabId' or 'minTimeStamp': Expected a number.")
    const tabId = given['tabId'] as number | undefined
    const minTimeStamp = given['minTimeStamp'] as number | undefined
    return {
      rulesMatchedInfo: entry.matched
        .filter((match) => (tabId === undefined || match.tabId === tabId) && (minTimeStamp === undefined || match.timeStamp >= minTimeStamp))
        .map((match) => ({ rule: { ruleId: match.ruleId, rulesetId: match.rulesetId }, tabId: match.tabId, timeStamp: match.timeStamp }))
    }
  }

  private rulesEntry(extensionId: string): Entry {
    const entry = this.entries.get(extensionId)
    if (!entry) throw new Error('The extension is not loaded in this profile.')
    return entry
  }

  // ---------------------------------------------------------------- chrome.webRequest: who listens ----------------------------------------------------------------

  /** A context of an extension listens to an event. `first` for the first listener of a context that has just started: what its worker held before is dropped. */
  listen(extensionId: string, context: string, event: unknown, filter: unknown, extra: unknown, first: boolean): void {
    const entry = this.rulesEntry(extensionId)
    if (typeof event !== 'string' || !EVENT_SET.has(event)) throw new Error(`chrome.webRequest has no event "${String(event)}".`)
    const urls = isRecord(filter) && Array.isArray(filter['urls']) ? filter['urls'].filter((url): url is string => typeof url === 'string').slice(0, 256) : []
    if (urls.length === 0) throw new Error("The filter of a webRequest listener needs 'urls'.")
    const types = isRecord(filter) && Array.isArray(filter['types']) ? new Set(filter['types'].filter((type): type is string => typeof type === 'string' && (NET_RESOURCE_TYPES as readonly string[]).includes(type))) : null
    const tabId = isRecord(filter) && Number.isInteger(filter['tabId']) ? (filter['tabId'] as number) : null
    const asked = Array.isArray(extra) ? extra : []
    const asksToBlock = asked.includes('blocking') || asked.includes('asyncBlocking')
    const blocking = asksToBlock && isBlockableEvent(event) && (event === 'onAuthRequired' ? entry.canAnswerLogins : entry.canBlock)
    if (asksToBlock && !blocking && !entry.toldBlocking) {
      // Once for the extension while it is loaded: its worker registers its listeners again at every start.
      entry.toldBlocking = true
      this.host.warn(
        entry.canBlock
          ? `${extensionId} put a blocking listener on chrome.webRequest.${event}, an event that takes no answer: it is told about the requests`
          : `${extensionId} put a blocking listener on chrome.webRequest.${event}: it is told about the requests, and what it answers is not applied (only a Manifest V2 extension that holds webRequestBlocking may answer${event === 'onAuthRequired' ? ', or an extension that holds webRequestAuthProvider' : ''})`
      )
    }
    if (first && context.startsWith('worker:')) entry.asleep = []
    const held = entry.listeners.get(context) ?? []
    if (held.length >= NET_LIMITS.listenersPerContext) throw new Error('Too many webRequest listeners in this context.')
    held.push({ event: event as WebRequestEvent, urls, types, tabId, requestHeaders: asked.includes('requestHeaders'), responseHeaders: asked.includes('responseHeaders'), requestBody: asked.includes('requestBody'), blocking })
    entry.listeners.set(context, held)
    this.announce()
    if (blocking && event === 'onAuthRequired') {
      for (const wake of this.pilotWaits.get(extensionId)?.splice(0) ?? []) wake()
      this.host.loginListener?.(extensionId)
    }
  }

  /** Whether an extension has a listener that answers logins, its worker running or stopped. */
  listensForLogins(extensionId: string): boolean {
    const entry = this.entries.get(extensionId)
    if (!entry) return false
    return [...entry.listeners.values(), entry.asleep].some((held) => held.some((listener) => listener.event === 'onAuthRequired' && listener.blocking))
  }

  /** A context ended. The listeners of a worker are kept aside: the next request they cover starts the worker again, which registers them anew. A request waiting for its answer no longer does. */
  contextGone(context: string): void {
    for (const pending of [...this.asks.values()]) {
      for (const [extensionId, waiting] of pending.waiting) if (waiting.delete(context) && waiting.size === 0) pending.waiting.delete(extensionId)
      if (pending.waiting.size === 0) this.settle(pending)
    }
    let changed = false
    for (const entry of this.entries.values()) {
      const held = entry.listeners.get(context)
      if (!held) continue
      entry.listeners.delete(context)
      if (context.startsWith('worker:')) {
        entry.asleep = held
        entry.asleepContext = context
      }
      changed = true
    }
    if (changed) this.announce()
  }

  // ---------------------------------------------------------------- what the session needs ----------------------------------------------------------------

  private *indexes(entry: Entry): Iterable<RuleIndex> {
    if (entry.session.size > 0) yield entry.session
    if (entry.dynamic.size > 0) yield entry.dynamic
    for (const id of entry.enabled) {
      const index = entry.rulesets.get(id)?.index
      if (index && index.size > 0) yield index
    }
  }

  needs(): NetNeeds {
    let rules = false
    let requestHeaders = false
    let responseHeaders = false
    const events = new Set<WebRequestEvent>()
    for (const entry of this.entries.values()) {
      for (const index of this.indexes(entry)) {
        rules = true
        requestHeaders ||= index.requestHeaders
        responseHeaders ||= index.responseHeaders
      }
      for (const held of entry.listeners.values()) for (const listener of held) events.add(listener.event)
      for (const listener of entry.asleep) events.add(listener.event)
    }
    return { rules, requestHeaders, responseHeaders, events }
  }

  private announce(): void {
    const needs = this.needs()
    const key = `${needs.rules}:${needs.requestHeaders}:${needs.responseHeaders}:${[...needs.events].sort().join(',')}`
    if (key === this.lastNeeds) return
    this.lastNeeds = key
    this.host.changed()
  }

  // ---------------------------------------------------------------- a request ----------------------------------------------------------------

  /** Whether the rules and the listeners of this extension see the request at all: never one of another extension. */
  private sees(entry: Entry, request: PreparedRequest): boolean {
    if (request.initiator?.startsWith('chrome-extension://') && !request.initiator.startsWith(`chrome-extension://${entry.owner.id}`)) return false
    return true
  }

  private covering(entry: Entry, request: PreparedRequest): NetRule[] {
    const found: NetRule[] = []
    const givenUp = this.givenUpFor(entry)
    for (const index of this.indexes(entry)) found.push(...index.covering(request, givenUp))
    return found
  }

  /** Tells the host of a rule of this extension its budget kept from a request. A host that fails costs the line, never the request. */
  private givenUpFor(entry: Entry): RuleGivenUpListener {
    return (rule, why, addressLength) => {
      try {
        this.host.ruleGivenUp(entry.owner.id, rule.id, why, addressLength, rule.regexUrlMax ?? REGEX_URL_MAX)
      } catch (error) {
        this.host.warn(`the journal of ${entry.owner.id} could not be told that its rule ${rule.id} was given up: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  /** The highest priority of the allowAllRequests rules of an extension that cover a document the request sits in. */
  private framePriority(entry: Entry, request: HookRequest): number {
    let priority = 0
    const givenUp = this.givenUpFor(entry)
    for (const index of this.indexes(entry)) {
      if (index.frameRules.length === 0) continue
      request.documents.forEach((document, position) => {
        const above = request.documents[position + 1]
        const asked = prepareRequest({ url: document.url, method: 'get', type: document.top ? 'main_frame' : 'sub_frame', initiator: above?.url ?? null, tabId: request.tabId }, this.host.siteOf)
        if (!asked) return
        for (const rule of index.frameRules) if (rule.priority > priority && ruleCovers(rule, asked, givenUp)) priority = rule.priority
      })
    }
    return priority
  }

  /** `answer`: the headers of the answer, when they are known (the rules with a condition on them are then judged too). */
  private prepared(request: HookRequest, answer?: Record<string, string | string[]>): PreparedRequest | null {
    const prepared = prepareRequest(answer ? { ...request, answer } : request, this.host.siteOf)
    // The rules are about the web: a request for anything else is none of theirs.
    return prepared && (prepared.web || /^wss?:/.test(prepared.lower)) ? prepared : null
  }

  /** What the rules of the extensions make of a request before it leaves. */
  beforeRequest(request: HookRequest): Outcome {
    const prepared = this.prepared(request)
    if (!prepared) return { action: 'none' }
    // The navigation of a tab starts a new page: the count of what the rules did on the one before is over.
    if (request.type === 'main_frame') this.newPage(request.tabId)
    const outcomes: Outcome[] = []
    for (const entry of this.entries.values()) {
      if (!this.sees(entry, prepared)) continue
      const covering = this.covering(entry, prepared)
      const frame = this.framePriority(entry, request)
      if (covering.length === 0 && frame === 0) continue
      const judged = judge(entry.owner, covering, prepared, frame)
      if (judged.rule) this.recordMatch(entry, judged.rule, request)
      outcomes.push(judged.outcome)
    }
    return combineOutcomes(outcomes)
  }

  /**
   * What the rules with a condition on the headers of the answer make of an answer whose headers are known: block it, send it elsewhere, or nothing. Only a rule
   * of that kind decides here: the others were judged before the request left, and a request they stopped never got an answer. Such a rule that lets the answer
   * through (allow) stands against a weaker one of its kind, and its priority holds the header rules back (`headers`).
   */
  afterHeaders(request: HookRequest, headers: Record<string, string | string[]>): Outcome {
    const prepared = this.prepared(request, headers)
    if (!prepared) return { action: 'none' }
    const outcomes: Outcome[] = []
    for (const entry of this.entries.values()) {
      if (!this.sees(entry, prepared)) continue
      const covering = this.covering(entry, prepared)
      if (!covering.some((rule) => rule.answer !== undefined)) continue
      const judged = judge(entry.owner, covering, prepared, this.framePriority(entry, request))
      if (!judged.rule || judged.rule.answer === undefined) continue
      // An answer of the web cannot be sent to the files of an extension (Chromium finds such a 302 unsafe), the same as for a listener of onHeadersReceived.
      if (judged.outcome.action === 'redirect' && !/^https?:|^wss?:/i.test(judged.outcome.url)) {
        const told = `answer:${judged.rule.id}`
        if (!entry.toldIgnored.has(told)) {
          entry.toldIgnored.add(told)
          this.host.warn(`the rule ${judged.rule.id} of ${entry.owner.id} redirects an answer, once its headers are known, to the files of the extension: that is not applied, the answer goes through`)
        }
        continue
      }
      this.recordMatch(entry, judged.rule, request)
      outcomes.push(judged.outcome)
    }
    return combineOutcomes(outcomes)
  }

  /** The headers of a request or of an answer once the header rules of the extensions have spoken; the same object when none did. */
  headers<T extends Record<string, string | string[]>>(request: HookRequest, headers: T, side: 'request' | 'response'): T {
    // The rules with a condition on the answer speak for its headers once they are known, and for nothing before.
    const prepared = this.prepared(request, side === 'response' ? headers : undefined)
    if (!prepared) return headers
    const field = side === 'request' ? 'requestHeaders' : 'responseHeaders'
    const changes: HeaderChanges[] = []
    // The extension loaded last speaks first.
    for (const entry of [...this.entries.values()].reverse()) {
      if (!this.sees(entry, prepared)) continue
      const covering = this.covering(entry, prepared)
      if (!covering.some((rule) => rule[field] !== undefined)) continue
      const { allowPriority } = judge(entry.owner, covering, prepared, this.framePriority(entry, request))
      for (const rule of headerRules(entry.owner, covering, prepared, allowPriority, field)) {
        this.recordMatch(entry, rule, request)
        changes.push({ ownerId: entry.owner.id, ops: rule[field] ?? [] })
      }
    }
    return changes.length === 0 ? headers : applyHeaderChanges(headers, changes, side)
  }

  // ---------------------------------------------------------------- chrome.webRequest: what happened to a request ----------------------------------------------------------------

  /** Tells the extensions that listen to `event` about a request they may see: one they have host access to, and that is not another extension's. */
  heard(event: WebRequestEvent, request: HookRequest, extras: EventExtras = {}): void {
    void this.dispatch(event, request, extras, false)
  }

  /**
   * Tells the extensions that listen to `event` about a request, and asks the contexts whose blocking listeners cover it (`ask`). Answers null when
   * nobody was asked, so that a request no blocking listener covers is never held back; otherwise a promise that settles once each context asked
   * has answered, or after `BLOCKING_WAIT_MS` without the late ones. Never rejects.
   */
  private dispatch(event: WebRequestEvent, request: HookRequest, extras: EventExtras, ask: boolean, only?: string, resend = false): Promise<AskResult> | null {
    let prepared: PreparedRequest | null | undefined
    let pending: PendingAsk | null = null
    const now = Date.now()
    const sends: Array<{ extensionId: string; send: () => void; again?: () => void }> = []
    for (const [extensionId, entry] of this.entries) {
      if (only !== undefined && extensionId !== only) continue
      const asleep = entry.asleep.filter((listener) => listener.event === event)
      let any = asleep.length > 0
      for (const held of entry.listeners.values()) any ||= held.some((listener) => listener.event === event)
      if (!any) continue
      prepared ??= prepareRequest(request, this.host.siteOf)
      if (!prepared || !this.sees(entry, prepared) || !entry.owner.canAccess(request.url)) continue
      // Who asks must be within reach too, as on the extension platform: a request of a page the extension cannot read is not its business.
      if (request.type !== 'main_frame' && request.initiator !== null && !entry.owner.canAccess(request.initiator)) continue
      const covers = (listener: Listener): boolean =>
        (listener.tabId === null || listener.tabId === request.tabId) && (listener.types === null || listener.types.has(request.type)) && listener.urls.some((pattern) => pattern === '<all_urls>' || matchPattern(pattern, request.url))
      const told: Listener[] = []
      const contexts = new Set<string>()
      const blocking = new Set<string>()
      for (const [context, held] of entry.listeners) {
        for (const listener of held) {
          if (listener.event !== event || !covers(listener)) continue
          told.push(listener)
          contexts.add(context)
          if (listener.blocking) blocking.add(context)
        }
      }
      const wake = told.length === 0 && asleep.some(covers)
      if (told.length === 0 && !wake) continue
      // A stopped worker cannot be asked about a request, which would wait for its start; a login waits anyway, and is asked of it.
      if (wake && event === 'onAuthRequired' && entry.asleepContext !== null && asleep.some((listener) => listener.blocking && covers(listener))) blocking.add(entry.asleepContext)
      let token: string | undefined
      if (ask && blocking.size > 0 && isBlockableEvent(event)) {
        if (!this.slow.waits(extensionId, now)) {
          // Late too often: told, not waited for (the journal said so when the pause began).
        } else if (pending === null && this.asks.size >= PENDING_ASKS_MAX) {
          if (!this.toldCrowded) {
            this.toldCrowded = true
            this.host.warn(`${PENDING_ASKS_MAX} requests are already waiting for blocking listeners in this profile: the next ones are told to the extensions without waiting for their answers`)
          }
        } else {
          pending ??= this.openAsk(event)
          pending.waiting.set(extensionId, blocking)
          token = pending.token
        }
      }
      const all = wake ? asleep : told
      const details = eventDetails(event, request, extras, all.some((listener) => listener.requestHeaders), all.some((listener) => listener.responseHeaders), all.some((listener) => listener.requestBody))
      const to = [...contexts]
      const again = resend && token !== undefined ? () => this.putAgain(token, extensionId, event, details, wake) : undefined
      sends.push({ extensionId, send: () => this.host.send(extensionId, event, details, wake, to, token), ...(again ? { again } : {}) })
    }
    // Every context is told only once the ask is complete: an answer that came back at once finds every extension it waits for.
    const result = pending ? this.arm(pending) : null
    for (const { extensionId, send, again } of sends) {
      if (again && pending) for (let time = 1; time <= PILOT_RESENDS; time++) pending.resends.push(setTimeout(again, time * PILOT_RESEND_MS))
      try {
        send()
      } catch (error) {
        // An extension that could not be told cannot answer: the request does not wait for it, and the others are told all the same.
        this.host.warn(`cannot tell ${extensionId} about a request (chrome.webRequest.${event}): ${error instanceof Error ? error.message : String(error)}`)
        if (pending?.waiting.delete(extensionId) && pending.waiting.size === 0) this.settle(pending)
      }
    }
    return result
  }

  /** The question is still unanswered: it goes again to the contexts that owe the answer (the first can be lost on a worker that is starting). */
  private putAgain(token: string, extensionId: string, event: WebRequestEvent, details: Record<string, unknown>, wake: boolean): void {
    const waiting = this.asks.get(token)?.waiting.get(extensionId)
    if (!waiting || waiting.size === 0) return
    try {
      this.host.send(extensionId, event, details, wake, [...waiting], token)
    } catch (error) {
      this.host.warn(`cannot put the question of chrome.webRequest.${event} to ${extensionId} again: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  private openAsk(event: BlockableEvent): PendingAsk {
    const pending: PendingAsk = { token: `${++this.askCount}`, event, waiting: new Map(), responses: new Map(), timer: null, resends: [], resolve: () => undefined }
    this.asks.set(pending.token, pending)
    return pending
  }

  private arm(pending: PendingAsk): Promise<AskResult> {
    return new Promise<AskResult>((resolve) => {
      pending.resolve = resolve
      pending.timer = setTimeout(() => this.expire(pending), waitFor(pending.event))
    })
  }

  /** The time is up: the request goes on without the answers still missing, and the journal says whose. */
  private expire(pending: PendingAsk): void {
    if (this.asks.get(pending.token) !== pending) return
    const now = Date.now()
    for (const extensionId of pending.waiting.keys()) {
      const paused = this.slow.late(extensionId, now) === 'paused'
      this.host.warn(
        paused
          ? `${extensionId} did not answer chrome.webRequest.${pending.event} within ${waitFor(pending.event)} ms ${SLOW_STRIKES} times in a row: its blocking listeners are told without being waited for during ${SLOW_PAUSE_MS / 1000} s`
          : `${extensionId} did not answer chrome.webRequest.${pending.event} within ${waitFor(pending.event)} ms: the request went on without its answer`
      )
    }
    this.settle(pending)
  }

  private settle(pending: PendingAsk): void {
    if (this.asks.get(pending.token) !== pending) return
    this.asks.delete(pending.token)
    if (this.asks.size < PENDING_ASKS_MAX / 2) this.toldCrowded = false
    if (pending.timer !== null) clearTimeout(pending.timer)
    for (const resend of pending.resends) clearTimeout(resend)
    const late = [...pending.waiting.keys()]
    // The order of precedence: the extension loaded last speaks first.
    const answers = [...this.entries.keys()].reverse().flatMap((extensionId) => {
      const responses = pending.responses.get(extensionId)
      return responses && responses.length > 0 ? [{ extensionId, responses }] : []
    })
    pending.resolve({ answers, late })
  }

  /**
   * A context answers a request it was asked about (`token`): the answers of its blocking listeners, one each. Only a context asked, of the
   * extension asked, about a request still waiting is heard; anything else (late, unasked, of another profile) changes nothing.
   */
  answer(extensionId: string, context: string, token: unknown, raw: unknown): void {
    const pending = typeof token === 'string' ? this.asks.get(token) : undefined
    const waiting = pending?.waiting.get(extensionId)
    if (!pending || !waiting?.delete(context)) return
    this.slow.answered(extensionId)
    const responses = pending.responses.get(extensionId) ?? []
    const list = Array.isArray(raw) ? raw.slice(0, RESPONSES_MAX) : []
    let refused = Array.isArray(raw) ? 0 : 1
    for (const item of list) {
      const read = readBlockingResponse(pending.event, item)
      if (read === null) refused += 1
      else responses.push(read)
    }
    if (refused > 0) this.tellIgnored(extensionId, pending.event, 'malformed')
    pending.responses.set(extensionId, responses)
    if (waiting.size === 0) pending.waiting.delete(extensionId)
    if (pending.waiting.size === 0) this.settle(pending)
  }

  /** The journal is told, once per extension, event and reason while the extension is loaded, that an answer of its listeners was not applied. */
  private tellIgnored(extensionId: string, event: BlockableEvent, why: Ignored['why'] | 'malformed'): void {
    const entry = this.entries.get(extensionId)
    const key = `${event}:${why}`
    if (!entry || entry.toldIgnored.has(key)) return
    entry.toldIgnored.add(key)
    const reasons: Record<Ignored['why'] | 'malformed', string> = {
      malformed: 'it is not of the shape the platform documents',
      target: 'it redirects to an address a listener may not send a request to (only the web, and the files of the extension from onBeforeRequest)',
      'redirect-conflict': 'an extension loaded after it redirects the same request elsewhere',
      'header-conflict': 'it changes a header that a declarative rule or an extension loaded after it already changed',
      'forbidden-header': 'it changes a header the browser owns (its length, its connection, Location…), which stays as it was',
      'credentials-conflict': 'an extension loaded after it gives other credentials'
    }
    this.host.warn(`an answer of ${extensionId} to chrome.webRequest.${event} is not applied: ${reasons[why]}`)
  }

  private noteIgnored(event: BlockableEvent, ignored: readonly Ignored[]): void {
    for (const { extensionId, why } of ignored) this.tellIgnored(extensionId, event, why)
  }

  /** onBeforeRequest with its blocking listeners: null when none covers the request (it was told to the others), else what they make of it. */
  blockBeforeRequest(request: HookRequest): Promise<RequestVerdict> | null {
    return this.dispatch('onBeforeRequest', request, {}, true)?.then((result) => {
      const verdict = mergeBeforeRequest(result.answers, request.url)
      this.noteIgnored('onBeforeRequest', verdict.ignored)
      return verdict
    }) ?? null
  }

  /** onBeforeSendHeaders: `told` the headers as the page sent them (what the listeners are told), `base` once the declarative rules have spoken. */
  blockRequestHeaders(request: HookRequest, told: Record<string, string>, base: Record<string, string>): Promise<RequestHeadersVerdict> | null {
    return this.dispatch('onBeforeSendHeaders', request, { requestHeaders: told }, true)?.then((result) => {
      const verdict = mergeRequestHeaders(result.answers, told, base)
      this.noteIgnored('onBeforeSendHeaders', verdict.ignored)
      return verdict
    }) ?? null
  }

  /** onHeadersReceived: `extras.responseHeaders` as the server sent them, `base` once the declarative rules have spoken. */
  blockResponseHeaders(request: HookRequest, extras: EventExtras & { responseHeaders: Record<string, string[]> }, base: Record<string, string[]>): Promise<ResponseHeadersVerdict> | null {
    return this.dispatch('onHeadersReceived', request, extras, true)?.then((result) => {
      const verdict = mergeResponseHeaders(result.answers, extras.responseHeaders, base, request.url)
      this.noteIgnored('onHeadersReceived', verdict.ignored)
      return verdict
    }) ?? null
  }

  /** onAuthRequired, from the answer of a server that asks for a login: the cancel or the credentials of the listeners, null when they gave neither. */
  blockAuth(request: HookRequest, extras: EventExtras, only?: string, resend = false): Promise<AuthAnswer | null> | null {
    return this.dispatch('onAuthRequired', request, extras, true, only, resend)?.then((result) => {
      const { answer, ignored } = mergeAuth(result.answers)
      this.noteIgnored('onAuthRequired', ignored)
      return answer
    }) ?? null
  }

  /**
   * onAuthRequired for the proxy of a request of a page. The 407 of a tunnel never reaches the hooks of the requests, so the listeners are asked
   * from the question of the browser itself, which names neither the method nor the kind of the request. Null when nobody was asked.
   */
  proxyLogin(login: ProxyLogin): Promise<AuthAnswer | null> | null {
    const origin = URL.canParse(login.pageUrl) ? new URL(login.pageUrl).origin : null
    const type: NetResourceType = login.isRequestForNavigation ? 'main_frame' : 'other'
    const request: HookRequest = {
      // Not a number of the hooks: theirs are positive.
      id: -++this.proxyLogins,
      url: login.url,
      method: 'GET',
      type,
      initiator: type === 'main_frame' || origin === 'null' ? null : origin,
      tabId: login.tabId,
      documents: [],
      frameId: type === 'main_frame' ? 0 : -1,
      parentFrameId: -1,
      timeStamp: Date.now()
    }
    const extras: EventExtras = { statusCode: 407, challenge: { isProxy: true, scheme: login.scheme.toLowerCase(), realm: login.realm, challenger: { host: login.host, port: login.port } }, ...(login.responseHeaders ? { responseHeaders: login.responseHeaders } : {}) }
    const pilot = this.pilot
    if (!pilot || !isPilotChallenge(pilot, login.host, login.port)) return login.again ? null : this.blockAuth(request, extras)
    // The proxy a VPN extension set: its login is that extension's, and no other is told of it. One that is not loaded yet is waited for.
    const entry = this.entries.get(pilot.id)
    if (entry && !entry.canAnswerLogins) return null
    const id = this.pilotRequestId(login, request.id)
    if (id === null) return null
    request.id = id
    if (this.listensForLogins(pilot.id)) return this.blockAuth(request, extras, pilot.id, true)
    return this.listenerOf(pilot.id).then((listens) => (listens ? this.blockAuth(request, extras, pilot.id, true) : null))
  }

  /**
   * The `requestId` the pilot is told for this question: `fresh` for a first 407, the one of the first question for the next ones, null once it was
   * asked again `PILOT_ASKS_AGAIN` times (a wrong password given at every question loops). Two requests to one address cannot be told apart: they
   * share the count, so that the bound holds for both. Once a request spent its count and was still refused, the password is known wrong: no
   * other request of this proxy is asked again while that count lives (each would else try it `PILOT_ASKS_AGAIN` times more). Their first
   * question is still asked, so a corrected password is taken at once.
   */
  private pilotRequestId(login: ProxyLogin, fresh: number): number | null {
    const now = Date.now()
    for (const [key, asked] of this.pilotAsks) if (now - asked.last > PILOT_SAME_REQUEST_MS) this.pilotAsks.delete(key)
    const key = JSON.stringify([login.url, login.host, login.port, login.tabId])
    const asked = this.pilotAsks.get(key)
    // Any question keeps the entry: a later 407 of the same request must find its `requestId`.
    if (asked) asked.last = now
    if (!login.again) {
      // A first question does not renew the time of the count: an address asked over and over would else never be asked again once it is spent.
      const again = asked && now - asked.againAt <= PILOT_SAME_REQUEST_MS ? asked.again : 0
      this.pilotAsks.set(key, { id: fresh, again, againAt: asked?.againAt ?? 0, last: now })
      return fresh
    }
    const server = `${login.host}:${login.port}`
    if (asked && asked.again >= PILOT_ASKS_AGAIN) {
      this.pilotRefusal = { server, at: asked.againAt }
      return null
    }
    if (this.pilotRefusal?.server === server && now - this.pilotRefusal.at <= PILOT_SAME_REQUEST_MS) return null
    const id = asked?.id ?? fresh
    this.pilotAsks.set(key, { id, again: (asked?.again ?? 0) + 1, againAt: now, last: now })
    return id
  }

  /** Resolves true once the extension puts its listener of the logins, false if it has not within `PILOT_LOGIN_WAIT_MS`. */
  private listenerOf(extensionId: string): Promise<boolean> {
    return new Promise((resolve) => {
      const waiting = this.pilotWaits.get(extensionId) ?? []
      this.pilotWaits.set(extensionId, waiting)
      const wake = (): void => {
        clearTimeout(timer)
        resolve(true)
      }
      const timer = setTimeout(() => {
        const at = waiting.indexOf(wake)
        if (at !== -1) waiting.splice(at, 1)
        this.host.warn(`${extensionId} drives the proxy and put no listener of chrome.webRequest.onAuthRequired within ${PILOT_LOGIN_WAIT_MS} ms`)
        resolve(false)
      }, PILOT_LOGIN_WAIT_MS)
      waiting.push(wake)
    })
  }
}

const waitFor = (event: BlockableEvent): number => (event === 'onAuthRequired' ? AUTH_WAIT_MS : BLOCKING_WAIT_MS)

/** The path of a file an extension names inside its folder, or null when the name leads out of it. */
export function insideFolder(folder: string, name: string): string | null {
  const parts = name.split(/[\\/]+/).filter((part) => part !== '' && part !== '.')
  if (parts.length === 0 || parts.includes('..') || name.includes('\0')) return null
  return `${folder.replace(/\/+$/, '')}/${parts.join('/')}`
}

const headerList = (headers: Record<string, string | string[]> | undefined): Array<{ name: string; value: string }> => {
  const list: Array<{ name: string; value: string }> = []
  for (const [name, value] of Object.entries(headers ?? {})) for (const item of Array.isArray(value) ? value : [value]) list.push({ name, value: String(item) })
  return list
}

const headerOf = (headers: Record<string, string | string[]> | undefined, wanted: string): string | null => {
  for (const [name, value] of Object.entries(headers ?? {})) if (name.toLowerCase() === wanted) return Array.isArray(value) ? (value[0] ?? null) : value
  return null
}

/** Whether an answer asks the browser for a login: what chrome.webRequest.onAuthRequired is about. */
export function authChallenge(statusCode: number | undefined, responseHeaders: Record<string, string | string[]> | undefined, url: string): AuthChallenge | null {
  if (statusCode !== 401 && statusCode !== 407) return null
  const isProxy = statusCode === 407
  const asked = headerOf(responseHeaders, isProxy ? 'proxy-authenticate' : 'www-authenticate')
  if (asked === null || !URL.canParse(url)) return null
  const scheme = (asked.trim().split(/\s+/)[0] ?? '').toLowerCase()
  // Only the schemes the browser answers itself (it asks the user, or the system): a site's own scheme, like "Bearer", asks the browser nothing.
  if (!['basic', 'digest', 'ntlm', 'negotiate'].includes(scheme)) return null
  const realm = /realm="([^"]*)"/i.exec(asked)?.[1]
  const target = new URL(url)
  return { isProxy, scheme, ...(realm !== undefined ? { realm } : {}), challenger: { host: target.hostname, port: Number(target.port) || (target.protocol === 'https:' || target.protocol === 'wss:' ? 443 : 80) } }
}

/** The details an extension receives for an event, in the shape of the extension platform. */
export function eventDetails(event: WebRequestEvent, request: HookRequest, extras: EventExtras, withRequestHeaders: boolean, withResponseHeaders: boolean, withRequestBody = false): Record<string, unknown> {
  const details: Record<string, unknown> = {
    requestId: String(request.id),
    url: request.url,
    method: request.method,
    frameId: request.frameId,
    parentFrameId: request.parentFrameId,
    tabId: request.tabId,
    type: request.type satisfies NetResourceType,
    timeStamp: request.timeStamp,
    ...(request.initiator !== null ? { initiator: request.initiator } : {})
  }
  if (withRequestHeaders && extras.requestHeaders && (event === 'onBeforeSendHeaders' || event === 'onSendHeaders')) details['requestHeaders'] = headerList(extras.requestHeaders)
  if (withRequestBody && event === 'onBeforeRequest') {
    const body = requestBodyOf(request.upload)
    if (body) details['requestBody'] = body
  }
  if (extras.statusCode !== undefined) details['statusCode'] = extras.statusCode
  if (extras.statusLine !== undefined) details['statusLine'] = extras.statusLine
  if (withResponseHeaders && extras.responseHeaders) details['responseHeaders'] = headerList(extras.responseHeaders)
  if (extras.ip !== undefined) details['ip'] = extras.ip
  if (extras.fromCache !== undefined) details['fromCache'] = extras.fromCache
  if (extras.redirectUrl !== undefined) details['redirectUrl'] = extras.redirectUrl
  if (extras.error !== undefined) details['error'] = extras.error
  if (event === 'onAuthRequired') Object.assign(details, extras.challenge ?? authChallenge(extras.statusCode, extras.responseHeaders, request.url) ?? {})
  return details
}
