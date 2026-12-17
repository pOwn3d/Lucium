// The part of electron-chrome-extensions that Lucium has to reach into: its message router. The library keeps it private, and
// three things need it: taking back the chrome.* APIs it implements badly (native messaging), rewriting what it accepts
// (chrome://newtab), and delivering events it never sends (commands). Everything that touches its internals is in this file, and
// a change of shape fails loudly when a profile is created, so a library update cannot silently bring back what was taken away.

import type { ContextMenuParams, WebContents } from 'electron'
import type { ElectronChromeExtensions } from 'electron-chrome-extensions'
import { actionBarStateFor, withDisabled } from '@shared/action-state'
import { tabMoves } from '@shared/tab-order'
import { iconClickTab } from '@shared/action-window'
import {
  accessOf,
  alreadyGranted,
  notGranted,
  extensionNavigableUrl,
  hasHostAccess,
  libraryCallError,
  libraryEventArgs,
  libraryResult,
  tabMatchesQuery,
  visibleTab,
  windowFilterOf,
  type AccessContext,
  type ActiveTabGrants,
  type ExtensionAccess
} from '@shared/extension-access'
import { isRecord } from '@shared/record'

export interface EceHandler {
  /** `sender` is the WebContents of an extension page, or the service worker. */
  callback: (event: { extension?: { id: string; manifest?: unknown }; sender?: unknown }, ...args: unknown[]) => unknown
}

/** A listener as the library's routing records it: a frame (`host`, the web contents of the page that asked) or a service worker (no sender kept). */
export interface EceListener {
  type?: unknown
  extensionId?: unknown
  host?: unknown
}

/** A message about a listener as Electron delivers it: from a page (`sender`) or from a service worker (`serviceWorker`). */
interface EceListenerMessage {
  type?: unknown
  sender?: unknown
  serviceWorker?: unknown
}

type EceListenerReceiver = (event: EceListenerMessage, extensionId: string, eventName: string) => unknown

export interface EceDelegate {
  onAddListener: EceListenerReceiver
  onRemoveListener: EceListenerReceiver
}

export interface EceRouter {
  /** The API handlers by name ("tabs.create"), as the library registered them. */
  handlers: Map<string, EceHandler>
  /** Sends an event to the listeners of an extension (all extensions when the id is undefined), waking its worker if needed. */
  sendEvent(extensionId: string | undefined, eventName: string, ...args: unknown[]): void
  /** Records a listener of `eventName` for the extension the message names (`crx-add-listener`, sent by `window.electron.addExtensionListener`). */
  addListener(listener: EceListener, extensionId: string, eventName: string): void
  /** Forgets one (`crx-remove-listener`). */
  removeListener(listener: EceListener, extensionId: string, eventName: string): void
  /** What receives the two messages above for every profile, and makes the listener handed to `addListener` and `removeListener`. */
  delegate: EceDelegate
  /** How `sendEvent` starts the worker of an extension for an event: set by Lucium (`installWorkerStart`), called only by the patched library. */
  startWorker?: (scope: string, extensionId: string, eventName: string) => Promise<{ send(channel: string, ...args: unknown[]): void }>
}

/** What the library throws when a message names an extension the session no longer has (electron-chrome-extensions, ExtensionRouter). */
const NOT_REGISTERED = /extension not registered in session/

export function routerOf(extensions: ElectronChromeExtensions): EceRouter {
  const router = (extensions as unknown as { ctx?: { router?: Partial<EceRouter> } }).ctx?.router
  if (!router || !(router.handlers instanceof Map) || typeof router.sendEvent !== 'function') {
    throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  }
  return router as EceRouter
}

/**
 * Hands the library the way Lucium starts the worker of an extension for an event (worker-start.ts). Its `sendEvent` calls it only with the patch
 * (patches/electron-chrome-extensions@4.10.0.patch): without it, a burst of events to a worker that is starting loses all but the first. Call it
 * before anything wraps `sendEvent`. Answers false, with a line in the log, when the installed library does not call it (a new version, a patch
 * that no longer applies, an install not redone since the patch changed): the events go on as the library sends them.
 */
export function installWorkerStart(router: Pick<EceRouter, 'sendEvent' | 'startWorker'>, start: NonNullable<EceRouter['startWorker']>, warn: (message: string) => void = console.warn): boolean {
  router.startWorker = start
  if (Function.prototype.toString.call(router.sendEvent).includes('this.startWorker(')) return true
  warn('[extensions] electron-chrome-extensions does not call the worker start of Lucium (patches/electron-chrome-extensions@4.10.0.patch): run pnpm install')
  return false
}

/**
 * Adds entries to the menu a right-click on an extension's toolbar icon opens (after the entries the extension made itself). The menu
 * is built by `store.buildMenuItems` of the library; a change of shape fails loudly, like the router's.
 */
export function extendActionMenu<T>(extensions: ElectronChromeExtensions, extra: (extensionId: string) => T[]): void {
  const store = (extensions as unknown as { ctx?: { store?: { buildMenuItems?: unknown } } }).ctx?.store
  if (!store || typeof store.buildMenuItems !== 'function') throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  const original = store.buildMenuItems as (extensionId: string, menuType: string) => T[]
  store.buildMenuItems = (extensionId: string, menuType: string): T[] => {
    const items = original.call(store, extensionId, menuType)
    return menuType === 'browser_action' || menuType === 'action' ? [...items, ...extra(extensionId)] : items
  }
}

/**
 * Its native messaging reads the host manifests another browser registered (and starts the hosts they name), cannot frame a message that arrives in
 * several chunks and crashes the main process on one that is too large. Lucium handles `runtime.connectNative` and
 * `runtime.sendNativeMessage` itself (see shell/native-messaging.ts), so the library's handlers are removed.
 */
export const LIBRARY_NATIVE_MESSAGING = ['runtime.connectNative', 'runtime.disconnectNative', 'runtime.sendNativeMessage'] as const

/** Removes handlers. Throws when one is not there: the library changed, and what we meant to take away may still be reachable. */
export function revokeHandlers(router: Pick<EceRouter, 'handlers'>, names: readonly string[]): void {
  for (const name of names) {
    if (!router.handlers.has(name)) throw new Error(`electron-chrome-extensions has no "${name}" handler any more: check src/main/engine/ece-router.ts`)
    router.handlers.delete(name)
  }
}

/**
 * `chrome.action.setIcon({ imageData })` for a Manifest V3 extension. The library's preload throws the image away ("not yet supported") and still sends the call,
 * and its handler then replaces the icon of the extension by an empty one: the toolbar icon is gone (ColorZilla, Stylus and every extension that draws its icon).
 * The shims (src/preload/extension-shims.ts) hand the images over as data URLs in `path`, the one field the library lets through; they are turned back into
 * `imageData` here, which is what the library's `crx://extension-icon` answer reads. A call with nothing to draw leaves the icon as it is.
 */
export function keepActionIcon(router: Pick<EceRouter, 'handlers'>): void {
  const isImage = (value: unknown): value is string => typeof value === 'string' && value.startsWith('data:image/')
  wrapHandler(router, 'browserAction.setIcon', (original) => (event, ...args) => {
    const details = isRecord(args[0]) ? args[0] : {}
    const { path, imageData, ...rest } = details
    const drawn = isRecord(path) ? Object.fromEntries(Object.entries(path).filter(([, value]) => isImage(value))) : isImage(path) ? { 19: path } : undefined
    if (drawn && Object.keys(drawn).length > 0) return original(event, { ...rest, imageData: drawn }, ...args.slice(1))
    // A path of the extension's own files, or an image the library already holds as data (Manifest V2): as it was sent.
    if (path !== undefined || imageData !== undefined) return original(event, details, ...args.slice(1))
    return undefined
  })
}

/**
 * What `chrome.action` reads back. The library answers `undefined` for what was never set (and for a tab that was given something else), and the popup as it was
 * written; the extension platform answers an empty badge, a transparent colour, the name of the extension as its title, and the whole address of the popup.
 */
export function answerActionGetters(router: Pick<EceRouter, 'handlers'>): void {
  const getter = (name: string, shape: (value: unknown, extension: { id: string; manifest?: unknown }) => unknown): void => {
    wrapHandler(router, `browserAction.${name}`, (original) => async (event, ...args) => {
      const details = isRecord(args[0]) ? args[0] : {}
      let value = await original(event, details)
      // What was not set for this tab is what was set for every tab.
      if (value === undefined && details['tabId'] !== undefined) value = await original(event, {})
      return event.extension ? shape(value, event.extension) : value
    })
  }
  getter('getBadgeText', (value) => value ?? '')
  getter('getBadgeBackgroundColor', (value) => value ?? [0, 0, 0, 0])
  getter('getTitle', (value, extension) => value ?? (isRecord(extension.manifest) ? extension.manifest['name'] : undefined) ?? '')
  getter('getPopup', (value, extension) => {
    const base = `chrome-extension://${extension.id}/`
    return typeof value === 'string' && value !== '' && URL.canParse(value, base) ? new URL(value, base).href : ''
  })
}

