// What the preloads and the main process agree on for `chrome.userScripts` (shared/extension-user-scripts.ts has the rules). No import: two preloads
// carry this file, and a preload carries everything it imports.

export const USER_SCRIPTS_CHANNEL = {
  /** Synchronous, from the preload of a web page: the scripts of this document. */
  plan: 'lucium:user-scripts-plan',
  /** Synchronous, from a context of an extension: whether the person let it run user scripts in this profile. */
  allowed: 'lucium:user-scripts-allowed',
  /** From the preload of a web page: what a user script says to its extension. */
  call: 'lucium:user-scripts-call',
  /** To the preload of a web page: what the extension says on a port of a user script. */
  push: 'lucium:user-scripts-push',
  /** To the preload of a web page: give a world its messages before `userScripts.execute` runs in it, and the answer. */
  attach: 'lucium:user-scripts-attach',
  attached: 'lucium:user-scripts-attached'
} as const

/** The isolated worlds of user scripts: away from the application's own (4 200 0xx) and from those of the lent tabs (4 300 000). */
export const USER_WORLDS_FROM = 4_400_000
export const USER_WORLDS_COUNT = 4096
export const isUserWorld = (world: unknown): world is number => Number.isInteger(world) && (world as number) >= USER_WORLDS_FROM && (world as number) < USER_WORLDS_FROM + USER_WORLDS_COUNT

export const USER_BRIDGE_KEY = '__luciumUserScriptBridge'

/** The most characters one call of a user script holds (read before it is parsed). */
export const USER_CALL_MAX = 4 * 1024 * 1024

export const USER_OPS = ['message', 'connect', 'post', 'disconnect'] as const
export type UserOp = (typeof USER_OPS)[number]
export const isUserOp = (op: unknown): op is UserOp => USER_OPS.some((name) => name === op)

export type UserRunAt = 'document_start' | 'document_end' | 'document_idle'

/** One registered script, as the preload of a page runs it. */
export interface UserScriptRun {
  id: string
  /** `MAIN`: the page's own world. A number: an isolated world of the extension. */
  world: 'MAIN' | number
  runAt: UserRunAt
  sources: string[]
}

/** One isolated world a document is given, before anything runs in it. */
export interface UserWorldSetup {
  world: number
  extensionId: string
  csp?: string
  messaging: boolean
}

export interface UserScriptPlan {
  worlds: UserWorldSetup[]
  scripts: UserScriptRun[]
}
