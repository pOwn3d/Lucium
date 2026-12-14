// Registered by the engine in the sessions of the profiles where the person allowed an extension to run user scripts, for the pages of the web, main frame
// only (Electron loads a session preload there only). It asks the main process what this document runs, then runs it: in the page's own world, or in an
// isolated world of the extension, which the page cannot reach. The main process decides everything and checks every message again.

import { contextBridge, ipcRenderer, webFrame } from 'electron'
import { isUserOp, isUserWorld, USER_BRIDGE_KEY, USER_CALL_MAX, USER_SCRIPTS_CHANNEL, type UserRunAt, type UserScriptPlan, type UserScriptRun, type UserWorldSetup } from '../shared/user-scripts-wire'
import { installUserScriptRuntime } from './user-scripts-runtime'

/** The worlds of this document that have their bridge, with the function the world gave to hear what its extension says on a port. */
const bridged = new Map<number, ((port: number, kind: string, text: string) => void) | null>()

const warn = (what: string, error: unknown): void => console.warn(`[lucium] ${what}:`, error instanceof Error ? error.message : String(error))

function setUp(setup: UserWorldSetup): void {
  const { world, extensionId, csp, messaging } = setup
  if (!isUserWorld(world)) return
  if (csp !== undefined) webFrame.setIsolatedWorldInfo(world, { securityOrigin: location.origin, csp, name: extensionId })
  if (!messaging || bridged.has(world)) return
  bridged.set(world, null)
  contextBridge.exposeInIsolatedWorld(world, USER_BRIDGE_KEY, {
    call: (op: unknown, text: unknown): Promise<string> => {
      if (!isUserOp(op) || typeof text !== 'string' || text.length > USER_CALL_MAX) return Promise.reject(new Error('This call is not offered to a user script.'))
      return ipcRenderer.invoke(USER_SCRIPTS_CHANNEL.call, world, op, text)
    },
    listen: (listener: (port: number, kind: string, text: string) => void): void => {
      bridged.set(world, listener)
    }
  })
  webFrame.executeJavaScriptInIsolatedWorld(world, [{ code: `(${installUserScriptRuntime})(${JSON.stringify({ extensionId, bridgeKey: USER_BRIDGE_KEY })})` }]).catch((error: unknown) => warn('the messages of a user script could not be set up', error))
}

function run(script: UserScriptRun): void {
  // One source at a time: an error in one does not take the others with it.
  for (const code of script.sources) {
    const done = script.world === 'MAIN' ? webFrame.executeJavaScript(code) : webFrame.executeJavaScriptInIsolatedWorld(script.world, [{ code }])
    done.catch((error: unknown) => warn(`the user script ${script.id} failed`, error))
  }
}

function start(plan: UserScriptPlan): void {
  const at = (runAt: UserRunAt): void => plan.scripts.filter((script) => script.runAt === runAt).forEach(run)
  const ended = (): void => {
    at('document_end')
    setTimeout(() => at('document_idle'), 0)
  }
  plan.worlds.forEach(setUp)
  at('document_start')
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ended, { once: true })
  else ended()
}

ipcRenderer.on(USER_SCRIPTS_CHANNEL.push, (_event, world: number, port: number, kind: string, text: string) => bridged.get(world)?.(port, kind, text))
ipcRenderer.on(USER_SCRIPTS_CHANNEL.attach, (_event, nonce: unknown, setup: UserWorldSetup) => {
  try {
    setUp(setup)
  } catch (error) {
    warn('the world of a user script could not be set up', error)
  }
  ipcRenderer.send(USER_SCRIPTS_CHANNEL.attached, nonce)
})

const plan = ipcRenderer.sendSync(USER_SCRIPTS_CHANNEL.plan) as UserScriptPlan | null
if (plan) {
  // A preload runs before the document has its root element, which a script that runs at `document_start` expects: it waits for the root, no longer. The
  // observer is called before the first script of the page.
  if (document.documentElement) start(plan)
  else {
    new MutationObserver((_records, observer) => {
      if (!document.documentElement) return
      observer.disconnect()
      start(plan)
    }).observe(document, { childList: true })
  }
}
