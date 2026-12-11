// `chrome.userScripts`, which Electron does not have: what each extension registered in each profile, the scripts a document is given, `execute`, and the
// messages of a user script with its extension. Every question is judged again here, on what holds now: the person's switch (off by default), the
// extension loaded in the profile, its permissions and the address of the document. The Electron side is user-scripts-electron.ts.

import { randomUUID } from 'node:crypto'
import { hasHostAccess, type ExtensionAccess } from '@shared/extension-access'
import { LENT_PAYLOAD_MAX, NO_RECEIVER, PORT_CLOSED, TOO_LONG, sizeAtMost } from '@shared/lent-tab-runtime'
import { isRecord } from '@shared/record'
import { isUserScriptPage, parseUserScript, parseWorldConfig, userScriptRunsOn, USER_SCRIPT_LIMITS, type UserScript, type UserWorldConfig } from '@shared/extension-user-scripts'
import { isUserOp, isUserWorld, USER_CALL_MAX, USER_WORLDS_COUNT, USER_WORLDS_FROM, type UserScriptPlan, type UserWorldSetup } from '@shared/user-scripts-wire'
import { LentAsks } from './lent-asks'

const PORTS_PER_DOCUMENT = 128

/** The main frame of a tab of a profile (never of a private window: the Electron side only finds the sessions of profiles). */
export interface UserDocument {
  contentsId: number
  profileId: string
  url: string
  /** Hands the preload of the document what the extension says on a port. */
  push(world: number, port: number, kind: 'message' | 'disconnect', text: string): void
}

export interface UserTab extends UserDocument {
  run(world: 'MAIN' | number, code: string): Promise<unknown>
  /** Gives a world its messages before code runs in it. */
  attach(setup: UserWorldSetup): Promise<void>
}

export interface UserScriptsHost {
  /** What the manifest of the loaded extension gives it, the granted facultative permissions included; undefined when it is not loaded in the profile. */
  access(profileId: string, extensionId: string): ExtensionAccess | undefined
  version(profileId: string, extensionId: string): string
  /** A file of the extension, by a path inside its folder. Throws when there is none. */
  readFile(profileId: string, extensionId: string, path: string): string
  tellWorker(profileId: string, extensionId: string, event: string, args: unknown[]): Promise<void>
  /** The tab of the profile with this number, if it has one. */
  tab(profileId: string, tabNumber: number): UserTab | undefined
  /** The person lent this tab to the extension with a click (activeTab). */
  lent(extensionId: string, tabNumber: number, url: string): boolean
  store: {
    read(profileId: string, extensionId: string): unknown
    /** null: nothing is kept. */
    write(profileId: string, extensionId: string, value: unknown): void
  }
  warn(message: string, detail?: unknown): void
}

interface Registered {
  script: UserScript
  /** The text of each source, files read at registration. */
  code: string[]
}

interface Book {
  version: string
  scripts: Map<string, Registered>
  worlds: Map<string, UserWorldConfig>
}

interface Port {
  id: string
  document: UserDocument
  world: number
  local: number
  extensionId: string
  /** The events of a port reach the worker in the order they were made. */
  sent: Promise<void>
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))
const answerText = (value: unknown): string => JSON.stringify(value)

export class ExtensionUserScripts {
  private allowed = new Map<string, ReadonlySet<string>>()
  private readonly books = new Map<string, Book>()
  private readonly worlds: Array<{ extensionId: string; worldId: string }> = []
  private readonly ports = new Map<string, Port>()
  /** The worlds `execute` opened: `contentsId:world:origin`. */
  private readonly executed = new Set<string>()
  private readonly asks: LentAsks

  constructor(private readonly host: UserScriptsHost) {
    this.asks = new LentAsks((profileId, extensionId, id, _op, payload) => this.host.tellWorker(profileId, extensionId, 'ask', [id, payload]))
  }

  // ---- the switch ----

  isAllowed(profileId: string, extensionId: string): boolean {
    return this.allowed.get(profileId)?.has(extensionId) === true
  }

  anyAllowed(profileId: string): boolean {
    return (this.allowed.get(profileId)?.size ?? 0) > 0
  }