/**
 * `chrome.notifications`: the library lists the ids in an array, says nothing for `clear`, changes nothing on screen for `update`, and gives every notification
 * created without an id the same one. The extension platform answers an object, whether there was such a notification, shows the new content, and makes an id.
 */
export function answerNotifications(extensions: ElectronChromeExtensions, newId: () => string): void {
  const registry = (extensions as unknown as { api?: { notifications?: { registry?: unknown } } }).api?.notifications?.registry
  if (!(registry instanceof Map)) throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  const shown = registry as Map<string, { removeAllListeners(event?: string): unknown; close(): void }>
  const router = routerOf(extensions)
  // The options each notification was made with, to make it again with what `update` changes. The library keys them `<extension>-<id>`.
  const options = new Map<string, Record<string, unknown>>()
  const keyOf = (event: { extension?: { id: string } }, id: unknown): string => `${event.extension?.id}-${String(id)}`
  let create: EceHandler['callback'] | undefined

  wrapHandler(router, 'notifications.create', (original) => {
    create = original
    return async (event, ...args) => {
      const named = typeof args[0] === 'string' && args[0] !== ''
      const id = named ? (args[0] as string) : newId()
      const wanted = typeof args[0] === 'string' ? args[1] : args[0]
      const replaced = shown.get(keyOf(event, id))
      const made = await original(event, id, wanted)
      // The `close` of the one this replaces can come later, and its listener would take the new one out of the library's list.
      replaced?.removeAllListeners('close')
      if (isRecord(wanted)) options.set(keyOf(event, id), wanted)
      return made
    }
  })
  wrapHandler(router, 'notifications.getAll', (original) => async (event) => {
    const ids = await original(event)
    return Array.isArray(ids) ? Object.fromEntries(ids.map((id) => [String(id), true])) : ids
  })
  wrapHandler(router, 'notifications.clear', (original) => async (event, ...args) => {
    const key = keyOf(event, args[0])
    const current = shown.get(key)
    options.delete(key)
    if (!current) return false
    // The library forgets a notification on its `close` event, which Electron does not guarantee and which comes late or never off macOS: what is cleared
    // is taken out here, and the extension is told here (`byUser` false, as Chrome says it for a clear).
    current.removeAllListeners('close')
    await original(event, ...args)
    shown.delete(key)
    router.sendEvent(event.extension?.id, 'notifications.onClosed', args[0], false)
    return true
  })
  wrapHandler(router, 'notifications.update', () => async (event, ...args) => {
    const [id, changes] = args
    const key = keyOf(event, id)
    const current = shown.get(key)
    const known = options.get(key)
    if (!current || !known) return false
    const next = { ...known, ...(isRecord(changes) ? changes : {}) }
    // The old one leaves without a word: the extension did not close it, and its `close` would take the new one out of the library's list.
    current.removeAllListeners()
    current.close()
    shown.delete(key)
    await create!(event, id, next)
    options.set(key, next)
    return true
  })
}

/** The context menu items the library keeps, by extension then by item id. The library keeps them private; a change of shape fails loudly. */
function contextMenuItemsOf(extensions: ElectronChromeExtensions): Map<string, Map<unknown, Record<string, unknown>>> {
  const menus = (extensions as unknown as { api?: { contextMenus?: { menus?: unknown } } }).api?.contextMenus?.menus
  if (!(menus instanceof Map)) throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  return menus as Map<string, Map<unknown, Record<string, unknown>>>
}

/** What `chrome.contextMenus.update` can change in an item (its id and its owner are not among them). */
const UPDATABLE_MENU_PROPERTIES = ['type', 'title', 'checked', 'contexts', 'enabled', 'visible', 'parentId', 'documentUrlPatterns', 'targetUrlPatterns'] as const

/**
 * `chrome.contextMenus.update(id, properties)`: the library does nothing for it, and an extension that keeps its menu in step with the page (OneTab) keeps the
 * entries it first made. The item changes where it is, so the order of the menu stays. Throws, as the API does, when the extension has no such item.
 */
export function updateContextMenuItem(extensions: ElectronChromeExtensions, extensionId: string, menuItemId: unknown, properties: unknown): void {
  const items = contextMenuItemsOf(extensions).get(extensionId)
  const item = items?.get(menuItemId)
  if (!items || !item) throw new Error(`Cannot find menu item with id ${String(menuItemId)}`)
  const patch = isRecord(properties) ? properties : {}
  const next = { ...item }
  for (const key of UPDATABLE_MENU_PROPERTIES) if (key in patch && patch[key] !== undefined) next[key] = patch[key]
  items.set(menuItemId, next)
}

/**
 * The entries the extensions of a page's profile put in its right-click menu (`chrome.contextMenus`). The library builds them for a page of its own
 * session only, so a page never lists the entries of another profile's extensions. It also keys the entries it is building by the id the extension
 * gave them, across extensions: two extensions that both call an entry "open" get the last one's entry twice, and a click reaches the wrong
 * extension. They are built one extension at a time here. An extension whose entries the library cannot build (properties Electron refuses)
 * costs the page its entries and is logged, not the whole menu.
 */
export function extensionMenuItems<T>(extensions: ElectronChromeExtensions, contents: WebContents, params: ContextMenuParams, warn: (message: string) => void): T[] {
  return extensionMenuGroups<T>(extensions, contents, params, warn).flat()
}

/** The same entries, one list per extension that has some (the menu drawn by Lucium puts more than three extensions under one submenu). */
export function extensionMenuGroups<T>(extensions: ElectronChromeExtensions, contents: WebContents, params: ContextMenuParams, warn: (message: string) => void): T[][] {
  const api = (extensions as unknown as { api?: { contextMenus?: { menus?: unknown } } }).api?.contextMenus
  if (!api || !(api.menus instanceof Map)) {
    // A right-click must still open the menu of the page: the entries of the extensions are what is lost, and every profile's first menu says why.
    warn('[extensions] electron-chrome-extensions changed its internals, the entries of the extensions are not in the menu of the page: update src/main/engine/ece-router.ts')
    return []
  }
  const all = api.menus as Map<string, unknown>
  const items: T[][] = []
  try {
    for (const [extensionId, own] of [...all]) {
      api.menus = new Map([[extensionId, own]])
      try {
        const group = extensions.getContextMenuItems(contents, params) as unknown as T[]
        if (group.length > 0) items.push(group)
      } catch (error) {
        warn(`[extensions] the entries of ${extensionId} could not be added to the menu of the page: ${(error as Error).message}`)
      }
    }
  } finally {
    api.menus = all
  }
  return items
}

/** Replaces a handler by a function of the original one. */
export function wrapHandler(router: Pick<EceRouter, 'handlers'>, name: string, wrap: (original: EceHandler['callback']) => EceHandler['callback']): void {
  const handler = router.handlers.get(name)
  if (!handler) throw new Error(`electron-chrome-extensions has no "${name}" handler any more: check src/main/engine/ece-router.ts`)
  handler.callback = wrap(handler.callback)
}

/**
 * The menu of an extension's toolbar icon (right click) lists what the extension added for it (`contextMenus` with `browser_action`);
 * the library asks `ctx.store.buildMenuItems` for those entries. Lucium puts its own after them (pin to the bar, unpin): `extra`
 * answers with ready-made menu items. Throws when the library keeps that function somewhere else, like the router above.
 */
export function addActionMenuItems(extensions: ElectronChromeExtensions, extra: (extensionId: string) => unknown[]): void {
  const store = (extensions as unknown as { ctx?: { store?: { buildMenuItems?: (extensionId: string, menuType: string) => unknown[] } } }).ctx?.store
  const original = store?.buildMenuItems
  if (!store || typeof original !== 'function') throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  store.buildMenuItems = (extensionId, menuType) => {
    const items = original.call(store, extensionId, menuType)
    return menuType === 'browser_action' ? [...(Array.isArray(items) ? items : []), ...extra(extensionId)] : items
  }
}

