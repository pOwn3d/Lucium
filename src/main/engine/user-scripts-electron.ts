// The Electron side of `chrome.userScripts` (the rules and the registry are user-scripts.ts): the preload of the web pages, put only in the session of a
// profile where an extension is allowed, the channels it talks over, the tabs `execute` reaches and the files that keep the registrations. The session of
// a private window is not the session of a profile: it is given no preload and its pages are answered nothing.

import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { accessOf, type ActiveTabGrants } from '@shared/extension-access'
import { USER_SCRIPT_LIMITS } from '@shared/extension-user-scripts'
import { SIGN_IN_PRELOAD_EXCLUDES } from '@shared/google-sign-in'
import { isProfileId } from '@shared/profiles'
import { isMainFrameSender } from '@shared/surface-guard'
import { USER_SCRIPTS_CHANNEL, type UserWorldSetup } from '@shared/user-scripts-wire'
import { replaceFileDurably } from '../durable-write'
import { ExtensionUserScripts, type UserDocument, type UserScriptsHost, type UserTab } from './user-scripts'

const PRELOAD_ID = 'lucium-user-scripts'
const ATTACH_WAIT_MS = 3000

type Session = Electron.Session
type WebContents = Electron.WebContents
type IpcMainEvent = Electron.IpcMainEvent
type IpcMainInvokeEvent = Electron.IpcMainInvokeEvent

export interface UserScriptsEngine {
  /** Given by the layer of the engine that makes this: no new file of this folder imports Electron (engine-port.test.ts). */
  ipcMain: Electron.IpcMain
  userData(): string
  contents(contentsId: number): WebContents | undefined
  /** The profile a session belongs to; undefined for any other session, a private window's included. */
  profileOfSession(ses: Session): string | undefined
  isTab(contentsId: number): boolean
  /** The manifest the access rules read, when the extension is loaded in the profile. */
  manifest(profileId: string, extensionId: string): unknown
  version(profileId: string, extensionId: string): string
  folder(profileId: string, extensionId: string): string | undefined
  tellWorker(profileId: string, extensionId: string, event: string, args: unknown[]): Promise<void>
  activeTabs: ActiveTabGrants
}

const preloadPath = (): string => join(__dirname, '../preload/user-scripts.js').replace('app.asar', 'app.asar.unpacked')
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

function keptFile(keptDir: string, profileId: string, extensionId: string): string {
  if (!isProfileId(profileId) || !/^[a-p]{32}$/.test(extensionId)) throw new Error('Not a profile and an extension')
  return join(keptDir, `${profileId}.${extensionId}.json`)
}

export const storeIn = (keptDir: () => string): UserScriptsHost['store'] => ({
  read(profileId, extensionId) {
    try {
      return JSON.parse(readFileSync(keptFile(keptDir(), profileId, extensionId), 'utf8')) as unknown
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`[userscripts] what ${extensionId} registered cannot be read:`, reasonOf(error))
      return null
    }
  },
  write(profileId, extensionId, value) {
    try {
      const file = keptFile(keptDir(), profileId, extensionId)
      if (value === null) return rmSync(file, { force: true })
      mkdirSync(keptDir(), { recursive: true })
      // Written to the disk before it replaces the file: a power cut must not leave the extension without its scripts.
      replaceFileDurably(file, JSON.stringify(value))
    } catch (error) {
      // The scripts of this run go on from memory; what the log says is that they will not be there at the next one.
      console.error(`[userscripts] what ${extensionId} registered could not be kept:`, reasonOf(error))
    }
  }
})

export class ElectronUserScripts {
  readonly service: ExtensionUserScripts
  private readonly sessions = new WeakSet<Session>()
  private listening = false

  constructor(private readonly engine: UserScriptsEngine) {
    this.service = new ExtensionUserScripts({
      access: (profileId, extensionId) => {
        const manifest = engine.manifest(profileId, extensionId)
        return manifest === undefined ? undefined : accessOf(manifest)
      },
      version: (profileId, extensionId) => engine.version(profileId, extensionId),
      readFile: (profileId, extensionId, path) => {
        const folder = engine.folder(profileId, extensionId)
        if (folder === undefined) throw new Error('The extension has no folder')
        // A link inside the folder must not lead out of it.
        const root = realpathSync(folder)
        const file = realpathSync(join(root, path))
        if (!file.startsWith(`${root}${sep}`) || statSync(file).size > USER_SCRIPT_LIMITS.code) throw new Error('Not a file of the extension')
        return readFileSync(file, 'utf8')
      },
      tellWorker: (profileId, extensionId, event, args) => engine.tellWorker(profileId, extensionId, event, args),
      tab: (profileId, tabNumber) => this.tab(profileId, tabNumber),
      lent: (extensionId, tabNumber, url) => engine.activeTabs.has(extensionId, tabNumber, url),
      store: storeIn(() => join(engine.userData(), 'extension-user-scripts')),
      warn: (message, detail) => (detail === undefined ? console.warn(message) : console.warn(message, detail))
    })
  }

