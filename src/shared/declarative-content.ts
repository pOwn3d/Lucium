// chrome.declarativeContent, `ShowAction` only: rules that say on which pages the button of an extension is active. Pure: what an extension hands
// over is read and bounded here, and a page's address is judged here. The extension is told nothing of the outcome (`action.isEnabled` does not
// count the rules, as on the platform).
//
// `css` is judged on what the watch of the page found (shared/declarative-content-watch.ts): the condition holds when the address matches and each of
// its selectors finds a displayed element. `isBookmarked` is not judged (it would mean reading the favourites): a condition that holds it is judged
// by the rest, so the button can only be active on more pages than on the platform for it, never on fewer.

import { regexHazard, regexTextLimit } from './regex-guard'

export const SHOW_RULES_MAX = 100
export const SHOW_CONDITIONS_MAX = 100
/** The most selectors one page is watched for, whatever the number of rules: past it, a condition that needs another one does not hold. */
export const SHOW_SELECTORS_MAX = 200
const TEXT_MAX = 2048
const KEPT_MAX = 64 * 1024

const SHOWING = new Set(['declarativeContent.ShowAction', 'declarativeContent.ShowPageAction'])
const TEXT_KEYS = ['hostContains', 'hostEquals', 'hostPrefix', 'hostSuffix', 'pathContains', 'pathEquals', 'pathPrefix', 'pathSuffix', 'queryContains', 'queryEquals', 'queryPrefix', 'querySuffix', 'urlContains', 'urlEquals', 'urlPrefix', 'urlSuffix', 'urlMatches', 'originAndPathMatches'] as const
type TextKey = (typeof TEXT_KEYS)[number]

export type UrlFilter = { [key in TextKey]?: string } & { schemes?: string[]; ports?: Array<number | [number, number]> }

export interface ShowCondition {
  instanceType: 'declarativeContent.PageStateMatcher'
  pageUrl?: UrlFilter
  css?: string[]
  isBookmarked?: boolean
}