/**
 * The window the library takes for the one the user is in (`windows.getCurrent`, `tabs.query({ currentWindow })`, the window of `tabs.create` and of `action.openPopup`
 * when none is named) is the last one it saw take the focus, and it only watches the windows it already knows, that is, the ones that have a page of its profile. A window
 * that took the focus before its first page (a new window the user starts working in) is never seen, and every extension of the profile then answers for the window that
 * had the focus before: a popup that reads "the current tab" gets the tab of another window. `follow(windowId)` tells the library about the window the application knows
 * the user is in, and says nothing for a window the profile has no page in (its extensions would learn the number of a window that is not theirs). Throws, like the
 * router's, when the library keeps what this needs somewhere else.
 */
export function windowFocusOf(extensions: ElectronChromeExtensions): { follow(windowId: number): void } {
  interface Store {
    getWindowById?: unknown
    lastFocusedWindowId?: unknown
  }
  const library = extensions as unknown as { ctx?: { store?: Store; router?: Pick<EceRouter, 'sendEvent'> }; api?: { windows?: { onFocusChanged?: unknown } } }
  const store = library.ctx?.store
  const router = library.ctx?.router
  const windows = library.api?.windows
  if (!store || typeof store.getWindowById !== 'function' || !windows || typeof windows.onFocusChanged !== 'function') {
    throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  }
  const knows = store.getWindowById.bind(store) as (windowId: number) => unknown
  const original = windows.onFocusChanged.bind(windows) as (windowId: number) => void
  /** The extensions were told that no window of the application has the focus (`WINDOW_ID_NONE`). */
  let away = false
  // Called as `this.onFocusChanged(...)` by the library's own listener of each window: the instance's property is what it reaches.
  const changed = (windowId: number): void => {
    const back = away
    away = false
    // The library says nothing of the window it already has: coming back to it from another application is a change all the same.
    if (back && store.lastFocusedWindowId === windowId) router?.sendEvent(undefined, 'windows.onFocusChanged', windowId)
    else original(windowId)
  }
  ;(windows as { onFocusChanged: (windowId: number) => void }).onFocusChanged = changed
  return {
    follow(windowId) {
      if (windowId === WINDOW_ID_NONE) {
        // Only a profile that has had a window has something to leave. "The current window" stays the one the user was in.
        if (away || typeof store.lastFocusedWindowId !== 'number') return
        away = true
        router?.sendEvent(undefined, 'windows.onFocusChanged', WINDOW_ID_NONE)
        return
      }
      // The library does nothing when it already has this window, and tells the extensions (windows.onFocusChanged) when it does not.
      if (knows(windowId)) changed(windowId)
    }
  }
}

/** `chrome.windows.WINDOW_ID_NONE`: no window of the application has the focus. */
export const WINDOW_ID_NONE = -1

/** A frame as a navigation event needs it (`WebFrameMain`). */
export interface NavigationFrame {
  frameTreeNodeId: number
  top: NavigationFrame | null
  parent: NavigationFrame | null
}

/** A tab as the library keeps it (a `WebContents`), for what the events below read of it. */
interface ObservedTab {
  id: number
  isDestroyed(): boolean
  on(event: string, listener: (...args: never[]) => void): unknown
  getZoomFactor?(): number
  setZoomFactor?(factor: number): void
  setZoomLevel?(level: number): void
}

interface ObservedWindow {
  id: number
  isDestroyed(): boolean
  getBounds(): unknown
  on(event: string, listener: () => void): unknown
  once(event: string, listener: () => void): unknown
}

type Say = (event: string, details: unknown) => void
type Navigated = (tab: ObservedTab, ...args: unknown[]) => void

/** How long a window must keep still before its new place is told: the extension platform tells the bounds once they are settled, not each step of a drag. */
export const BOUNDS_SETTLED_MS = 250

/** `net::ERR_ABORTED`, the one code Electron may report with no name. */
const ERR_ABORTED = -3

const withoutFragment = (url: string): string => url.split('#', 1)[0]!

/**
 * `windows.get`, `getAll`, `getCurrent` and `getLastFocused` tell the tabs of a window as they are now. The library answers them from a snapshot it takes when the
 * window is made and again when it is resized (and `emitSilentEvents` takes one for every move): a tab opened since, still with no address or title, would stay so
 * for good in what an extension reads. The tabs themselves are read from the library's up-to-date details, as `tabs.query` does. Throws, like the router's, when the
 * library keeps what this needs somewhere else.
 */
export function keepWindowDetailsFresh(extensions: ElectronChromeExtensions): void {
  type Details = { id: number; tabs: unknown[] }
  const library = extensions as unknown as { api?: { windows?: { getWindowDetails?: (window: { id: number }) => Details; createWindowDetails?: (window: { id: number }) => Details } } }
  const windows = library.api?.windows
  if (!windows || typeof windows.getWindowDetails !== 'function' || typeof windows.createWindowDetails !== 'function') {
    throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  }
  const create = windows.createWindowDetails.bind(windows)
  // Called as `this.getWindowDetails(...)` by the library: the instance's own property is what it reaches.
  windows.getWindowDetails = (window) => create(window)
}

/**
 * The events of `tabs`, `windows` and `webNavigation` that the library never sends: `tabs.onHighlighted`, `tabs.onZoomChange`, `windows.onBoundsChanged` for a window
 * that moves or is resized by a program, `webNavigation.onErrorOccurred` and `onReferenceFragmentUpdated`. All of them go through `router.sendEvent`, so each
 * extension gets only what `restrictLibraryApis` lets through: call this after it. Throws, like the router's, when the library keeps what this needs somewhere else.
 *
 * `zoomMayHaveChanged` is for a zoom this cannot see being made: the one an extension sets with `chrome.tabs.setZoom`, which Electron applies by itself.
 */