  /** What the person allows now. Returns what changed; what an extension registered goes when its switch goes off. */
  configure(allowed: Readonly<Record<string, readonly string[]>>): Array<{ profileId: string; extensionId: string; allowed: boolean }> {
    const before = this.allowed
    this.allowed = new Map(Object.entries(allowed).map(([profileId, ids]) => [profileId, new Set(ids)]))
    const changed: Array<{ profileId: string; extensionId: string; allowed: boolean }> = []
    for (const [profileId, ids] of this.allowed) {
      for (const extensionId of ids) if (!before.get(profileId)?.has(extensionId)) changed.push({ profileId, extensionId, allowed: true })
    }
    for (const [profileId, ids] of before) {
      for (const extensionId of ids) {
        if (this.isAllowed(profileId, extensionId)) continue
        changed.push({ profileId, extensionId, allowed: false })
        this.forget(profileId, extensionId)
      }
    }
    return changed
  }

  /** Nothing of the extension is kept in the profile (switched off, uninstalled, no longer the one the person chose). */
  forget(profileId: string, extensionId: string): void {
    this.books.delete(`${profileId}:${extensionId}`)
    this.host.store.write(profileId, extensionId, null)
    this.asks.extensionGone(profileId, extensionId)
    this.dropPorts((port) => port.document.profileId === profileId && port.extensionId === extensionId, { tellScript: true, tellWorker: false })
  }

  // ---- the API of the extension ----

  /** A call of `chrome.userScripts`, or what the worker answers a user script. */
  async call(profileId: string, extensionId: string, method: string, args: unknown[], context: string): Promise<unknown> {
    if (!this.isAllowed(profileId, extensionId) || !this.host.access(profileId, extensionId)?.permissions.has('userScripts')) throw new Error('chrome.userScripts is not available: user scripts are not allowed for this extension.')
    switch (method) {
      case 'register':
        return this.register(profileId, extensionId, args[0], false)
      case 'update':
        return this.register(profileId, extensionId, args[0], true)
      case 'unregister':
        return this.unregister(profileId, extensionId, args[0])
      case 'getScripts':
        return this.getScripts(profileId, extensionId, args[0])
      case 'configureWorld':
        return this.configureWorld(profileId, extensionId, args[0])
      case 'getWorldConfigurations':
        return [...this.book(profileId, extensionId).worlds].map(([worldId, config]) => ({ ...config, ...(worldId ? { worldId } : {}) }))
      case 'resetWorldConfiguration': {
        const book = this.book(profileId, extensionId)
        if (book.worlds.delete(typeof args[0] === 'string' ? args[0] : '')) this.save(profileId, extensionId, book)
        return undefined
      }
      case 'execute':
        return this.execute(profileId, extensionId, args[0])
      case 'answer':
        if (context.startsWith('worker:')) this.asks.answer(profileId, extensionId, args[0], args[1], sizeAtMost(args[1], LENT_PAYLOAD_MAX))
        return undefined
      case 'portPost':
      case 'portDisconnect':
        return this.fromWorker(profileId, extensionId, method, args)
      default:
        throw new Error(`chrome.userScripts.${method} is not provided.`)
    }
  }

  private book(profileId: string, extensionId: string): Book {
    const key = `${profileId}:${extensionId}`
    const version = this.host.version(profileId, extensionId)
    let book = this.books.get(key)
    if (!book) {
      book = this.read(profileId, extensionId, version)
      this.books.set(key, book)
    }
    // As on the extension platform, what a version registered does not outlive it.
    if (book.version !== version) {
      book = { version, scripts: new Map(), worlds: new Map() }
      this.books.set(key, book)
      this.host.store.write(profileId, extensionId, null)
    }
    return book
  }

  private read(profileId: string, extensionId: string, version: string): Book {
    const empty: Book = { version, scripts: new Map(), worlds: new Map() }
    const raw = this.host.store.read(profileId, extensionId)
    if (!isRecord(raw) || typeof raw['version'] !== 'string') return empty
    const book: Book = { version: raw['version'], scripts: new Map(), worlds: new Map() }
    for (const entry of Array.isArray(raw['scripts']) ? raw['scripts'] : []) {
      const parsed = isRecord(entry) ? parseUserScript(entry['script']) : null
      const code = isRecord(entry) ? entry['code'] : null
      if (parsed?.ok && Array.isArray(code) && code.length === parsed.value.js.length && code.every((text) => typeof text === 'string')) book.scripts.set(parsed.value.id, { script: parsed.value, code: code as string[] })
      else this.host.warn(`[userscripts] a script kept for ${extensionId} cannot be read: it is left out`)
    }
    for (const entry of Array.isArray(raw['worlds']) ? raw['worlds'] : []) {
      const parsed = parseWorldConfig(entry)
      if (parsed.ok) book.worlds.set(parsed.value.worldId ?? '', parsed.value)
    }
    return book
  }