export interface ShowRule {
  id: string
  priority: number
  conditions: ShowCondition[]
  actions: Array<{ instanceType: string }>
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= TEXT_MAX
const isPort = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 65535

function readFilter(value: unknown): UrlFilter {
  if (!isRecord(value)) throw new Error('pageUrl must be an object.')
  const filter: UrlFilter = {}
  for (const [key, wanted] of Object.entries(value)) {
    if (key === 'schemes') {
      if (!Array.isArray(wanted) || wanted.length > 20 || !wanted.every(isText)) throw new Error('schemes must be a short list of strings.')
      filter.schemes = [...wanted]
    } else if (key === 'ports') {
      const range = (port: unknown): boolean => isPort(port) || (Array.isArray(port) && port.length === 2 && port.every(isPort))
      if (!Array.isArray(wanted) || wanted.length > 100 || !wanted.every(range)) throw new Error('ports must be a list of numbers or of pairs.')
      filter.ports = wanted as Array<number | [number, number]>
    } else if ((TEXT_KEYS as readonly string[]).includes(key)) {
      if (!isText(wanted)) throw new Error(`${key} must be a string of at most ${TEXT_MAX} characters.`)
      if (key === 'urlMatches' || key === 'originAndPathMatches') {
        // Written for RE2, run by the engine of JavaScript: one that could hold the main process on an address is refused.
        if (regexHazard(wanted) !== null || regexTextLimit(wanted, 4096) < 64) throw new Error(`Lucium does not run this regular expression: ${key}.`)
        new RegExp(wanted)
      }
      filter[key as TextKey] = wanted
    } else throw new Error(`Unknown UrlFilter property: ${key}.`)
  }
  return filter
}

/**
 * Whether a selector is a compound one (no combinator, no list): the only kind the platform takes in a condition. It bounds what a page is asked for
 * each time it changes. Brackets, parentheses, quotes and escapes are stepped over, not read.
 */
export function isCompoundSelector(selector: string): boolean {
  const text = selector.trim()
  let depth = 0
  let quote = ''
  for (let at = 0; at < text.length; at++) {
    const char = text[at]!
    if (char === '\\') {
      // An escape is one character, or up to six hexadecimal digits and the space that ends them.
      const hex = /^[0-9a-f]{1,6}\s?/i.exec(text.slice(at + 1))
      at += hex ? hex[0].length : 1
    } else if (quote) {
      if (char === quote) quote = ''
    } else if (char === '"' || char === "'") quote = char
    else if (char === '(' || char === '[') depth++
    else if (char === ')' || char === ']') depth--
    else if (depth === 0 && /[\s>+~,]/.test(char)) return false
  }
  return text !== '' && depth === 0 && quote === ''
}

function readCondition(value: unknown, added: boolean): ShowCondition {
  if (!isRecord(value) || value['instanceType'] !== 'declarativeContent.PageStateMatcher') throw new Error('A condition must be a PageStateMatcher.')
  const { css, isBookmarked, pageUrl } = value
  if (css !== undefined && (!Array.isArray(css) || css.length > 100 || !css.every(isText))) throw new Error('css must be a list of selectors.')
  if (added && Array.isArray(css) && !css.every((selector) => isCompoundSelector(selector as string))) throw new Error('Element selectors must be compound selectors.')
  if (isBookmarked !== undefined && typeof isBookmarked !== 'boolean') throw new Error('isBookmarked must be a boolean.')
  return {
    instanceType: 'declarativeContent.PageStateMatcher',
    ...(pageUrl !== undefined ? { pageUrl: readFilter(pageUrl) } : {}),
    ...(css !== undefined ? { css: [...(css as string[])] } : {}),
    ...(isBookmarked !== undefined ? { isBookmarked } : {})
  }
}

function readRule(value: unknown, newId: () => string, added: boolean): ShowRule {
  if (!isRecord(value) || !Array.isArray(value['actions']) || !Array.isArray(value['conditions'])) throw new Error('A rule has conditions and actions.')
  if (!value['actions'].every((action) => isRecord(action) && typeof action['instanceType'] === 'string' && SHOWING.has(action['instanceType']))) {
    throw new Error('Lucium only takes rules that show the action: it puts no script in a page and changes no icon from a rule.')
  }
  if (value['conditions'].length > SHOW_CONDITIONS_MAX) throw new Error(`A rule has at most ${SHOW_CONDITIONS_MAX} conditions.`)
  const { id, priority } = value
  return {
    id: isText(id) ? id : newId(),
    priority: typeof priority === 'number' ? priority : 100,
    conditions: value['conditions'].map((condition) => readCondition(condition, added)),
    actions: value['actions'].map((action) => ({ instanceType: (action as { instanceType: string }).instanceType }))
  }
}

/** `addRules`: the rules held once the new ones are in (a rule of the same id is replaced), and the new ones as they are kept. Throws, taking none. */
export function addShowRules(held: readonly ShowRule[], added: unknown, fromExtension = true): { rules: ShowRule[]; taken: ShowRule[] } {
  if (!Array.isArray(added)) throw new Error('The rules must be a list.')
  let serial = 0
  const used = new Set(held.map((rule) => rule.id))
  const newId = (): string => {
    do serial++
    while (used.has(`_${serial}_`))
    return `_${serial}_`
  }
  const taken = added.slice(0, SHOW_RULES_MAX + 1).map((rule) => readRule(rule, newId, fromExtension))
  const rules = [...held.filter((rule) => !taken.some((next) => next.id === rule.id)), ...taken]
  if (rules.length > SHOW_RULES_MAX || JSON.stringify(rules).length > KEPT_MAX) throw new Error('Too many rules.')
  return { rules, taken }
}

export const removeShowRules = (held: readonly ShowRule[], ids: unknown): ShowRule[] => (Array.isArray(ids) ? held.filter((rule) => !ids.includes(rule.id)) : [])

/** What was kept on disk, read back; an unreadable text gives no rule, so the button stays as without rules. */
export function readKeptShowRules(text: string | undefined, warn: (message: string) => void): ShowRule[] {
  if (text === undefined) return []
  try {
    // Rules kept by a version that did not judge `css` may hold any selector: one that cannot be read finds nothing, the other rules stay.
    return addShowRules([], JSON.parse(text), false).rules
  } catch (error) {
    warn(`[extensions] the declarativeContent rules kept could not be read: ${error instanceof Error ? error.message : String(error)}`)
    return []
  }
}

const portOf = (url: URL): number => (url.port !== '' ? Number(url.port) : ({ 'http:': 80, 'ws:': 80, 'https:': 443, 'wss:': 443, 'ftp:': 21 }[url.protocol] ?? -1))

function matchesUrl(filter: UrlFilter, address: string): boolean {
  if (!URL.canParse(address)) return false
  const url = new URL(address)
  url.hash = ''
  url.username = ''
  url.password = ''
  const host = url.hostname
  // An implicit dot in front of the host, as on the platform: `.example` finds `example.org` as `www.example.org`.
  const dotted = `.${host}`
  const query = url.search.slice(1)
  const bare = (value: string): string => value.replace(/^\?/, '')
  const whole = url.href
  // Past the length the expression may be run on, the condition does not cover the page (as for the request rules).
  const matched = (pattern: string, text: string): boolean => text.length <= regexTextLimit(pattern, 4096) && new RegExp(pattern).test(text)
  const tests: { [key in TextKey]: (wanted: string) => boolean } = {
    hostContains: (wanted) => dotted.includes(wanted),
    hostEquals: (wanted) => host === wanted,
    hostPrefix: (wanted) => host.startsWith(wanted) || dotted.startsWith(wanted),
    hostSuffix: (wanted) => dotted.endsWith(wanted),
    pathContains: (wanted) => url.pathname.includes(wanted),
    pathEquals: (wanted) => url.pathname === wanted,
    pathPrefix: (wanted) => url.pathname.startsWith(wanted),
    pathSuffix: (wanted) => url.pathname.endsWith(wanted),
    queryContains: (wanted) => query.includes(bare(wanted)),
    queryEquals: (wanted) => query === bare(wanted),
    queryPrefix: (wanted) => query.startsWith(bare(wanted)),
    querySuffix: (wanted) => query.endsWith(wanted),
    urlContains: (wanted) => whole.includes(wanted),
    urlEquals: (wanted) => whole === wanted,
    urlPrefix: (wanted) => whole.startsWith(wanted),
    urlSuffix: (wanted) => whole.endsWith(wanted),
    urlMatches: (wanted) => matched(wanted, whole),
    originAndPathMatches: (wanted) => matched(wanted, `${url.origin}${url.pathname}`)
  }
  for (const key of TEXT_KEYS) {
    const wanted = filter[key]
    if (wanted !== undefined && !tests[key](wanted)) return false
  }
  if (filter.schemes && !filter.schemes.includes(url.protocol.slice(0, -1))) return false
  const port = portOf(url)
  return !filter.ports || filter.ports.some((one) => (typeof one === 'number' ? one === port : port >= one[0] && port <= one[1]))
}

const onAddress = (condition: ShowCondition, url: string): boolean => condition.pageUrl === undefined || matchesUrl(condition.pageUrl, url)

/** The selectors the page at `url` is to be watched for: those of the conditions its address matches. Only a page of the web is watched. */
export function showSelectors(rules: readonly ShowRule[], url: string | undefined): string[] {
  if (url === undefined || !/^https?:/i.test(url)) return []
  return [...new Set(rules.flatMap((rule) => rule.conditions.flatMap((condition) => (condition.css?.length && onAddress(condition, url) ? condition.css : []))))]
}

/** Whether the rules show the button on the page at `url` (one rule, by one of its conditions); `found` holds the selectors that show an element there. */
export function rulesShow(rules: readonly ShowRule[], url: string | undefined, found: ReadonlySet<string> = new Set()): boolean {
  return url !== undefined && rules.some((rule) => rule.conditions.some((condition) => onAddress(condition, url) && (condition.css ?? []).every((selector) => found.has(selector))))
}