export function emitSilentEvents(extensions: ElectronChromeExtensions, router: Pick<EceRouter, 'sendEvent'>, host: { frameOf(processId: number, routingId: number): NavigationFrame | undefined }): { zoomMayHaveChanged(): void } {
  interface Store {
    on?: (event: string, listener: (value: never) => void) => unknown
    tabs?: unknown
    getWindowById?: (windowId: number) => ObservedWindow | undefined
  }
  const library = extensions as unknown as {
    ctx?: { store?: Store }
    api?: { windows?: { onBoundsChanged?: (windowId: number) => void }; webNavigation?: { onCommitted?: Navigated; onHistoryStateUpdated?: Navigated; sendNavigationEvent?: Say } }
  }
  const store = library.ctx?.store
  const windows = library.api?.windows
  const navigation = library.api?.webNavigation
  if (!store || typeof store.on !== 'function' || !(store.tabs instanceof Set) || typeof store.getWindowById !== 'function' || !windows || typeof windows.onBoundsChanged !== 'function' || !navigation || typeof navigation.onCommitted !== 'function' || typeof navigation.onHistoryStateUpdated !== 'function' || typeof navigation.sendNavigationEvent !== 'function') {
    throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  }
  const tabs = store.tabs as Set<ObservedTab>

  // `tabs.onHighlighted` comes with every change of the tab on show: there is no selection of several tabs here.
  const send = router.sendEvent.bind(router)
  router.sendEvent = (extensionId, eventName, ...args) => {
    send(extensionId, eventName, ...args)
    const shown = args[0]
    if (eventName === 'tabs.onActivated' && isRecord(shown)) send(extensionId, 'tabs.onHighlighted', { windowId: shown['windowId'], tabIds: [shown['tabId']] })
  }

  // The address each frame of each tab shows, to tell a move to another part of the same document (its fragment) from a change made with the history API.
  const addresses = new WeakMap<ObservedTab, Map<number, string>>()
  /** Notes the new address of the frame, and answers the one it had. */
  const note = (tab: ObservedTab, url: unknown, processId: unknown, routingId: unknown): string | undefined => {
    const frame = typeof processId === 'number' && typeof routingId === 'number' ? host.frameOf(processId, routingId) : undefined
    if (!frame || typeof url !== 'string') return undefined
    let frames = addresses.get(tab)
    if (!frames) addresses.set(tab, (frames = new Map()))
    const before = frames.get(frame.frameTreeNodeId)
    frames.set(frame.frameTreeNodeId, url)
    return before
  }
  // Both are bound by the library when it starts watching a tab: replaced before the first tab of the profile.
  const committed = navigation.onCommitted
  navigation.onCommitted = (tab, ...args) => {
    // (event, url, code, status text, main frame, process, routing id)
    note(tab, args[1], args[5], args[6])
    committed(tab, ...args)
  }
  const historyUpdated = navigation.onHistoryStateUpdated
  navigation.onHistoryStateUpdated = (tab, ...args) => {
    // (event, url, main frame, process, routing id)
    const url = args[1]
    const before = note(tab, url, args[3], args[4])
    if (before === undefined || typeof url !== 'string' || before === url || withoutFragment(before) !== withoutFragment(url)) return historyUpdated(tab, ...args)
    // The same details under the other name: the library builds them, and says them through this.
    const say = navigation.sendNavigationEvent!
    navigation.sendNavigationEvent = (_name, details) => say('onReferenceFragmentUpdated', details)
    try {
      historyUpdated(tab, ...args)
    } finally {
      navigation.sendNavigationEvent = say
    }
  }

  const failed = (tab: ObservedTab, code: number, description: string, url: string, isMainFrame: boolean, processId?: number, routingId?: number): void => {
    const frame = typeof processId === 'number' && typeof routingId === 'number' ? host.frameOf(processId, routingId) : undefined
    // A frame that is gone has no number to give; the main frame is 0 whatever happened to it.
    if (!frame && !isMainFrame) return
    const idOf = (one: NavigationFrame): number => (one === one.top ? 0 : one.frameTreeNodeId)
    navigation.sendNavigationEvent!('onErrorOccurred', {
      tabId: tab.id,
      url,
      frameId: isMainFrame || !frame ? 0 : idOf(frame),
      parentFrameId: !isMainFrame && frame?.parent ? idOf(frame.parent) : -1,
      frameType: isMainFrame ? 'outermost_frame' : 'sub_frame',
      documentLifecycle: 'active',
      processId: processId ?? -1,
      timeStamp: Date.now(),
      error: `net::${description || (code === ERR_ABORTED ? 'ERR_ABORTED' : 'ERR_FAILED')}`
    })
  }

  const zooms = new WeakMap<ObservedTab, number>()
  const zoomMayHaveChanged = (): void => {
    // Every tab: the zoom is kept by site, so one change moves all the tabs of that site.
    for (const tab of tabs) {
      if (tab.isDestroyed() || typeof tab.getZoomFactor !== 'function') continue
      const before = zooms.get(tab)
      const now = tab.getZoomFactor()
      zooms.set(tab, now)
      if (before === undefined || Math.abs(before - now) < 0.001) continue
      router.sendEvent(undefined, 'tabs.onZoomChange', { tabId: tab.id, oldZoomFactor: before, newZoomFactor: now, zoomSettings: { mode: 'automatic', scope: 'per-origin', defaultZoomFactor: 1 } })
    }
  }

  store.on('tab-added', (tab: ObservedTab) => {
    // An error page is reported here twice by Electron (provisional, then plain): the second one is not said again.
    let said: string | undefined
    const failure = (code: number, url: string, processId?: number, routingId?: number): string => `${code} ${processId} ${routingId} ${url}`
    tab.on('did-fail-provisional-load', (_event: unknown, code: number, description: string, url: string, isMainFrame: boolean, processId?: number, routingId?: number) => {
      // No plain report follows an aborted one.
      said = code === ERR_ABORTED ? undefined : failure(code, url, processId, routingId)
      failed(tab, code, description, url, isMainFrame, processId, routingId)
    })
    tab.on('did-fail-load', (_event: unknown, code: number, description: string, url: string, isMainFrame: boolean, processId?: number, routingId?: number) => {
      const already = said === failure(code, url, processId, routingId)
      said = undefined
      if (!already) failed(tab, code, description, url, isMainFrame, processId, routingId)
    })

    if (typeof tab.getZoomFactor !== 'function') return
    zooms.set(tab, tab.getZoomFactor())
    // Electron has no event for a zoom that changed: the two ways the application sets one, and a navigation (the zoom of the site it goes to).
    for (const setter of ['setZoomFactor', 'setZoomLevel'] as const) {
      const set = tab[setter]
      if (typeof set !== 'function') continue
      tab[setter] = (value: number) => {
        set.call(tab, value)
        zoomMayHaveChanged()
      }
    }
    tab.on('did-navigate', zoomMayHaveChanged)
  })

  // The library hears only `resized`, which comes neither for a move nor for a size set by a program, and on Linux not at all.
  const places = new Map<number, string>()
  const watched = new WeakSet<ObservedWindow>()
  const getWindow = store.getWindowById.bind(store)
  const boundsChanged = windows.onBoundsChanged.bind(windows)
  // Also what the library's own listener calls: one report for one place.
  const tell = (windowId: number): void => {
    const window = getWindow(windowId)
    if (!window || window.isDestroyed()) return
    const place = JSON.stringify(window.getBounds())
    if (places.get(windowId) === place) return
    places.set(windowId, place)
    boundsChanged(windowId)
  }
  windows.onBoundsChanged = tell
  store.on('window-added', (window: ObservedWindow) => {
    // The library forgets a window with no tab of the profile and adds it again with the next one: watched once.
    if (watched.has(window)) return
    watched.add(window)
    places.set(window.id, JSON.stringify(window.getBounds()))
    let timer: ReturnType<typeof setTimeout> | undefined
    const later = (): void => {
      clearTimeout(timer)
      timer = setTimeout(() => tell(window.id), BOUNDS_SETTLED_MS)
    }
    window.on('move', later)
    window.on('resize', later)
    window.once('closed', () => {
      clearTimeout(timer)
      places.delete(window.id)
    })
  })

  return { zoomMayHaveChanged }
}

/**
 * A page that moves to another window of the application (a tab dropped on it, `adoptPage`) keeps its number, but the library keeps the window it was added with
 * (`tabToWindow`, and the `windowId` of its tab details). The popup of the window the tab moved to then looks for it in the old one, and the library does not see it as
 * the tab on show there. Like `addTab`, this tells the library the new window (and makes it one of the profile's windows). Throws, like the router's, when the library
 * keeps what this needs somewhere else.
 */
export function tabMovedTo(extensions: ElectronChromeExtensions, tab: object & { id: number }, window: object & { id: number }): void {
  interface Store {
    tabToWindow?: unknown
    tabDetailsCache?: unknown
    addWindow?: unknown
  }
  const store = (extensions as unknown as { ctx?: { store?: Store } }).ctx?.store
  if (!store || !(store.tabToWindow instanceof WeakMap) || !(store.tabDetailsCache instanceof Map) || typeof store.addWindow !== 'function') {
    throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  }
  ;(store.tabToWindow as WeakMap<object, object>).set(tab, window)
  ;(store.addWindow as (window: object) => void).call(store, window)
  const details = (store.tabDetailsCache as Map<number, { windowId?: unknown }>).get(tab.id)
  if (details) details.windowId = window.id
}

/**
 * The library keeps one `active` flag per tab in its cache of tab details (what `tabs.query`, `tabs.get`, `tabs.onUpdated` and the `sender.tab` of a content script
 * answer), and `onActivated` rewrites it over the whole cache: every tab of every window becomes "inactive" except the one that was just activated. With two windows on one
 * profile, switching tabs in one window makes the tab on show in the other one "inactive" until something happens to that tab (a new title, a load), and activating that tab
 * again changes nothing, since the library sees it is already the window's active tab and returns early. A popup that asks `tabs.query({ active: true, currentWindow: true })`
 * in that window then gets no tab at all (the popup of Dashlane opened with nothing between its bars), and a content script is told its tab is in the background.
 * The library does know the tab on show in each window (`getActiveTabFromWebContents`): after every activation, early return included, the flags are put back to that.
 * Throws, like the router's, when the library keeps what this needs somewhere else.
 */
export function keepActiveTabPerWindow(extensions: ElectronChromeExtensions): void {
  interface TabContents {
    id: number
    isDestroyed(): boolean
  }
  const library = extensions as unknown as {
    ctx?: { store?: { tabs?: unknown; tabDetailsCache?: unknown; getActiveTabFromWebContents?: unknown } }
    api?: { tabs?: { onActivated?: unknown } }
  }
  const store = library.ctx?.store
  const tabsApi = library.api?.tabs
  if (!store || !(store.tabs instanceof Set) || !(store.tabDetailsCache instanceof Map) || typeof store.getActiveTabFromWebContents !== 'function' || !tabsApi || typeof tabsApi.onActivated !== 'function') {
    throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  }
  const tabs = store.tabs as Set<TabContents>
  const details = store.tabDetailsCache as Map<number, { active?: boolean }>
  const shownIn = store.getActiveTabFromWebContents.bind(store) as (tab: TabContents) => { id: number } | undefined
  const original = tabsApi.onActivated.bind(tabsApi) as (tabId: number) => unknown
  // Called as `this.onActivated(...)` by the library itself (a tab that is added, `tabs.update({ active })`, `selectTab`): the instance's own property is what they reach.
  ;(tabsApi as { onActivated: (tabId: number) => unknown }).onActivated = (tabId) => {
    try {
      return original(tabId)
    } finally {
      for (const tab of tabs) {
        const cached = tab.isDestroyed() ? undefined : details.get(tab.id)
        if (cached) cached.active = shownIn(tab)?.id === tab.id
      }
    }
  }
}

