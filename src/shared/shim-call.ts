// What an extension sends for a chrome.* call Electron lacks (SHIM_CALL_CHANNEL). It comes from the extension's own process, so the
// TypeScript types of the handler promise nothing: the main process reads each part again before anything is done with it.

/** The longest extension id (32 letters in Chrome), API name or method name that is read. */
export const SHIM_NAME_MAX = 64
/** The most arguments of one call: the preload sends four at most, and an extension may add a few that the API ignores. */
export const SHIM_ARGS_MAX = 32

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
  return { extensionId, api, method, args }
}