  private save(profileId: string, extensionId: string, book: Book): void {
    this.host.store.write(profileId, extensionId, { version: book.version, scripts: [...book.scripts.values()], worlds: [...book.worlds.values()] })
  }

  private resolve(profileId: string, extensionId: string, js: UserScript['js']): string[] {
    return js.map((source) => {
      if ('code' in source) return source.code
      try {
        return this.host.readFile(profileId, extensionId, source.file)
      } catch (error) {
        this.host.warn(`[userscripts] ${extensionId} names a file that cannot be read:`, reasonOf(error))
        throw new Error(`Could not load file: '${source.file}'.`)
      }
    })
  }

  private register(profileId: string, extensionId: string, raw: unknown, update: boolean): void {
    if (!Array.isArray(raw)) throw new Error('A list of user scripts is expected.')
    const book = this.book(profileId, extensionId)
    // All or nothing: one script that is refused leaves the registry as it was.
    const next = new Map(book.scripts)
    const seen = new Set<string>()
    for (const entry of raw) {
      const id = isRecord(entry) && typeof entry['id'] === 'string' ? entry['id'] : ''
      const previous = book.scripts.get(id)
      if (seen.has(id) || (!update && previous)) throw new Error(`Duplicate script ID '${id}'`)
      if (update && !previous) throw new Error(`Nonexistent script ID '${id}'`)
      seen.add(id)
      const parsed = parseUserScript(entry, update ? previous?.script : undefined)
      if (!parsed.ok) throw new Error(parsed.error)
      next.set(id, { script: parsed.value, code: this.resolve(profileId, extensionId, parsed.value.js) })
    }
    let characters = 0
    for (const { code } of next.values()) for (const text of code) characters += text.length
    if (next.size > USER_SCRIPT_LIMITS.scripts || characters > USER_SCRIPT_LIMITS.code) throw new Error('Too many user scripts: the quota of this extension is exceeded.')
    book.scripts = next
    this.save(profileId, extensionId, book)
  }

  private idsOf(filter: unknown): string[] | null {
    const ids = isRecord(filter) ? filter['ids'] : undefined
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : null
  }

  private unregister(profileId: string, extensionId: string, filter: unknown): void {
    const book = this.book(profileId, extensionId)
    const ids = this.idsOf(filter)
    const missing = ids?.find((id) => !book.scripts.has(id))
    if (missing !== undefined) throw new Error(`Nonexistent script ID '${missing}'`)
    for (const id of ids ?? [...book.scripts.keys()]) book.scripts.delete(id)
    this.save(profileId, extensionId, book)
  }

  private getScripts(profileId: string, extensionId: string, filter: unknown): UserScript[] {
    const ids = this.idsOf(filter)
    return [...this.book(profileId, extensionId).scripts.values()].map((held) => held.script).filter((script) => !ids || ids.includes(script.id))
  }

  private configureWorld(profileId: string, extensionId: string, raw: unknown): void {
    const parsed = parseWorldConfig(raw)
    if (!parsed.ok) throw new Error(parsed.error)
    const book = this.book(profileId, extensionId)
    const key = parsed.value.worldId ?? ''
    if (!book.worlds.has(key) && book.worlds.size >= USER_SCRIPT_LIMITS.worlds) throw new Error('Too many user script worlds.')
    book.worlds.set(key, parsed.value)
    this.save(profileId, extensionId, book)
  }

  // ---- the worlds and the documents ----

  private worldNumber(extensionId: string, worldId: string): number {
    let at = this.worlds.findIndex((world) => world.extensionId === extensionId && world.worldId === worldId)
    if (at < 0) {
      if (this.worlds.length >= USER_WORLDS_COUNT) throw new Error('Too many user script worlds.')
      at = this.worlds.push({ extensionId, worldId }) - 1
    }
    return USER_WORLDS_FROM + at
  }

  /** A world with no configuration of its own takes the default world's. */
  private configOf(book: Book, worldId: string): UserWorldConfig | undefined {
    return book.worlds.get(worldId) ?? book.worlds.get('')
  }

  private setupOf(book: Book, extensionId: string, worldId: string): UserWorldSetup {
    const config = this.configOf(book, worldId)
    return { world: this.worldNumber(extensionId, worldId), extensionId, ...(config?.csp !== undefined ? { csp: config.csp } : {}), messaging: config?.messaging === true }
  }