/** What the application knows of the place and the use of a tab (`TabFacts`). */
export interface TabPlaceFacts {
  /** Its place in the sidebar; absent for a page that is not in it. */
  order?: number
  lastAccessed?: number
}

/**
 * The order of the tabs as the sidebar shows it. The library numbers nothing (`index: -1`) until a `tabs.query`, which numbers what it found in the
 * order the pages were made: `index` is here the place of the tab among the tabs of the profile in its window, `tabs.query` answers in that order and
 * filters by it, `go*` of history refuses where there is nothing, and `tabs.onMoved`, `onDetached` and `onAttached` are told. Call it before
 * `restrictLibraryApis`, so that its rules stay in front of these answers; the events go through `router.sendEvent` as it is when they are sent.
 * Throws, like the router's, when the library keeps what this needs somewhere else.
 */
export function keepTabOrder(extensions: ElectronChromeExtensions, router: Pick<EceRouter, 'handlers' | 'sendEvent'>, factsOf: (tabId: number) => TabPlaceFacts | undefined): { changed(): void; movedTo(tab: object & { id: number }, window: object & { id: number }): void } {
  interface Tab {
    id: number
    isDestroyed(): boolean
  }
  type Details = { index?: number; lastAccessed?: number; windowId?: number }
  type Made = (tab: Tab) => Details
  const library = extensions as unknown as {
    ctx?: { store?: { tabs?: unknown; tabToWindow?: unknown } }
    api?: { tabs?: { getTabDetails?: Made; createTabDetails?: Made; onCreated?: (tabId: number) => void } }
  }
  const store = library.ctx?.store
  const api = library.api?.tabs
  if (!store || !(store.tabs instanceof Set) || !(store.tabToWindow instanceof WeakMap) || !api || typeof api.getTabDetails !== 'function' || typeof api.createTabDetails !== 'function' || typeof api.onCreated !== 'function') {
    throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  }
  const tabs = store.tabs as Set<Tab>
  const windows = store.tabToWindow as WeakMap<Tab, { id: number; isDestroyed(): boolean }>
  // The sidebar forgets a tab before its page goes: it keeps its last place until then, or closing a tab would first move it to the end.
  const places = new Map<number, number>()
  const placeOf = (tabId: number): number => {
    const order = factsOf(tabId)?.order
    if (order !== undefined) places.set(tabId, order)
    return order ?? places.get(tabId) ?? Number.MAX_SAFE_INTEGER
  }
  const windowOf = (tab: Tab): number | undefined => {
    const window = windows.get(tab)
    return window && !window.isDestroyed() ? window.id : undefined
  }
  const byWindow = (): Map<number, number[]> => {
    const lists = new Map<number, Array<{ id: number; place: number }>>()
    for (const tab of tabs) {
      const windowId = tab.isDestroyed() ? undefined : windowOf(tab)
      if (windowId === undefined) continue
      const list = lists.get(windowId) ?? []
      lists.set(windowId, list)
      list.push({ id: tab.id, place: placeOf(tab.id) })
    }
    // A stable sort: pages out of the sidebar keep the order they were made in.
    return new Map([...lists].map(([windowId, list]) => [windowId, list.sort((a, b) => a.place - b.place).map((entry) => entry.id)]))
  }
  // Read once for a turn of the loop: a `tabs.query` numbers every tab, and finding the place of one walks them all.
  let held: Map<number, number[]> | undefined
  const read = (): Map<number, number[]> => {
    if (!held) queueMicrotask(() => (held = undefined))
    return (held = byWindow())
  }
  const indexIn = (windowId: number | undefined, tabId: number): number => {
    if (windowId === undefined) return -1
    const known = held?.get(windowId)?.indexOf(tabId) ?? -1
    return known >= 0 ? known : (read().get(windowId)?.indexOf(tabId) ?? -1)
  }
  const number = (tab: Tab, details: Details): Details => {
    details.index = indexIn(windowOf(tab), tab.id)
    const lastAccessed = factsOf(tab.id)?.lastAccessed
    if (lastAccessed !== undefined) details.lastAccessed = lastAccessed
    return details
  }
  // Called as `this.getTabDetails(...)` by the library: the instance's own properties are what it reaches.
  for (const name of ['getTabDetails', 'createTabDetails'] as const) {
    const original = api[name]!.bind(api)
    api[name] = (tab) => number(tab, original(tab))
  }

  /** The order last told, by window. */
  let told = new Map<number, number[]>()
  const changed = (): void => {
    const now = read()
    for (const [windowId, list] of now) {
      for (const move of tabMoves(told.get(windowId) ?? [], list)) router.sendEvent(undefined, 'tabs.onMoved', move.tabId, { windowId, fromIndex: move.fromIndex, toIndex: move.toIndex })
    }
    told = now
  }
  const created = api.onCreated.bind(api)
  api.onCreated = (tabId) => {
    created(tabId)
    changed()
  }

  const query = router.handlers.get('tabs.query')?.callback
  if (!query) throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  wrapHandler(router, 'tabs.query', (original) => async (event, ...args) => {
    const { index, ...info } = isRecord(args[0]) ? args[0] : ({} as Record<string, unknown>)
    const found = await original(event, info)
    if (!Array.isArray(found)) return found
    read()
    const numbered = (found as Array<Details & { id: number }>).map((tab) => {
      // The library has just numbered what it found, in its own order, in the objects it keeps: they are put right.
      tab.index = indexIn(tab.windowId, tab.id)
      return tab
    })
    numbered.sort((a, b) => (a.windowId ?? -1) - (b.windowId ?? -1) || (a.index ?? -1) - (b.index ?? -1))
    return typeof index === 'number' ? numbered.filter((tab) => tab.index === index) : numbered
  })

  return {
    changed,
    movedTo(tab, window) {
      const from = windowOf(tab as unknown as Tab)
      read()
      const oldPosition = indexIn(from, tab.id)
      tabMovedTo(extensions, tab, window)
      if (from === undefined || from === window.id) return
      told = read()
      router.sendEvent(undefined, 'tabs.onDetached', tab.id, { oldWindowId: from, oldPosition })
      router.sendEvent(undefined, 'tabs.onAttached', tab.id, { newWindowId: window.id, newPosition: told.get(window.id)?.indexOf(tab.id) ?? -1 })
    }
  }
}

/**
 * The toolbars of a profile are drawn again when asked (a button was switched off or on) and when a tab goes elsewhere (the
 * `declarativeContent` rules judge the address of the page). Throws, like the router's, when the library keeps what this needs somewhere else.
 */
export function redrawActionsOnNavigation(extensions: ElectronChromeExtensions): { redraw(): void } {
  const library = extensions as unknown as {
    ctx?: { store?: { on?: (event: string, listener: (tab: { on(event: string, listener: () => void): unknown }) => void) => unknown } }
    api?: { browserAction?: { onUpdate?: () => void } }
  }
  const store = library.ctx?.store
  const action = library.api?.browserAction
  if (!store || typeof store.on !== 'function' || !action || typeof action.onUpdate !== 'function') {
    throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  }
  const redraw = (): void => action.onUpdate!()
  store.on('tab-added', (tab) => {
    tab.on('did-navigate', redraw)
    tab.on('did-navigate-in-page', redraw)
  })
  return { redraw }
}

/** `tabs.goBack` and `goForward`: with nowhere to go the platform says so, the library answered as if it had gone. */
export function answerHistorySteps(extensions: ElectronChromeExtensions, router: Pick<EceRouter, 'handlers'>): void {
  interface History {
    canGoBack(): boolean
    canGoForward(): boolean
  }
  const store = (extensions as unknown as { ctx?: { store?: { getTabById?: unknown; getActiveTabOfCurrentWindow?: unknown } } }).ctx?.store
  if (!store || typeof store.getTabById !== 'function' || typeof store.getActiveTabOfCurrentWindow !== 'function') {
    throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  }
  type Tab = { navigationHistory?: History } | undefined
  const byId = store.getTabById.bind(store) as (tabId: number) => Tab
  const shown = store.getActiveTabOfCurrentWindow.bind(store) as () => Tab
  for (const [name, can] of [['tabs.goBack', 'canGoBack'], ['tabs.goForward', 'canGoForward']] as const) {
    wrapHandler(router, name, (original) => (event, ...args) => {
      const tab = typeof args[0] === 'number' ? byId(args[0]) : shown()
      if (tab?.navigationHistory && !tab.navigationHistory[can]()) throw new Error('Cannot find a next page in history.')
      return original(event, ...args)
    })
  }
}

