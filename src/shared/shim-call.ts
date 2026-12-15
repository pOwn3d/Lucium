// What an extension sends for a chrome.* call Electron lacks (SHIM_CALL_CHANNEL). It comes from the extension's own process, so the
// TypeScript types of the handler promise nothing: the main process reads each part again before anything is done with it.

import { LENT_PAYLOAD_MAX } from './lent-tab-runtime'

/** The longest extension id (32 letters in Chrome), API name or method name that is read. */
export const SHIM_NAME_MAX = 64
/** The most arguments of one call: the preload sends four at most, and an extension may add a few that the API ignores. */
export const SHIM_ARGS_MAX = 32

/**
 * How much the arguments of one call may hold, counted as `shimArgsWithin` counts (a character of a text or of a key is one, a number eight, a byte of
 * binary data one): the data of an ordinary call is a few kilobytes. A few APIs carry more by nature: the request rules of an extension (up to tens of
 * thousands), the code of its user scripts (`USER_SCRIPT_LIMITS.code` for a whole profile), the code it runs in a tab, a message to a program of the
 * computer, a picture put on the clipboard. Beyond these, the call is refused before anything is done with it: an extension cannot make the main process
 * keep or work through hundreds of megabytes.
 */
export const SHIM_ARGS_SIZE_MAX = 4 * 1024 * 1024
export const SHIM_ARGS_SIZE_LARGE = 64 * 1024 * 1024
export const SHIM_LARGE_APIS: ReadonlySet<string> = new Set(['declarativeNetRequest', 'userScripts', 'scripting', 'nativeMessaging', 'clipboard'])
/** The most values (texts, numbers, objects, lists…) and the deepest nesting the arguments of one call may have: rule sets are wide, never deep. */
export const SHIM_ARGS_NODES_MAX = 1_000_000
export const SHIM_ARGS_DEPTH_MAX = 64

/**
 * The calls of an extension about the pages lent to it (`lentTab`: the answer of its worker to a script, a message for a script) carry what the extension platform lets a message carry, up to
 * LENT_PAYLOAD_MAX, and the handlers of these calls refuse more themselves. The door must not be narrower than that limit, or a legitimate answer between the two is lost with an error. At
 * least three characters of JSON make a value ("" and a comma), so no more values than a third of the budget can be within it.
 */
export const SHIM_LENT_ARGS_SIZE_MAX = LENT_PAYLOAD_MAX
export const SHIM_LENT_ARGS_NODES_MAX = Math.ceil(LENT_PAYLOAD_MAX / 3)

/** The size budget of a call to `api`. */
export const shimArgsSizeMax = (api: string): number => (api === 'lentTab' ? SHIM_LENT_ARGS_SIZE_MAX : SHIM_LARGE_APIS.has(api) ? SHIM_ARGS_SIZE_LARGE : SHIM_ARGS_SIZE_MAX)

/** The most values the arguments of a call to `api` may have. */
export const shimArgsNodesMax = (api: string): number => (api === 'lentTab' ? SHIM_LENT_ARGS_NODES_MAX : SHIM_ARGS_NODES_MAX)

/**
 * Whether `value` stays within `size` units, `nodesMax` values and `SHIM_ARGS_DEPTH_MAX` levels. The walk stops as soon as a bound is passed, so
 * its cost is that of the budget, never of what was sent; an object met twice (the structured clone keeps shared references and cycles) counts once.
 */
export function shimArgsWithin(value: unknown, size: number, nodesMax: number = SHIM_ARGS_NODES_MAX): 'ok' | 'size' | 'depth' {
  let left = size
  let nodes = 0
  const seen = new Set<object>()
  const stack: Array<[unknown, number]> = [[value, 0]]
  while (stack.length > 0) {
    const [item, depth] = stack.pop()!
    if (++nodes > nodesMax) return 'size'
    if (typeof item === 'string') left -= item.length
    else if (typeof item !== 'object' || item === null) left -= 8
    else if (seen.has(item)) continue
    else {
      if (depth >= SHIM_ARGS_DEPTH_MAX) return 'depth'
      seen.add(item)
      if (ArrayBuffer.isView(item) || item instanceof ArrayBuffer) left -= item.byteLength
      else if (item instanceof Map) for (const [key, entry] of item) stack.push([key, depth + 1], [entry, depth + 1])
      else if (item instanceof Set) for (const entry of item) stack.push([entry, depth + 1])
      else if (item instanceof Blob) left -= item.size
      else if (Array.isArray(item)) {
        // An array longer than the values still allowed cannot be within: refused at once, instead of listing its keys (a list of twenty million items made gigabytes of them).
        if (item.length > nodesMax - nodes) return 'size'
        for (let index = 0; index < item.length; index++) {
          left -= String(index).length
          stack.push([item[index], depth + 1])
        }
      }
      else
        for (const key of Object.keys(item)) {
          left -= key.length
          stack.push([(item as Record<string, unknown>)[key], depth + 1])
        }
    }
    if (left < 0) return 'size'
  }
  return 'ok'
}

export interface ShimRequest {
  extensionId: string
  api: string
  method: string
  args: unknown[]
}

const isName = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= SHIM_NAME_MAX

/** The call, or what is wrong with it: a sentence that quotes nothing of what was sent (it goes to the log). */
export function readShimRequest(extensionId: unknown, api: unknown, method: unknown, args: unknown): ShimRequest | string {
  if (!isName(extensionId)) return 'the extension id is not a short string'
  if (!isName(api)) return 'the API name is not a short string'
  if (!isName(method)) return 'the method name is not a short string'
  if (!Array.isArray(args)) return 'the arguments are not a list'
  if (args.length > SHIM_ARGS_MAX) return 'there are too many arguments'
  const within = shimArgsWithin(args, shimArgsSizeMax(api), shimArgsNodesMax(api))
  if (within === 'size') return 'the arguments are too large'
  if (within === 'depth') return 'the arguments are nested too deep'
  return { extensionId, api, method, args }
}