  /** Puts the preload in the session of a profile where an extension is allowed, or takes it out. */
  sync(ses: Session, profileId: string): void {
    const wanted = this.service.anyAllowed(profileId)
    if (wanted === this.sessions.has(ses)) return
    if (wanted) {
      this.listen()
      ses.registerPreloadScript({ id: PRELOAD_ID, type: 'frame', filePath: preloadPath(), matches: ['http://*/*', 'https://*/*'], excludeMatches: [...SIGN_IN_PRELOAD_EXCLUDES] })
      this.sessions.add(ses)
    } else {
      ses.unregisterPreloadScript(PRELOAD_ID)
      this.sessions.delete(ses)
    }
  }

  /** Whether a context of an extension is given `chrome.userScripts`: asked by its preload, before its first script. */
  answerAllowed(profileId: string | undefined, extensionId: string): boolean {
    if (profileId === undefined || !this.service.isAllowed(profileId, extensionId)) return false
    const manifest = this.engine.manifest(profileId, extensionId)
    return manifest !== undefined && accessOf(manifest).permissions.has('userScripts')
  }

  /** The question of the pages of extensions (the workers ask on their own channel, see installShims): the extension is the one of the frame that asks. */
  listenToExtensionPages(): void {
    const { ipcMain } = this.engine
    ipcMain.on(USER_SCRIPTS_CHANNEL.allowed, (event: IpcMainEvent) => {
      // Electron sends the reply at the first assignment of `returnValue`: it is assigned once.
      const url = event.senderFrame?.url ?? ''
      event.returnValue = url.startsWith('chrome-extension://') && this.answerAllowed(this.engine.profileOfSession(event.sender.session), new URL(url).host)
    })
  }

  private listen(): void {
    if (this.listening) return
    this.listening = true
    const { ipcMain } = this.engine
    ipcMain.on(USER_SCRIPTS_CHANNEL.plan, (event: IpcMainEvent) => {
      // The page waits for the answer, and Electron sends it at the first assignment of `returnValue`: it is assigned once, on every path.
      let plan: unknown = null
      try {
        const document = this.documentOf(event)
        if (document) plan = this.service.plan(document)
      } catch (error) {
        console.error('[userscripts] the scripts of a document could not be listed:', reasonOf(error))
      }
      event.returnValue = plan
    })
    ipcMain.handle(USER_SCRIPTS_CHANNEL.call, (event: IpcMainInvokeEvent, world: unknown, op: unknown, text: unknown) => {
      const document = this.documentOf(event)
      if (!document) throw new Error('This document has no user scripts.')
      return this.service.pageCall(document, world, op, text)
    })
  }

  /** The document of the main frame of a tab of a profile; null for any other sender. */
  private documentOf(event: IpcMainEvent | IpcMainInvokeEvent): UserDocument | null {
    if (!isMainFrameSender(event)) return null
    const wc = event.sender
    const profileId = this.engine.profileOfSession(wc.session)
    const url = event.senderFrame?.url
    return profileId !== undefined && url !== undefined && this.engine.isTab(wc.id) ? this.document(wc, profileId, url) : null
  }

  private document(wc: WebContents, profileId: string, url: string): UserDocument {
    return {
      contentsId: wc.id,
      profileId,
      url,
      push: (world, port, kind, text) => {
        if (!wc.isDestroyed()) wc.send(USER_SCRIPTS_CHANNEL.push, world, port, kind, text)
      }
    }
  }

  private tab(profileId: string, tabNumber: number): UserTab | undefined {
    const wc = this.engine.contents(tabNumber)
    if (!wc || wc.isDestroyed() || !this.engine.isTab(wc.id) || this.engine.profileOfSession(wc.session) !== profileId) return undefined
    return {
      ...this.document(wc, profileId, wc.getURL()),
      run: (world, code) => (world === 'MAIN' ? wc.mainFrame.executeJavaScript(code) : wc.executeJavaScriptInIsolatedWorld(world, [{ code }])),
      attach: (setup) => this.attach(wc, setup)
    }
  }

  /** Asks the preload of the tab to give the world its policy and its messages. A document with no preload (loaded before the switch) runs without them, and the log says so. */
  private attach(wc: WebContents, setup: UserWorldSetup): Promise<void> {
    if (!setup.messaging && setup.csp === undefined) return Promise.resolve()
    const nonce = randomUUID()
    return new Promise((resolve) => {
      const done = (): void => {
        clearTimeout(timer)
        wc.ipc.removeListener(USER_SCRIPTS_CHANNEL.attached, answered)
        resolve()
      }
      const answered = (_event: unknown, said: unknown): void => {
        if (said === nonce) done()
      }
      const timer = setTimeout(() => {
        console.warn('[userscripts] the page did not set up the world of a script: it runs without messages')
        done()
      }, ATTACH_WAIT_MS)
      wc.ipc.on(USER_SCRIPTS_CHANNEL.attached, answered)
      wc.send(USER_SCRIPTS_CHANNEL.attach, nonce, setup)
    })
  }
}