// ---- what an extension may reach through the library ----

/**
 * The library defines `cookies`, `tabs`, `webNavigation`, `windows`... for every extension and checks no permission, while the API
 * exists only for an extension that declared it, and hides the address of a tab from one that may not read it.
 * `restrictLibraryApis` puts those rules in front of its handlers and its events (the rules themselves: shared/extension-access.ts).
 */
export interface LibraryGuard {
  grants: ActiveTabGrants
  /** The address of a tab by its number. */
  tabUrl(tabNumber: number): string | undefined
  /** The manifest of an extension loaded in this profile. */
  manifestOf(extensionId: string): unknown
  /** The extensions loaded in this profile. */
  extensionIds(): string[]
  /** The user invoked an extension (a click on its icon): for the tab it was clicked on, or the active one when no number is given. */
  activated(extensionId: string, tabNumber: number | undefined): void
  /** Whether the page that made a call (the `sender` the library hands its handlers) is one of the application's own, as opposed to a page or a worker of an extension. */
  fromInterface(sender: unknown): boolean
  /** Whether the window with this id shows a tab of this profile: an extension reaches the windows of its own profile only. */
  ownsWindow?(windowId: number): boolean
  /** The number of the tab on screen in the window the sender (a page of the interface) belongs to, when there is one in this profile. Nothing is opened to answer. */
  shownTabOfSender?(sender: unknown): number | undefined
  /** The same, and a window with no tab of this profile is given one: what a click on an icon needs, since the extension has to act somewhere. */
  activeTabOfSender?(sender: unknown): number | undefined | Promise<number | undefined>
  /**
   * Whether this tab (by its number) is a live tab of this profile in the window the sender (a page of the interface) belongs to. The library hangs a popup from the window it
   * added the tab with, so a click must never hand it a tab of another window. Absent: any number is taken for a tab of the window, like before; true when the window of the sender
   * cannot be told (nothing is refused for what is not known).
   */
  tabInWindowOfSender?(sender: unknown, tabNumber: number): boolean
  /**
   * `chrome://extensions`, `chrome://settings`… asked for by an extension: opens the page of the browser that stands for the address and returns true, or returns
   * false for any other address. Absent: no address of that kind is served, like before.
   */
  openChromePage?(extensionId: string, address: string): boolean
  /** An extension asked for optional permissions (`permissions.request`) where nothing can ask the person (`permissions` absent) and was refused: what it asked for and does not hold. Absent: nobody is told. */
  refused?(extensionId: string, asked: string[]): void
  /**
   * `chrome.permissions` for the extensions of this profile (optional-grants.ts): what each one holds beyond its manifest, and the question to the person. `sender`
   * is the page or the worker that asked. Absent: nothing can be granted, and a request for what the manifest does not give is refused.
   */
  permissions?: {
    request(extensionId: string, request: unknown, sender: unknown): Promise<boolean>
    contains(extensionId: string, request: unknown): boolean
    getAll(extensionId: string): { permissions: string[]; origins: string[] }
    remove(extensionId: string, request: unknown): boolean
  }
  /**
   * A style sheet for a tab the person lent to an extension with a click (activeTab): the library would put it in whatever document the tab has by the time its message gets
   * there, which may be another origin than the one lent. The engine puts it in and has the document confirm its origin (shared/active-tab-script.ts). Absent: the library's own
   * call is made, as before.
   */
  lentStyle?(extensionId: string, tabNumber: number, css: string): Promise<unknown>
  /** Diagnostics (LUCIUM_EXT_LOG=1): one line for a question about "the tab" that found none. Absent: nothing is written. */
  trace?(message: string): void
  /** Whether the button of an extension is switched off on a tab (undefined: for every tab). */
  actionDisabled?(extensionId: string, tabNumber: number | undefined): boolean
}

/**
 * What chrome.tabs.create answers when the page that opened is one of the browser's (Settings, a panel), not a tab: a `chrome.tabs.Tab` for a tab that is
 * not there, with no `id` (it is optional in the API's own type) and `WINDOW_ID_NONE`. Nothing it names can be closed, moved or scripted by mistake.
 */
export const NO_TAB = Object.freeze({ index: -1, windowId: -1, highlighted: false, active: false, pinned: false, incognito: false, discarded: false, autoDiscardable: true, groupId: -1 })

/**
 * Handlers the library registers for the toolbar element of the interface (`extensionContext: false`): they take the extension they mean
 * from their arguments, so an extension's own page must not reach them. `activate` hands the tab to whichever extension it names.
 */
const INTERFACE_ONLY = new Set(['browserAction.activate', 'browserAction.getState', 'browserAction.addObserver', 'browserAction.removeObserver'])

/**
 * The extension a page or worker belongs to, from its own address: the host of `chrome-extension://<id>/…` (a web contents tells it with
 * `getURL()`, a service worker with `scope`). Undefined for anything else. This is where a call really comes from, unlike the id it announces.
 */
export function extensionOfSender(sender: unknown): string | undefined {
  const source = sender as { getURL?: () => unknown; scope?: unknown } | null | undefined
  let address: unknown
  try {
    address = typeof source?.getURL === 'function' ? source.getURL() : source?.scope
  } catch (error) {
    // A web contents that is already destroyed throws: a call that cannot say where it came from is not served.
    console.warn('[extensions] cannot tell where a call to the extension library came from:', (error as Error).message)
    return undefined
  }
  if (typeof address !== 'string' || !URL.canParse(address)) return undefined
  const url = new URL(address)
  return url.protocol === 'chrome-extension:' ? url.host : undefined
}

/** Handlers that answer with tabs or windows, or that need a permission: all go through `libraryCallError` and `libraryResult`. */
const GUARDED_HANDLERS = [
  'cookies.get',
  'cookies.getAll',
  'cookies.set',
  'cookies.remove',
  'cookies.getAllCookieStores',
  'webNavigation.getFrame',
  'webNavigation.getAllFrames',
  'contextMenus.create',
  'contextMenus.remove',
  'contextMenus.removeAll',
  'notifications.clear',
  'notifications.create',
  'notifications.getAll',
  'notifications.getPermissionLevel',
  'notifications.update',
  'tabs.get',
  'tabs.getAllInWindow',
  'tabs.getCurrent',
  'tabs.create',
  'tabs.insertCSS',
  'tabs.update',
  'windows.get',
  'windows.getCurrent',
  'windows.getLastFocused',
  'windows.getAll',
  'windows.create',
  'windows.update'
] as const

/** `chrome.windows.WINDOW_ID_CURRENT`. */
const WINDOW_ID_CURRENT = -2

/**
 * What `windows.getCurrent` and `getLastFocused` answer while the library knows no window of the profile (it learns of a window from its first page). The library answers
 * `null`, which the API never does: 1Password and Grammarly read a property of the answer as their worker starts, and throw. A window that is none says nothing about the
 * windows of the application; its number is the one the API has for "no window", and the one the library itself answers `windows.get` with for a window it does not know.
 */
const NO_WINDOW = Object.freeze({ id: WINDOW_ID_NONE, focused: false, incognito: false, type: 'normal', state: 'normal', alwaysOnTop: false, tabs: Object.freeze([]) })

/**
 * The properties of a `tabs.create` / `action.openPopup` call without a `windowId` that names "the current window". The library takes the number for a window: it hands it
 * to the browser as it is (the tab opens in the first window) or finds no such window (no popup). Left out, it takes the window the user is in (see `windowFocusOf`).
 * The number of "no window" is left out too: an extension that read it from `windows.getCurrent` (see `NO_WINDOW`) names the window it is in with it.
 */
function withoutCurrentWindow(props: Record<string, unknown>): Record<string, unknown> {
  if (props['windowId'] !== WINDOW_ID_CURRENT && props['windowId'] !== WINDOW_ID_NONE) return props
  const { windowId: _current, ...rest } = props
  return rest
}

