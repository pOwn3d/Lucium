// A layer of the class ElectronEngine (electron-engine.ts; the order of the layers: docs/architecture.md). Loading, listing and removing the extensions,
// their workers and their console.

import { declaredAccess } from '@shared/extensions-popover'
import { readFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { app, BrowserWindow, webContents, type ServiceWorkerMain, type Session, type WebContents } from 'electron'
import type { ExtensionInfo } from '@shared/ipc'
import { AUTH_ERRORS, readCommands } from '@shared/chrome-compat'
import { recentGesture } from '@shared/web-auth'
import { closeAuthWindows, runWebAuthFlow } from './web-auth'
import { ExtensionLedger } from './extension-ledger'
import { OptionalGrants } from './optional-grants'
import { popupAside } from './action-popup'
import { loadChecked } from './extension-load'
import { isPublicSuffix } from '@shared/party'
import { permissionsKey } from '@shared/tab-capture'
import { STORE_DIR } from './web-store-files'
import { prepareContentPreludeSafely } from './content-prelude'
import type { UpdateReport } from '@shared/web-store'
import { omniboxKeywordOf } from '@shared/omnibox'
import type { ExtensionConfig, ExtensionLogEntry, ExtensionMenuAction, ExtensionReviewAsk, WebAuthRequest } from './types'
import { t } from '@shared/i18n'
import { blockedDisabledMessage, blockedExtension } from '@shared/extension-blocklist'
import { LOG_START } from './electron-engine-base'
import { ElectronEngineNetwork } from './electron-engine-network'
import { platformOf } from '@shared/platform'
import { watchStuckWorkers } from './stuck-worker'

export abstract class ElectronEngineExtensions extends ElectronEngineNetwork {
  /** `chrome.permissions`: what each extension was granted in each profile of what its manifest lists as facultative (optional-grants.ts). */
  protected readonly optionalGrants = new OptionalGrants({
    manifestOf: (profileId, extensionId) => this.known.get(`${profileId}:${extensionId}`)?.manifest ?? undefined,
    nameOf: (profileId, extensionId) => this.known.get(`${profileId}:${extensionId}`)?.info.name ?? '',
    read: (profileId, extensionId) => this.extensionLedger().optionalGrant(profileId, extensionId),
    write: (profileId, extensionId, value) => this.extensionLedger().keepOptionalGrant(profileId, extensionId, value),
    // The same clock as a sign-in window an extension asks for: the question appears only because the person just did something.
    hadGesture: () => recentGesture(this.lastUserInput, Date.now()),
    ask: (profileId, extensionId, review, sender) => {
      if (!this.reviewHandler) return Promise.resolve(false)
      // The popup of a button is a window above the one it hangs from: the sheet goes to that window, and the popup steps aside while it is up.
      const popup = this.actionPopups.get(profileId)
      const open = popup && !popup.destroyed ? popup : undefined
      const aside = open ? popupAside(open) : undefined
      // The sheet belongs to the window of the tab that asked; a worker or a popup has none: the window of the popup, else the tab the person last used.
      const last = this.lastActivated.get(profileId)
      const pageId =
        this.pageIdOf(sender as WebContents) ??
        (open?.parent && !open.parent.isDestroyed() ? this.pagesIn(open.parent).map((wc) => this.pageByContents.get(wc.id))[0] : undefined) ??
        (last === undefined ? undefined : this.pageIdOfTabNumber(last))
      return this.reviewHandler({ profileId, mode: 'optional', extensionId, review, ...(pageId !== undefined ? { pageId } : {}), ...(aside ? { shown: aside.hide } : {}) }).finally(() => aside?.restore())
    },
    changed: (profileId, extensionId) => {
      const key = `${profileId}:${extensionId}`
      const manifest = this.known.get(key)?.manifest
      // Every rule that reads the permissions of a loaded extension reads this table: the grant counts from the next call on.
      if (this.loaded.has(key) && manifest) this.manifests.set(key, this.optionalGrants.effective(profileId, extensionId, manifest))
      // An optional `tabCapture` the person took back (or that went with the grants of the extension) ends the capture it was running: the table above is what the engine reads.
      this.tabCaptures.reconsider()
      this.extensionsChanged()
    },
    emit: (profileId, extensionId, event, set) => this.profiles.get(profileId)?.router.sendEvent(extensionId, `permissions.${event}`, set),
    note: (profileId, extensionId, message) => this.extensionTools.note(profileId, extensionId, message),
    isSuffix: isPublicSuffix
  })

  /** The pages of tabs a window holds (the interface and its layers are left out). */
  protected pagesIn(window: BrowserWindow): WebContents[] {
    const pages: WebContents[] = []
    for (const child of window.contentView.children) {
      const wc = (child as unknown as { webContents?: WebContents }).webContents
      if (wc && !wc.isDestroyed() && this.pageByContents.has(wc.id)) pages.push(wc)
    }
    return pages
  }

  async loadExtension(profileId: string, path: string): Promise<ExtensionInfo> {
    const profile = this.ensureProfile(profileId)
    // Written the way of the system: Electron keeps the text it is given, and the extension library refuses a file whose joined path (backslashes on
    // Windows) does not start with it, so `D:/…` cost the extension the icon of its notifications.
    const folder = resolve(path)
    const info = await this.loadInto(profileId, profile.session, folder)
    this.extensionPaths.add(folder)
    return info
  }

  /**
   * How many folders loaded by hand every profile created from now on loads too (see `ensureProfile`). A new profile with some of them has
   * a first extension to load at once, so its session carries the extension scripts from its creation; with none it carries none. Engine checks only.
   */
  inheritedExtensionFolders(): number {
    return this.extensionPaths.size
  }

  listExtensions(): ExtensionInfo[] {
    // The access is read from the manifest in force, which a grant made since the load has widened.
    return [...this.loaded.entries()].map(([key, info]) => ({ ...info, siteAccess: declaredAccess(this.manifests.get(key) ?? this.known.get(key)?.manifest) }))
  }

  listAllExtensions(): ExtensionInfo[] {
    return [...this.known.entries()].map(([key, entry]) => {
      const update = this.webStore.pendingUpdate(entry.info.profileId, entry.info.id)
      const granted = this.optionalGrants.granted(entry.info.profileId, entry.info.id)
      const grantedCount = granted.permissions.length + granted.origins.length
      const siteAccess = declaredAccess(this.manifests.get(key) ?? entry.manifest)
      return { ...(this.loaded.get(key) ?? entry.info), siteAccess, enabled: this.loaded.has(key), ...(update ? { update } : {}), ...(grantedCount > 0 ? { grantedCount } : {}) }
    })
  }

  disableExtensionsForSession(): void {
    this.extensionsOffForSession = true
    this.webStore.suspendForSession()
  }

  configureExtensions(config: ExtensionConfig): void {
    this.disabled = new Map(Object.entries(config.disabled).map(([profileId, ids]) => [profileId, new Set(ids)]))
    // What the person let capture the sound of a tab: a capture that is no longer allowed ends with the change, not at its next step.
    this.tabCaptureAllowed = new Map(Object.entries(config.tabCapture).map(([profileId, ids]) => [profileId, new Set(ids)]))
    this.tabCaptureOn = config.tabCaptureOn
    this.tabCaptures.reconsider()
    this.proxyPilots.configure(config.proxyPilots ?? {})
    const userScripts = this.userScripts.service.configure(config.userScripts ?? {})
    for (const [profileId, profile] of this.profiles) this.userScripts.sync(profile.session, profileId)
    this.webStore.configure({ install: config.webStoreInstall, updates: config.webStoreUpdates })
    // What changed is applied to the profiles that exist: a switched-off extension leaves the session, a switched-on one comes back.
    for (const [key, entry] of this.known) {
      const { profileId, id } = entry.info
      const profile = this.profiles.get(profileId)
      if (!profile) continue
      const off = this.turnedOff(profileId, id, entry.info.name)
      // An extension is told at the start of its contexts whether it has chrome.userScripts: a switch that changes starts it again.
      const switched = userScripts.some((change) => change.profileId === profileId && change.extensionId === id)
      if (off && this.loaded.has(key)) this.unloadExtension(profileId, id)
      else if (!off && switched && this.loaded.has(key)) {
        this.unloadExtension(profileId, id)
        this.loadInto(profileId, profile.session, entry.path).catch((error: unknown) => {
          console.error(`[engine] extension ${entry.path} could not be started again in profile ${profileId}:`, error)
          this.notice(t('engine.extension-non-reactivee', { name: entry.info.name }))
        })
      }
      else if (!off && !this.loaded.has(key)) {
        this.loadInto(profileId, profile.session, entry.path).catch((error: unknown) => {
          console.error(`[engine] extension ${entry.path} could not be switched on in profile ${profileId}:`, error)
          this.notice(t('engine.extension-non-reactivee', { name: entry.info.name }))
        })
      }
    }
  }

  onExtensionReview(handler: (ask: ExtensionReviewAsk) => Promise<boolean>): void {
    this.reviewHandler = handler
  }

  onExtensionProxyAllowed(handler: (profileId: string, extensionId: string, name: string) => void): void {
    this.proxyAllowedHandler = handler
  }

  onExtensionNotice(listener: (message: string) => void): void {
    this.noticeListeners.push(listener)
  }

  onExtensionsChanged(listener: () => void): void {
    this.changeListeners.push(listener)
  }

  protected extensionsChanged(): void {
    for (const listener of this.changeListeners) listener()
  }

  onExtensionForgotten(listener: (profileId: string, extensionId: string, removed: boolean) => void): void {
    this.forgottenListeners.push(listener)
  }

  /** The extension is gone from the profile (uninstalled, its folder forgotten), or is no longer the one that was chosen (its folder asks for other things, or comes back under another identifier). `removed`: the person took it away. */
  protected extensionForgotten(profileId: string, extensionId: string, removed = false): void {
    for (const listener of this.forgottenListeners) {
      try {
        listener(profileId, extensionId, removed)
      } catch (error) {
        // What the person allowed it is not kept for the sake of a listener that fails: the others are told.
        console.error('[engine] a listener of the extensions that left failed:', error)
      }
    }
  }

  onExtensionMenu(listener: (action: ExtensionMenuAction, profileId: string, extensionId: string) => void): void {
    this.menuListeners.push(listener)
  }

  async uninstallExtension(profileId: string, extensionId: string): Promise<void> {
    await this.webStore.uninstall(profileId, extensionId)
    // What it had chosen of its static rulesets goes with it: installed again, its manifest decides.
    const ses = this.profiles.get(profileId)?.session
    if (ses) this.extensionNets.get(ses)?.forget(extensionId)
    // So does what the person granted it on request: installed again, it asks again.
    this.optionalGrants.forget(profileId, extensionId)
    this.extensionLedger().keepShowRules(profileId, extensionId, undefined)
    this.userScripts.service.forget(profileId, extensionId)
    this.known.delete(`${profileId}:${extensionId}`)
    this.extensionForgotten(profileId, extensionId, true)
    this.extensionsChanged()
  }

  checkExtensionUpdates(): Promise<UpdateReport> {
    return this.webStore.checkUpdates()
  }

  reviewExtensionUpdate(profileId: string, extensionId: string): Promise<'updated' | 'declined' | 'none'> {
    return this.webStore.reviewUpdate(profileId, extensionId)
  }

  /** Switched off by the person in this profile, or on the block list embedded in the application (every profile, whatever the settings say). */
  protected isDisabled(profileId: string, extensionId: string): boolean {
    return this.disabled.get(profileId)?.has(extensionId) === true || blockedExtension(extensionId) !== undefined
  }

  /** The block list's extensions the person was already told about in this run of the application: they are told once, not for each profile and each load. */
  private readonly blockedTold = new Set<string>()

  /** `isDisabled`, and the person is told (once) when it is the block list that turns the extension off. `name` is how the extension is called. */
  protected turnedOff(profileId: string, extensionId: string, name: string): boolean {
    const blocked = blockedExtension(extensionId)
    if (blocked && !this.blockedTold.has(extensionId)) {
      this.blockedTold.add(extensionId)
      this.notice(blockedDisabledMessage(blocked, name))
    }
    return this.isDisabled(profileId, extensionId)
  }

  protected notice(message: string): void {
    for (const listener of this.noticeListeners) listener(message)
  }

  protected menuAction(action: ExtensionMenuAction, profileId: string, extensionId: string): void {
    for (const listener of this.menuListeners) listener(action, profileId, extensionId)
  }

  protected extensionLedger(): ExtensionLedger {
    this.ledger ??= new ExtensionLedger(join(app.getPath('userData'), 'extension-versions.json'))
    return this.ledger
  }

  /** Takes an extension out of a profile's session; its files stay. */
  protected unloadExtension(profileId: string, extensionId: string): void {
    const extensions = this.profiles.get(profileId)?.session.extensions
    if (extensions?.getExtension(extensionId)) extensions.removeExtension(extensionId)
  }

  /**
   * An extension left the session of a profile (switched off, removed, or about to be replaced by its update): it is no longer loaded there, and its
   * manifest goes with it. What a call may do is read from that manifest: kept, a page of the extension that outlives it would still be answered,
   * and the table would grow with every extension ever loaded.
   */
  protected forgetLoaded(profileId: string, extensionId: string): void {
    this.loaded.delete(`${profileId}:${extensionId}`)
    this.manifests.delete(`${profileId}:${extensionId}`)
    this.forgetLifecycle(profileId, extensionId)
  }

  extensionPopupCount(): number {
    return this.popupCount
  }

  runningExtensionWorkers(): string[] {
    return [...this.profiles.values()].flatMap((p) => Object.values(p.session.serviceWorkers.getAllRunning()).map((w) => w.scope))
  }

  heldWorkerCount(): number {
    return this.heldWorkers
  }

  holdWorker(extensionId: string, profileId: string): () => void {
    const profile = this.profiles.get(profileId)
    const scope = `chrome-extension://${extensionId}/`
    let task: { end(): void } | null = null
    let released = false
    this.heldWorkers++
    const start = (worker: ServiceWorkerMain) => {
      if (released || worker.isDestroyed()) return
      task = worker.startTask()
    }
    const running = [...this.extensionWorkers].find((w) => !w.isDestroyed() && w.scope === scope && this.workerProfile.get(w) === profileId)
    if (running) start(running)
    else if (profile && !this.hasNoWorker(profileId, extensionId)) {
      profile.session.serviceWorkers.startWorkerForScope(scope).then(start, (error: unknown) => console.warn(`[engine] cannot hold the worker of ${extensionId}:`, error))
    }
    return () => {
      if (released) return
      released = true
      this.heldWorkers--
      task?.end()
    }
  }

  webAuthFlow(profileId: string, request: WebAuthRequest): Promise<string> {
    const profile = this.profiles.get(profileId)
    if (!profile) return Promise.reject(new Error('No such profile'))
    // A window that asks for a login appears only because the user just did something: an extension cannot put one in front of them on its own.
    if (request.interactive && !recentGesture(this.lastUserInput, Date.now())) return Promise.reject(new Error(AUTH_ERRORS.interactionRequired))
    // The same answer as without a gesture: the extension may ask again once the person is back.
    if (request.interactive && this.extensionWindowHidden?.(profileId)) {
      console.warn('[extensions] refused a sign-in window: the lock hides its profile')
      return Promise.reject(new Error(AUTH_ERRORS.interactionRequired))
    }
    return runWebAuthFlow(profile.session, request)
  }

  setExtensionWindowLock(hidden: (profileId: string, windowId?: number) => boolean): void {
    this.extensionWindowHidden = hidden
  }

  closeLockedExtensionWindows(): void {
    for (const [profileId, popup] of this.actionPopups) {
      if (!popup.destroyed && this.extensionWindowHidden?.(profileId, popup.parent?.id)) popup.destroy()
    }
    closeAuthWindows((ses) => [...this.profiles].some(([profileId, profile]) => profile.session === ses && this.extensionWindowHidden?.(profileId) === true))
  }

  onExtensionConsole(listener: (entry: ExtensionLogEntry) => void): void {
    this.consoleListeners.push(listener)
    for (const { session: ses } of this.profiles.values()) this.watchWorkerConsole(ses)
  }

  /** A session kept on disk only: the state it mends comes from a registration read back from there (stuck-worker.ts). */
  protected watchStuckWorkers(ses: Session): void {
    const pages = (): WebContents[] => webContents.getAllWebContents().filter((contents) => !contents.isDestroyed() && contents.session === ses)
    watchStuckWorkers(ses.serviceWorkers, pages, false)
  }

  /**
   * Hears the warnings and errors of the service workers of a session, for whoever asked (`onExtensionConsole`; only the engine tests do). Without
   * a listener the session is not listened to at all: every message of every site's worker would otherwise be carried to the main process for nothing.
   */
  protected watchWorkerConsole(ses: Session): void {
    if (this.consoleListeners.length === 0 || this.consoleSessions.has(ses)) return
    this.consoleSessions.add(ses)
    ses.serviceWorkers.on('console-message', (_e, details) => {
      if (details.level < 2) return
      const entry: ExtensionLogEntry = {
        level: details.level === 2 ? 'warning' : 'error',
        message: details.message,
        sourceUrl: details.sourceUrl
      }
      for (const listener of this.consoleListeners) listener(entry)
    })
  }

  /**
   * An extension is about to be loaded into this profile's session (by the engine, or by the Web Store through its host): the preload scripts
   * that extensions need go into the session now, before the extension's worker can start. Idempotent; a session that never loads one has none.
   */
  protected prepareExtensions(profileId: string): void {
    this.profiles.get(profileId)?.runtime.activate()
  }

  protected async loadInto(profileId: string, ses: Session, path: string): Promise<ExtensionInfo> {
    this.prepareExtensions(profileId)
    // An extension of the Web Store gets the few lines that give its content scripts chrome.storage.sync (see content-prelude.ts); a folder the user loaded is left as it is.
    let extension: Electron.Extension
    try {
      if (path.startsWith(`${join(app.getPath('userData'), STORE_DIR)}${sep}`)) await prepareContentPreludeSafely(path)
      // A folder is held to the bound of the review sheet like a package of the Web Store: the engine would apply the whole of a longer manifest.
      extension = await loadChecked(path, { readManifest: (folder) => this.readManifest(folder), load: (folder) => ses.extensions.loadExtension(folder, { allowFileAccess: false }) })
    } catch (error) {
      // The Extensions page says why a folder is not loaded: the sentence is kept (and written in the journal) before the caller deals with the rejection.
      this.extensionTools.failed(profileId, path, this.extensionLedger().idOfPath(path), error)
      throw error
    }
    this.extensionTools.loaded(profileId, path)
    return this.registerLoaded(profileId, extension)
  }

  /** Takes the folder out of every profile and forgets it: an extension the user removed from the Extensions page (the files are not touched). */
  protected forgetExtensionFolder(path: string): void {
    this.extensionPaths.delete(path)
    for (const [key, entry] of [...this.known]) {
      if (entry.path !== path) continue
      this.unloadExtension(entry.info.profileId, entry.info.id)
      this.known.delete(key)
      this.loaded.delete(key)
      this.extensionForgotten(entry.info.profileId, entry.info.id, true)
    }
    this.forgetRouteOfFolder(path)
    this.extensionsChanged()
  }

  /**
   * A folder that did not load in this launch is in no profile, but the route its extension set stays in the settings: the ledger gives its
   * identifier. A profile where the same extension still comes from somewhere else keeps it.
   */
  private forgetRouteOfFolder(path: string): void {
    const id = this.extensionLedger().idOfPath(path)
    if (id === undefined || [...this.extensionPaths].some((other) => this.extensionLedger().idOfPath(other) === id)) return
    for (const profileId of this.proxyPilots.profilesOf(id)) {
      if (!this.known.has(`${profileId}:${id}`)) this.extensionForgotten(profileId, id, true)
    }
  }

  /**
   * Records an extension a session has loaded, whoever loaded it: the engine (a folder, a stored extension) or the Web Store library
   * (an install, an update). Called for the session's `extension-loaded` event and after a load; the second call changes nothing.
   */
  protected registerLoaded(profileId: string, extension: Electron.Extension): ExtensionInfo {
    const key = `${profileId}:${extension.id}`
    const already = this.loaded.get(key)
    if (already && already.version === extension.version) return already
    const sidePanelPath = (extension.manifest as { side_panel?: { default_path?: string } }).side_panel?.default_path
    const commands = readCommands(extension.manifest, platformOf(process.platform))
    // The manifest the access rules read: with what the person granted this extension in this profile, on its request.
    this.manifests.set(key, this.optionalGrants.effective(profileId, extension.id, extension.manifest as { permissions?: unknown; host_permissions?: unknown; omnibox?: unknown; background?: unknown }))
    const source = extension.path.startsWith(`${join(app.getPath('userData'), STORE_DIR)}${sep}`) ? 'store' : 'unpacked'
    // A folder is whatever its files say today: one that comes back asking for other things, or under another identifier, is not the extension the person chose (the updates of the
    // Web Store have a review of their own).
    if (source === 'unpacked') this.forgetIfNotTheSame(profileId, extension)
    const omniboxKeyword = omniboxKeywordOf(extension.manifest)
    // A translated short name (`__MSG_…__`) is not resolved by the engine: the name is used then.
    const short = (extension.manifest as { short_name?: unknown }).short_name
    const shortName = typeof short === 'string' && short.trim() !== '' && !short.startsWith('__MSG_') && short !== extension.name ? short.slice(0, 80) : undefined
    const info: ExtensionInfo = { id: extension.id, name: extension.name, ...(shortName ? { shortName } : {}), version: extension.version, profileId, source, enabled: true, ...(sidePanelPath ? { sidePanelPath } : {}), ...(commands.length > 0 ? { commands } : {}), ...(omniboxKeyword ? { omniboxKeyword } : {}) }
    this.loaded.set(key, info)
    this.known.set(key, { info, path: extension.path, manifest: extension.manifest })
    // Its static rulesets are read, and its rules are applied by the hooks of the session from now on (extension-net.ts).
    const ses = this.profiles.get(profileId)?.session
    if (ses) this.extensionNets.get(ses)?.add(extension.id, extension.path, extension.manifest)
    if (source === 'unpacked') this.extensionLedger().rememberPath(extension.path, extension.id)
    this.announceLifecycle(profileId, extension.id, extension.version)
    this.extensionsChanged()
    return info
  }

  /** What the person allowed an extension of a folder is gone when the folder asks for other permissions than the copy that was known, and for the old identifier when the folder has another. */
  private forgetIfNotTheSame(profileId: string, extension: Electron.Extension): void {
    const before = this.known.get(`${profileId}:${extension.id}`)
    const was = before === undefined ? null : permissionsKey(before.manifest)
    if (was !== null && was !== permissionsKey(extension.manifest)) this.extensionForgotten(profileId, extension.id)
    for (const other of this.known.values()) {
      if (other.info.profileId === profileId && other.path === extension.path && other.info.id !== extension.id) this.extensionForgotten(profileId, other.info.id)
    }
  }

  /**
   * An extension of a profile that is switched off there is not loaded. Its id is known before the load for a stored extension (its
   * folder is named after it) and for a folder that was loaded before (the ledger remembers it); a folder loaded for the first time
   * is loaded, and unloaded at once by the `extension-loaded` handler if it turns out to be switched off.
   */
  protected loadFirst(profileId: string, ses: Session, path: string, knownId: string | undefined): Promise<void> {
    if (knownId !== undefined && this.isDisabled(profileId, knownId)) {
      const placeholder = this.placeholder(profileId, knownId, path)
      // Told only when the block list is what turned it off (it says nothing of an extension the person switched off).
      this.turnedOff(profileId, knownId, placeholder.name)
      this.known.set(`${profileId}:${knownId}`, this.known.get(`${profileId}:${knownId}`) ?? { info: placeholder, path, manifest: this.readManifest(path) })
      this.extensionsChanged()
      return Promise.resolve()
    }
    return this.loadInto(profileId, ses, path).then(
      () => undefined,
      (error: unknown) => console.error(`[engine] extension ${path} failed to load in profile ${profileId}:`, error)
    )
  }

  /** What Settings shows for an extension that has not been loaded in this process: its name and version from its manifest. */
  protected placeholder(profileId: string, id: string, path: string): ExtensionInfo {
    const manifest = this.readManifest(path) as { name?: unknown; version?: unknown } | null
    const text = (value: unknown, fallback: string): string => (typeof value === 'string' && value.trim() !== '' ? value.slice(0, 80) : fallback)
    const source = path.startsWith(`${join(app.getPath('userData'), STORE_DIR)}${sep}`) ? 'store' : 'unpacked'
    return { id, name: text(manifest?.name, id), version: text(manifest?.version, ''), profileId, source, enabled: false }
  }

  private readManifest(path: string): unknown {
    try {
      return JSON.parse(readFileSync(join(path, 'manifest.json'), 'utf8')) as unknown
    } catch (error) {
      console.warn(`[engine] the manifest of ${path} cannot be read:`, (error as Error).message)
      return null
    }
  }

  /** Diagnostics (LUCIUM_EXT_LOG=1): everything extension service workers and extension pages print, and the life of the workers. */
  protected logExtensionActivity(ses: Session): void {
    const levels = ['verbose', 'info', 'warning', 'error']
    const t = () => `+${((Date.now() - LOG_START) / 1000).toFixed(1)}s`
    ses.serviceWorkers.on('console-message', (_e, details) => {
      console.log(`${t()} [ext-worker ${levels[details.level] ?? details.level}] ${details.message} (${details.sourceUrl}:${details.lineNumber})`)
    })
    ses.serviceWorkers.on('running-status-changed', ({ runningStatus, versionId }) => {
      const scope = ses.serviceWorkers.getWorkerFromVersionID(versionId)?.scope ?? `version ${versionId}`
      if (scope.startsWith('chrome-extension://') || scope.startsWith('version')) console.log(`${t()} [ext-worker ${runningStatus}] ${scope}`)
    })
    ses.on('extension-loaded', (_e, extension) => console.log(`${t()} [ext] loaded ${extension.name} ${extension.version} (${extension.id})`))
    app.on('web-contents-created', (_e, wc) => {
      if (wc.session !== ses) return
      wc.on('console-message', (event) => {
        if (!wc.getURL().startsWith('chrome-extension://')) return
        console.log(`${t()} [ext-page ${event.level}] ${event.message} (${wc.getURL().slice(0, 80)})`)
      })
      wc.on('did-fail-load', (_ev, code, description, url) => {
        if (url.startsWith('chrome-extension://')) console.log(`[ext-page] load failed ${code} ${description} ${url}`)
      })
    })
  }

  protected pageIdOf(webContents: WebContents): string | undefined {
    for (const [id, page] of this.pages) if (page.webContents === webContents) return id
    return undefined
  }

  /** The window an extension of this profile means by `windowId` (or by the focused one), if it shows a tab of the profile. */
  protected windowOfProfile(profileId: string, windowId: unknown): BrowserWindow | undefined {
    const wanted = typeof windowId === 'number' && windowId > 0 ? windowId : BrowserWindow.getFocusedWindow()?.id
    if (wanted === undefined) return undefined
    for (const meta of this.tabMeta.values()) if (meta.profileId === profileId && !meta.win.isDestroyed() && meta.win.id === wanted) return meta.win
    return undefined
  }
}