  /**
   * The scripts of a new document of a tab. The address is the one the browser knows the frame by, never one the page says. Null: none.
   */
  plan(document: UserDocument): UserScriptPlan | null {
    this.documentGone(document.contentsId)
    if (!isUserScriptPage(document.url)) return null
    const plan: UserScriptPlan = { worlds: [], scripts: [] }
    for (const extensionId of this.allowed.get(document.profileId) ?? []) {
      const access = this.host.access(document.profileId, extensionId)
      if (!access?.permissions.has('userScripts')) continue
      const book = this.book(document.profileId, extensionId)
      for (const { script, code } of book.scripts.values()) {
        if (!userScriptRunsOn(script, access, document.url)) continue
        let world: 'MAIN' | number = 'MAIN'
        if (script.world === 'USER_SCRIPT') {
          const setup = this.setupOf(book, extensionId, script.worldId ?? '')
          if (!plan.worlds.some((known) => known.world === setup.world)) plan.worlds.push(setup)
          world = setup.world
        }
        plan.scripts.push({ id: script.id, world, runAt: script.runAt, sources: code })
      }
    }
    return plan.scripts.length > 0 ? plan : null
  }

  /** The document is replaced or closed: its ports end. */
  documentGone(contentsId: number): void {
    for (const key of [...this.executed]) if (key.startsWith(`${contentsId}:`)) this.executed.delete(key)
    this.asks.tabGone(contentsId)
    this.dropPorts((port) => port.document.contentsId === contentsId, { tellScript: false, tellWorker: true })
  }

  workerGone(profileId: string, extensionId: string): void {
    this.asks.workerGone(profileId, extensionId)
    this.dropPorts((port) => port.document.profileId === profileId && port.extensionId === extensionId, { tellScript: true, tellWorker: false })
  }

  // ---- execute ----

  private async execute(profileId: string, extensionId: string, raw: unknown): Promise<unknown> {
    if (!isRecord(raw) || !isRecord(raw['target'])) throw new Error('A target is expected.')
    const target = raw['target']
    const tabNumber = target['tabId']
    if (!Number.isInteger(tabNumber)) throw new Error('A target tab is expected.')
    const frames = target['frameIds']
    if (target['documentIds'] !== undefined || (frames !== undefined && !(Array.isArray(frames) && frames.length === 1 && frames[0] === 0))) throw new Error('Lucium runs user scripts in the top frame of a tab only.')
    // The sources and the world are read by the rules of a registration.
    const parsed = parseUserScript({ id: 'execute', matches: ['<all_urls>'], js: raw['js'], world: raw['world'], worldId: raw['worldId'] })
    if (!parsed.ok) throw new Error(parsed.error)
    const tab = this.host.tab(profileId, tabNumber as number)
    if (!tab) throw new Error(`No tab with id: ${String(tabNumber)}.`)
    const access = this.host.access(profileId, extensionId)
    if (!access || !isUserScriptPage(tab.url) || !(hasHostAccess(access, tab.url) || this.host.lent(extensionId, tabNumber as number, tab.url))) throw new Error('Cannot access contents of the page. Extension manifest must request permission to access the respective host.')
    const code = this.resolve(profileId, extensionId, parsed.value.js)
    let world: 'MAIN' | number = 'MAIN'
    if (parsed.value.world === 'USER_SCRIPT') {
      const setup = this.setupOf(this.book(profileId, extensionId), extensionId, parsed.value.worldId ?? '')
      this.executed.add(`${tab.contentsId}:${setup.world}:${new URL(tab.url).origin}`)
      await tab.attach(setup)
      world = setup.world
    }
    // The document that was judged is the one that runs the code: a tab that went elsewhere in the meantime refuses it.
    const origin = new URL(tab.url).origin
    let result: unknown
    try {
      for (const text of code) {
        if ((await tab.run(world, 'location.origin')) !== origin) throw new Error('The page changed before the script could run.')
        result = await tab.run(world, text)
      }
    } catch (error) {
      return [{ frameId: 0, documentId: '', error: reasonOf(error) }]
    }
    return [{ frameId: 0, documentId: '', result }]
  }

  // ---- the messages ----