/** Why a call is refused, or null: it names an extension, and must come from a page or a worker of that extension. */
function callerRefusal(name: string, event: { extension?: { id: string }; sender?: unknown }): string | null {
  // No extension named: a handler that needs one was already refused by the library, and the others take none.
  if (!event.extension) return null
  const caller = extensionOfSender(event.sender)
  return caller === event.extension.id ? null : `${name} was called in the name of ${event.extension.id} by ${caller === undefined ? 'a page that is not an extension' : `the extension ${caller}`}`
}

/**
 * The extension of the worker whose message about a listener is being served, for the time the library serves it. The library keeps the
 * sender of a page in the listener it makes (`host`) and nothing of a worker: this is where a worker's listener gets the name to compare.
 */
let workerAsking: string | undefined
const followedDelegates = new WeakSet<EceDelegate>()

/**
 * Notes which worker sends each message about a listener. The library has one delegate for all the profiles, and hands its two receivers
 * to each worker as it starts: they are replaced here, once, before any worker of an extension runs. The messages of the pages keep the
 * receivers the library registered when it was loaded; a page's listener carries its sender, so it needs none of this.
 */
function followWorkerMessages(router: EceRouter): void {
  const delegate = router.delegate
  if (typeof delegate?.onAddListener !== 'function' || typeof delegate.onRemoveListener !== 'function') throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  if (followedDelegates.has(delegate)) return
  followedDelegates.add(delegate)
  const following =
    (receive: EceListenerReceiver): EceListenerReceiver =>
    (event, extensionId, eventName) => {
      workerAsking = event?.type === 'service-worker' ? extensionOfSender(event.serviceWorker) : undefined
      try {
        return receive(event, extensionId, eventName)
      } finally {
        workerAsking = undefined
      }
    }
  delegate.onAddListener = following(delegate.onAddListener)
  delegate.onRemoveListener = following(delegate.onRemoveListener)
}

export function restrictLibraryApis(router: EceRouter, guard: LibraryGuard): void {
  const accessCache = new WeakMap<object, ExtensionAccess>()
  const accessOfManifest = (manifest: unknown): ExtensionAccess => {
    if (typeof manifest !== 'object' || manifest === null) return accessOf(manifest)
    let access = accessCache.get(manifest)
    if (!access) accessCache.set(manifest, (access = accessOf(manifest)))
    return access
  }
  const contextOf = (event: { extension?: { id: string; manifest?: unknown } }, name: string): AccessContext => {
    const extension = event.extension
    if (!extension) throw new Error(`${name} was sent from an unknown extension context`)
    // The manifest the profile reads for it, which holds what the person granted on request; the library's own is the one of the files.
    return { extensionId: extension.id, access: accessOfManifest(guard.manifestOf(extension.id) ?? extension.manifest), grants: guard.grants }
  }
  const env = { tabUrl: (tabNumber: number) => guard.tabUrl(tabNumber) }

  // The address a tab or a window opens: a web page, the blank page, or a page of the extension itself. The library lets a data: or
  // blob: document, a local file, or a page of another extension through, and loads it without the navigation checks.
  const validTabUrl = (extensionId: string, value: unknown): string => {
    const url = extensionNavigableUrl(value, extensionId)
    if (url === null) throw new Error('Invalid URL')
    return url
  }
  const withUrl = <T extends Record<string, unknown>>(extensionId: string, props: T): T => (props['url'] === undefined || props['url'] === '' ? props : { ...props, url: validTabUrl(extensionId, props['url']) })

  /** The properties of a tabs.create / update call without their `url` when it is one of the browser's own pages (which opens, here): null for any other address. */
  const withoutBrowserPage = (extensionId: string, props: Record<string, unknown>): Record<string, unknown> | null => {
    if (typeof props['url'] !== 'string' || guard.openChromePage?.(extensionId, props['url']) !== true) return null
    const { url: _opened, ...rest } = props
    return rest
  }

  for (const name of GUARDED_HANDLERS) {
    wrapHandler(router, name, (original) => async (event, ...args) => {
      const ctx = contextOf(event, name)
      const refused = libraryCallError(ctx, name, args, env)
      if (refused) throw new Error(refused)
      let callArgs = args
      if (name === 'tabs.create') {
        const props = isRecord(args[0]) ? args[0] : {}
        // The page that stands for the address is open: there is no tab to make or to answer with.
        if (withoutBrowserPage(ctx.extensionId, props) !== null) return NO_TAB
        // The library hands the window it is given to the browser as it is: a window of another profile would be made to show this extension's tab (and its space).
        const windowId = props['windowId']
        if (typeof windowId === 'number' && windowId > 0 && guard.ownsWindow && !guard.ownsWindow(windowId)) throw new Error(`No window with id: ${windowId}`)
        callArgs = [withUrl(ctx.extensionId, withoutCurrentWindow(props)), ...args.slice(1)]
      } else if (name === 'tabs.update') {
        // With a tab number the properties come second. The other properties still apply to the tab; only the address is not loaded.
        const at = typeof args[0] === 'number' ? 1 : 0
        const props = isRecord(args[at]) ? args[at] : {}
        const rest = withoutBrowserPage(ctx.extensionId, props)
        callArgs = [...args.slice(0, at), rest ?? withUrl(ctx.extensionId, props), ...args.slice(at + 1)]
      }
      else if (name === 'windows.create' && isRecord(args[0]) && args[0]['url'] !== undefined) {
        const url = args[0]['url']
        callArgs = [{ ...args[0], url: Array.isArray(url) ? url.map((one) => validTabUrl(ctx.extensionId, one)) : validTabUrl(ctx.extensionId, url) }, ...args.slice(1)]
      }
      else if (name === 'tabs.insertCSS' && guard.lentStyle) {
        // Where the extension holds no host permission for the page the tab shows, only the loan lets it in: the engine has the document confirm that it is of the origin that was lent.
        const [tabNumber, details] = args
        const url = typeof tabNumber === 'number' ? guard.tabUrl(tabNumber) : undefined
        if (typeof tabNumber === 'number' && url !== undefined && !hasHostAccess(ctx.access, url) && isRecord(details) && typeof details['code'] === 'string') return guard.lentStyle(ctx.extensionId, tabNumber, details['code'])
      }
      let result = await original(event, ...callArgs)
      if ((name === 'windows.getCurrent' || name === 'windows.getLastFocused') && !isRecord(result)) {
        // The window that had the focus last may have lost its last page: another one the library knows is still a window of the profile.
        const known = await router.handlers.get('windows.getAll')?.callback(event)
        result = Array.isArray(known) && isRecord(known[0]) ? known[0] : NO_WINDOW
      }
      return libraryResult(ctx, name, result)
    })
  }

  // `chrome.windows.remove`: only a window that shows a tab of the profile of the extension, as `windows.update` moves only such a window
  // (electron-engine-profile.ts): a window of another profile, a private window, the Settings are not its to close.
  wrapHandler(router, 'windows.remove', (original) => async (event, ...args) => {
    contextOf(event, 'windows.remove')
    const windowId = args[0]
    if (guard.ownsWindow && (typeof windowId !== 'number' || !guard.ownsWindow(windowId))) throw new Error(`No window with id: ${String(windowId)}`)
    return original(event, ...args)
  })

  // `tabs.query` matches `title` and `url` with regular expressions built from the pattern, which a pattern of stars makes run for
  // minutes; it is matched here instead, by a linear matcher, and only against what the extension may read.
  wrapHandler(router, 'tabs.query', (original) => async (event, ...args) => {
    const ctx = contextOf(event, 'tabs.query')
    const { title, url, currentWindow, lastFocusedWindow, ...rest } = isRecord(args[0]) ? args[0] : ({} as Record<string, unknown>)
    const tabs = await original(event, rest)
    if (!Array.isArray(tabs)) return tabs
    // The window the library never filters by (see windowFilterOf): the one of the profile that had the focus last.
    const focusedWindow = currentWindow === undefined && lastFocusedWindow === undefined ? undefined : await lastFocusedWindowId(event)
    const inWindow = windowFilterOf({ currentWindow, lastFocusedWindow }, focusedWindow)
    const wanted = tabs.filter((tab) => isRecord(tab) && tabMatchesQuery(ctx, tab, { title, url }) && (inWindow === null || inWindow(tab)))
    // An extension that asks for "the tab" and is told there is none shows an empty page (a popup with nothing between its bars): the log says which question and why.
    if (wanted.length === 0 && guard.trace && (rest['active'] !== undefined || currentWindow !== undefined || lastFocusedWindow !== undefined)) {
      guard.trace(`tabs.query ${JSON.stringify({ active: rest['active'], currentWindow, lastFocusedWindow, windowId: rest['windowId'] })} by ${ctx.extensionId} found no tab: the library answered with ${tabs.length} (in windows ${JSON.stringify([...new Set(tabs.map((tab) => (isRecord(tab) ? tab['windowId'] : undefined)))])}), current window ${focusedWindow ?? 'unknown'}`)
    }
    // `index` is the place of the tab in its window (see keepTabOrder), not its rank among what was found.
    return wanted.map((tab) => visibleTab(ctx, tab))
  })
  const lastFocusedWindowId = async (event: Parameters<EceHandler['callback']>[0]): Promise<number | undefined> => {
    const last = await router.handlers.get('windows.getLastFocused')?.callback(event)
    return isRecord(last) && typeof last['id'] === 'number' && last['id'] !== WINDOW_ID_NONE ? last['id'] : undefined
  }

  // `chrome.permissions`: the library answers from a table of its own that grants whatever is asked. The profile answers instead: what the manifest
  // gives, what the person granted, and a request is a question to them. Where nothing can ask (no `permissions`), a request for what the manifest
  // does not hold is refused, and the person is told why in the journal of the extension (`refused`).
  const permissions = guard.permissions
  wrapHandler(router, 'permissions.request', () => (event, request) => {
    const ctx = contextOf(event, 'permissions.request')
    if (permissions) return permissions.request(ctx.extensionId, request, event.sender)
    const granted = alreadyGranted(ctx.access, request)
    if (!granted) guard.refused?.(ctx.extensionId, notGranted(ctx.access, request))
    return granted
  })
  if (permissions) {
    wrapHandler(router, 'permissions.contains', () => (event, request) => permissions.contains(contextOf(event, 'permissions.contains').extensionId, request))
    wrapHandler(router, 'permissions.getAll', () => (event) => permissions.getAll(contextOf(event, 'permissions.getAll').extensionId))
    wrapHandler(router, 'permissions.remove', () => (event, request) => permissions.remove(contextOf(event, 'permissions.remove').extensionId, request))
  }

  // Clicking the icon of an extension hands it the tab (activeTab).
  wrapHandler(router, 'browserAction.activate', (original) => async (event, ...args) => {
    let callArgs = args
    const details = args[0]
    if (isRecord(details) && details['eventType'] === 'click' && typeof details['extensionId'] === 'string') {
      // The icon says which tab it is for with the number the library last gave it, which is the tab of the window that last had the focus among those it knows:
      // with two windows on one profile that is the other window's tab, and the popup would hang from the other window (a window with no page yet is not known
      // to it at all). The tab on screen in the window of the icon is the one meant; the number the icon names is only for a window that shows none, and only
      // while that tab is still in the window (see iconClickTab). A window with no tab to give is given one.
      const named = typeof details['tabId'] === 'number' && details['tabId'] >= 0 ? details['tabId'] : undefined
      const here = (tabNumber: number): boolean => guard.tabInWindowOfSender?.(event.sender, tabNumber) ?? true
      let tab = iconClickTab({ shown: guard.shownTabOfSender?.(event.sender), named, namedIsHere: named !== undefined && here(named) })
      // A button that is switched off does nothing: no tab is opened for it either.
      if (tab === undefined && guard.actionDisabled?.(details['extensionId'], named)) return undefined
      tab ??= await guard.activeTabOfSender?.(event.sender)
      // Whatever decided it, the library hangs the popup from the window of the tab it is given: a tab of another window opens the popup in that window, which is the
      // bug of a click in the middle window whose popup appeared in the one on the right. Nothing opens rather than that.
      const target = tab ?? named
      if (guard.actionDisabled?.(details['extensionId'], target)) return undefined
      if (target !== undefined && !here(target)) throw new Error(`browserAction.activate: the tab ${target} is not in the window of the icon that was clicked`)
      if (tab !== undefined && tab !== named) callArgs = [{ ...details, tabId: tab }, ...args.slice(1)]
      guard.activated(details['extensionId'], tab)
    }
    return original(event, ...callArgs)
  })

  // `chrome.action.openPopup({ windowId })`: the library finds no window for WINDOW_ID_CURRENT and opens nothing; left out, the popup opens in the window the user is in.
  wrapHandler(router, 'browserAction.openPopup', (original) => (event, ...args) => original(event, ...(isRecord(args[0]) ? [withoutCurrentWindow(args[0]), ...args.slice(1)] : args)))

  // The toolbar of a window draws the tab on screen in that window, with what the extensions set for it (see actionBarStateFor): the library's state is one per profile.
  const shownTab = guard.shownTabOfSender
  if (shownTab) {
    wrapHandler(router, 'browserAction.getState', (original) => async (event, ...args) => {
      const tab = shownTab(event.sender)
      const state = actionBarStateFor(await original(event, ...args), tab)
      return withDisabled(state, (extensionId) => guard.actionDisabled?.(extensionId, tab) === true)
    })
  }

  // Whoever it says it is, a call is served in the name of the extension it comes from. The library resolves the caller from the id the
  // message announces and never compares it with the sender, so any page or worker of an extension of the profile could call with the
  // permissions of another (`window.electron` stays reachable in the page: the property cannot be deleted). Outermost wrapper of every handler.
  for (const name of [...router.handlers.keys()]) {
    wrapHandler(router, name, (original) => (event, ...args) => {
      const refusal = INTERFACE_ONLY.has(name) ? (guard.fromInterface(event.sender) ? null : `${name} is for the interface of the application only`) : callerRefusal(name, event)
      if (refusal) {
        console.warn(`[extensions] ${refusal}`)
        throw new Error(refusal)
      }
      return original(event, ...args)
    })
  }

  // Listening is the other half of `window.electron` (`addExtensionListener`): the message names the extension whose events it wants, and
  // the library records the page under that name without comparing it with the page. A page of one extension could then receive the
  // events of another in that one's version (the addresses of its tabs, its cookies, the clicks on its menus). A frame listens for its own
  // extension only, and so does a worker: the library sends a worker's events to the worker of the extension the message names, so one
  // that names another could start that one's worker at will and, by taking a listener away, cut it off from its own events. Any other
  // kind is refused: the library would send it to a page it does not have.
  if (typeof router.addListener !== 'function' || typeof router.removeListener !== 'function') throw new Error('electron-chrome-extensions changed its internals: update src/main/engine/ece-router.ts')
  followWorkerMessages(router)
  const refusedListener = (listener: EceListener | undefined, extensionId: string, eventName: string, what: string): boolean => {
    const caller = listener?.type === 'frame' ? extensionOfSender(listener.host) : listener?.type === 'service-worker' ? workerAsking : undefined
    if (caller !== undefined && caller === extensionId) return false
    console.warn(`[extensions] refused ${what} of ${String(eventName).slice(0, 64)} in the name of ${String(extensionId).slice(0, 64)} from ${caller === undefined ? 'a page that is not an extension' : `the extension ${caller}`}`)
    return true
  }
  // A page or a worker of an extension that was just removed from the profile can still send its listeners for a moment: the library then
  // throws from its message handler, which nothing catches. Such a late message is dropped, and said; any other error goes on.
  const whileLoaded = (record: () => void, extensionId: string, eventName: string, what: string): void => {
    try {
      record()
    } catch (error) {
      if (!(error instanceof Error) || !NOT_REGISTERED.test(error.message)) throw error
      console.warn(`[extensions] ignored ${what} of ${String(eventName).slice(0, 64)} for ${String(extensionId).slice(0, 64)}: the extension is no longer loaded in this profile`)
    }
  }
  const listen = router.addListener.bind(router)
  router.addListener = (listener, extensionId, eventName) => {
    if (!refusedListener(listener, extensionId, eventName, 'a listener')) whileLoaded(() => listen(listener, extensionId, eventName), extensionId, eventName, 'a listener')
  }
  const unlisten = router.removeListener.bind(router)
  router.removeListener = (listener, extensionId, eventName) => {
    if (!refusedListener(listener, extensionId, eventName, 'the removal of a listener')) whileLoaded(() => unlisten(listener, extensionId, eventName), extensionId, eventName, 'the removal of a listener')
  }

  // Events: each extension gets its own version of an event, or none.
  const send = router.sendEvent.bind(router)
  router.sendEvent = (targetExtensionId, eventName, ...args) => {
    for (const id of targetExtensionId === undefined ? guard.extensionIds() : [targetExtensionId]) {
      const manifest = guard.manifestOf(id)
      if (manifest === undefined) continue
      const filtered = libraryEventArgs({ extensionId: id, access: accessOfManifest(manifest), grants: guard.grants }, eventName, args)
      if (filtered !== null) send(id, eventName, ...filtered)
    }
  }
}