  /** Which extension a world of this document speaks for, or null when it may say nothing. */
  private speaker(document: UserDocument, world: number): { extensionId: string; worldId: string } | null {
    const held = this.worlds[world - USER_WORLDS_FROM]
    if (!held || !this.isAllowed(document.profileId, held.extensionId) || !isUserScriptPage(document.url)) return null
    const access = this.host.access(document.profileId, held.extensionId)
    if (!access?.permissions.has('userScripts')) return null
    const book = this.book(document.profileId, held.extensionId)
    if (this.configOf(book, held.worldId)?.messaging !== true) return null
    const registered = [...book.scripts.values()].some(({ script }) => script.world === 'USER_SCRIPT' && (script.worldId ?? '') === held.worldId && userScriptRunsOn(script, access, document.url))
    return registered || this.executed.has(`${document.contentsId}:${world}:${new URL(document.url).origin}`) ? held : null
  }

  /** What a user script says: a message that waits for its answer, or the life of a port. */
  async pageCall(document: UserDocument, world: unknown, op: unknown, text: unknown): Promise<string> {
    const refused = answerText({ ok: false, error: NO_RECEIVER })
    if (!isUserWorld(world) || !isUserOp(op) || typeof text !== 'string') return refused
    if (text.length > USER_CALL_MAX) return answerText({ ok: false, error: TOO_LONG })
    const speaker = this.speaker(document, world)
    if (!speaker) return refused
    let payload: unknown
    try {
      payload = JSON.parse(text)
    } catch (error) {
      this.host.warn('[userscripts] a call of a user script cannot be read:', reasonOf(error))
      return refused
    }
    if (!isRecord(payload)) return refused
    const { extensionId, worldId } = speaker
    const url = document.url
    const sender = { id: extensionId, url, origin: new URL(url).origin, frameId: 0, ...(worldId ? { userScriptWorldId: worldId } : {}) }
    if (op === 'message') {
      const answer = await this.asks.ask(document.profileId, extensionId, document.contentsId, 'message', { sender, tabId: document.contentsId, message: payload['message'] }, text.length)
      if (sizeAtMost(answer, LENT_PAYLOAD_MAX) > LENT_PAYLOAD_MAX) return answerText({ ok: false, error: TOO_LONG })
      return answerText(answer ?? { ok: false, error: PORT_CLOSED })
    }
    const local = payload['port']
    if (!Number.isInteger(local)) return refused
    let port = [...this.ports.values()].find((held) => held.document.contentsId === document.contentsId && held.world === world && held.local === local)
    if (op === 'connect') {
      if (port || [...this.ports.values()].filter((held) => held.document.contentsId === document.contentsId).length >= PORTS_PER_DOCUMENT) return refused
      port = { id: randomUUID(), document, world, local: local as number, extensionId, sent: Promise.resolve() }
      this.ports.set(port.id, port)
      this.toWorker(port, 'connect', [port.id, typeof payload['name'] === 'string' ? payload['name'] : '', sender, document.contentsId])
    } else if (!port) return refused
    else if (op === 'post') this.toWorker(port, 'post', [port.id, payload['message']])
    else {
      this.ports.delete(port.id)
      this.toWorker(port, 'disconnect', [port.id])
    }
    return answerText({ ok: true })
  }

  private toWorker(port: Port, event: string, args: unknown[]): void {
    port.sent = port.sent
      .then(() => this.host.tellWorker(port.document.profileId, port.extensionId, event, args))
      .catch((error: unknown) => {
        this.host.warn(`[userscripts] the worker of ${port.extensionId} could not be told:`, reasonOf(error))
        if (this.ports.delete(port.id)) port.document.push(port.world, port.local, 'disconnect', '')
      })
  }

  private fromWorker(profileId: string, extensionId: string, method: string, args: unknown[]): void {
    const port = typeof args[0] === 'string' ? this.ports.get(args[0]) : undefined
    if (!port || port.extensionId !== extensionId || port.document.profileId !== profileId) return
    if (method === 'portDisconnect') {
      this.ports.delete(port.id)
      port.document.push(port.world, port.local, 'disconnect', '')
      return
    }
    if (sizeAtMost(args[1], LENT_PAYLOAD_MAX) > LENT_PAYLOAD_MAX) throw new Error(TOO_LONG)
    port.document.push(port.world, port.local, 'message', answerText({ message: args[1] }))
  }

  private dropPorts(which: (port: Port) => boolean, tell: { tellScript: boolean; tellWorker: boolean }): void {
    for (const port of [...this.ports.values()]) {
      if (!which(port)) continue
      this.ports.delete(port.id)
      if (tell.tellScript) port.document.push(port.world, port.local, 'disconnect', '')
      if (tell.tellWorker) this.toWorker(port, 'disconnect', [port.id])
    }
  }
}
