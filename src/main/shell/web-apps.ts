import { roundedPlace } from '@shared/rounded-window'
import { copyableUrl } from '@shared/copy-url'
import { clipboard, dialog, ipcMain, type BrowserWindow, type IpcMainEvent, type MenuItemConstructorOptions, type WebContentsView } from 'electron'
import { Channel, WEB_APP_HEADER_HEIGHT, type LittleCommand, type LittleState } from '@shared/ipc'
import { acceleratorOf, littleKeyCommand, type KeyInput } from '@shared/little-bar'
import { effectiveAccelerator, samePress } from '@shared/keybindings'
import { siteZoomOf, stepZoom, withSiteZoom } from '@shared/site-zoom'
import { hostOf } from '@shared/url'
import { devToolsRequestForKey, type DevToolsRequest } from '@shared/devtools-request'
import { showHeaderNotice } from './header-notice'
import { placeButtons, PlacePopovers, registerPlaceWindows, type PlaceWindow } from './extension-places'
import { copyTextOfImage } from './image-text'
import { runDevTools } from './devtools-command'
import { isMainFrameSender } from '@shared/surface-guard'
import { shutByLock } from './lock-gate'
import { WEB_APPS_MAX, isWebAppUrl, staysInApp, type WebAppRequest } from '@shared/web-apps'
import { isPageOpenUrl } from '@shared/external-links'
import type { Engine, Page, PageUpdate } from '../engine/types'
import type { ControlsOverlay, Platform, WindowFrame } from '../platform'
import { currentPlatform } from '../platform'
import type { StateStore } from '../store'
import type { Browser } from './browser'
import { t } from '@shared/i18n'

/**
 * The title-bar options of an application window. macOS hides the bar and keeps the three lights centred on the header; Windows hides it too and lays the
 * system's three buttons over the right end of the header (`overlay`: the header is as high as they are); elsewhere the system's own bar stays, because a hidden
 * bar without buttons has none at all (the page draws none): a window that could not be closed or minimised.
 */
export function webAppWindowFrame(platform: Pick<Platform, 'windowFrame'>, overlay?: ControlsOverlay): WindowFrame {
  return platform.windowFrame({ x: 12, y: Math.round((WEB_APP_HEADER_HEIGHT - 14) / 2) }, overlay)
}

interface AppWindow {
  id: string
  win: BrowserWindow
  /** Read at creation: a closed window no longer lets us reach its webContents. */
  webContentsId: number
  page: Page
  state: LittleState
  /** The page the window opened on: a link to another site goes to the browser, not here. */
  startUrl: string
  /** The space the page came from: a lock on it closes the window. */
  spaceId: string
  /** The zoom given to the page last (1 until one is). */
  zoom: number
  profileId: string
}

export interface WebAppDeps {
  engine: Engine
  store: StateStore
  browser: Browser
  /** Windows by id, shared with the engine so that pages can attach to them. */
  windows: Map<string, BrowserWindow>
  /** Webcontents allowed to call the privileged IPC. */
  trusted: Set<number>
  /** Creates the BrowserWindow of an application (preload, frame style) and loads its UI. */
  createWindow: (id: string, request: WebAppRequest) => BrowserWindow
  focusMain: () => void
  /** Pops the menu ⋯ of a window, its right end at `at` (coordinates of the window's content). */
  popupMenu: (win: BrowserWindow, items: MenuItemConstructorOptions[], at: { x: number; y: number }) => void
  /** Settings › the permissions the sites were given. */
  openSitePermissions: () => void
  /** The view of the popover of the extensions (`ext=1`). */
  createExtensions: (id: string) => WebContentsView
}

/** Any http(s) page, whatever its length or its login: what `isWebAppUrl` refuses to keep as an application is still a site the header must name. */
const isHttpAddress = (url: string): boolean => /^https?:\/\//i.test(url) && URL.canParse(url)

/**
 * Sites in windows of their own ("Ouvrir comme application", setting `webAppWindows`). A window has no sidebar and no toolbar: a thin header
 * with the icon and the name of the site, back, reload and a menu ⋯, and the page below it, in the session of the space it came from. Created
 * only while the function is on (the application gates this object), at most `WEB_APPS_MAX` at a time, and closed with the function.
 * Nothing is kept: a closed window leaves no archive, no history entry of its own and no record that it existed.
 */
export class WebAppWindows {
  private readonly windows = new Map<string, AppWindow>()
  private counter = 0
  private stopped = false
  private readonly onAction = (event: IpcMainEvent, id: unknown, command: unknown): void => {
    const app = typeof id === 'string' ? this.windows.get(id) : undefined
    // The mini windows share this channel: an id that is not an application window is theirs.
    if (!app) return
    // Only the window's own UI may drive it, and only through its top frame.
    if (!isMainFrameSender(event)) return void console.warn('[web-app] ignored a command from a subframe')
    if (typeof command !== 'string' || (app.webContentsId !== event.sender.id && !this.popovers.owns(app.id, event.sender.id)) || shutByLock(Channel.littleAction)) return
    this.act(app, command as LittleCommand)
  }

  constructor(private readonly deps: WebAppDeps) {
    ipcMain.on(Channel.littleAction, this.onAction)
    this.popovers = new PlacePopovers({
      engine: deps.engine,
      state: () => deps.store.get(),
      trusted: deps.trusted,
      createView: deps.createExtensions,
      manage: () => {
        deps.browser.openOverlay({ panel: 'settings', pane: 'tools', anchor: 'extensions' })
        deps.focusMain()
      }
    })
    this.unregister = registerPlaceWindows((windowId) => {
      const app = [...this.windows.values()].find((w) => !w.win.isDestroyed() && w.win.id === windowId)
      return app && this.placeOf(app)
    })
    let rounded = deps.store.get().settings.roundedWindow
    this.unsubscribe = deps.store.subscribe?.(() => {
      this.pushAll()
      // « Fenêtre à taille arrondie » switched: the pages on screen take their new place at once.
      if (rounded === deps.store.get().settings.roundedWindow) return
      rounded = !rounded
      for (const app of this.windows.values()) this.layout(app)
    })
    deps.engine.onExtensionsChanged?.(() => this.pushAll())
  }

  private readonly popovers: PlacePopovers
  private readonly unregister: () => void
  private readonly unsubscribe?: () => void
  /** The extensions each header last drew: a change of the state that does not touch them sends nothing. */
  private readonly drawn = new Map<string, string>()

  private placeOf(app: AppWindow): PlaceWindow {
    return { pageId: app.id, profileId: app.profileId, place: 'app', url: app.state.url, title: app.state.title }
  }

  private buttons(app: AppWindow): LittleState['extensions'] {
    return placeButtons({ engine: this.deps.engine, state: () => this.deps.store.get() }, this.placeOf(app))
  }

  private pushAll(): void {
    if (this.stopped) return
    for (const app of this.windows.values()) if (JSON.stringify(this.buttons(app) ?? null) !== this.drawn.get(app.id)) this.push(app)
  }

  /** The function was switched off, or the application is quitting: the windows close and nothing listens any more. */
  stop(): void {
    this.stopped = true
    this.unregister()
    this.unsubscribe?.()
    ipcMain.removeListener(Channel.littleAction, this.onAction)
    for (const app of [...this.windows.values()]) if (!app.win.isDestroyed()) app.win.close()
    this.windows.clear()
  }

  count(): number {
    return this.windows.size
  }

  /**
   * A lock holds spaces shut (or the whole application): the windows made from them close, and their pages go with them. A window that shows a
   * live page is what the lock is there to hide, and its header would still answer (Ouvrir dans un onglet).
   */
  closeLocked(isLocked: (spaceId: string) => boolean): void {
    for (const app of [...this.windows.values()]) {
      if (!isLocked(app.spaceId)) continue
      if (!app.win.isDestroyed()) app.win.close()
      // The window's own `closed` event does the same; a window already gone must not keep its page.
      this.cleanup(app)
    }
  }

  /** States of the open windows, for the engine smoke test. */
  states(): LittleState[] {
    return [...this.windows.values()].map((w) => w.state)
  }

  /** Opens a window for the request; null (and a notice) when it cannot: too many open, or not a web address. */
  open(request: WebAppRequest): string | null {
    if (this.stopped) return null
    if (!isWebAppUrl(request.url)) {
      console.warn('[web-app] refused an address that is not a web page')
      return null
    }
    if (this.windows.size >= WEB_APPS_MAX) {
      this.deps.browser.showToast(t('web-apps.deja-web-apps-max-fenetres-d-application', { WEB_APPS_MAX }))
      return null
    }
    const id = `webapp-${++this.counter}`
    const { engine, store } = this.deps
    const win = this.deps.createWindow(id, request)
    this.deps.windows.set(id, win)
    this.deps.trusted.add(win.webContents.id)
    const update = (patch: PageUpdate): void => {
      const current = this.windows.get(id)
      if (!current || patch.url?.startsWith('chrome-error://')) return
      const url = patch.url ?? current.state.url
      // Another site than the one the window was opened on: the header names it, so that a page cannot pass for the application.
      const outside = isHttpAddress(url) && !staysInApp(current.startUrl, url) ? hostOf(url) : undefined
      const { outside: _was, ...state } = current.state
      current.state = {
        ...state,
        ...(outside ? { outside } : {}),
        url: patch.url ?? current.state.url,
        title: patch.title ?? current.state.title,
        canGoBack: patch.canGoBack ?? current.state.canGoBack,
        canGoForward: patch.canGoForward ?? current.state.canGoForward
      }
      if (patch.url !== undefined) this.applyZoom(current)
      this.push(current)
    }
    const noop = (): void => {}
    // The window is the page's only home: no other window shows its tab, and the profile is the one of the space it came from (its cookies and logins).
    const page = engine.createPage(
      { id, profileId: request.profileId, windowId: id },
      {
        update,
        // A link that opens a window stays here when it is the same site, and goes to the browser as a tab otherwise.
        openWindow: (target) => {
          if (!isPageOpenUrl(target)) return void console.warn(`[web-app] ignored a link to a non-web address: ${String(target).split(':')[0]}:`)
          if (staysInApp(request.url, target)) this.windows.get(id)?.page.loadURL(target)
          else {
            this.deps.browser.dispatch({ type: 'tab/open', url: target })
            this.deps.focusMain()
          }
        },
        focused: noop,
        // The page of this window hides ads and banners like a tab's does.
        domReady: () => this.deps.browser.hideAdsOn(id, page, () => this.windows.get(id)?.state.url, () => this.windows.get(id)?.page === page),
        found: noop,
        searchSelection: noop,
        copyLink: (target) => copyableUrl(target, store.get().settings.stripCopiedLinks),
        // A page that closes itself takes its window with it.
        closed: () => this.windows.get(id)?.win.close(),
        copyImageText: (copyImage) => copyTextOfImage(
          copyImage,
          (message, copied) => showHeaderNotice(() => this.windows.get(id), (window) => this.push(window), message, { copied }),
          () => showHeaderNotice(() => this.windows.get(id), (window) => this.push(window), t('browser.lecture-du-texte'), { stays: true })
        ),
        devToolsFailed: (message) => this.tellToolsFailed(id, message),
        shortcut: (input) => this.shortcut(id, input)
      }
    )
    const app: AppWindow = {
      id,
      win,
      webContentsId: win.webContents.id,
      page,
      startUrl: request.url,
      spaceId: request.spaceId,
      zoom: 1,
      profileId: request.profileId,
      state: { id, url: request.url, title: request.name, canGoBack: false, canGoForward: false, bar: false, downloads: [], spaces: [], app: { name: request.name, ...(request.icon ? { icon: request.icon } : {}) } }
    }
    this.windows.set(id, app)
    win.on('resize', () => this.layout(app))
    win.on('blur', () => this.popovers.blurred(id, win))
    win.on('closed', () => this.cleanup(app))
    // The window keeps the name of the site: the title of the header's own page must not replace it.
    win.on('page-title-updated', (event) => event.preventDefault())
    // Keys of the header are the window's shortcuts too, before the menu bar can take them for the main window.
    win.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && this.shortcut(id, input)) event.preventDefault()
    })
    win.webContents.once('did-finish-load', () => this.push(app))
    this.layout(app)
    page.loadURL(request.url)
    this.applyZoom(app)
    win.show()
    return id
  }

  /** Closes a window (the engine test uses it). */
  close(id: string): void {
    this.windows.get(id)?.win.close()
  }

  /** Runs a header command on a window exactly as its UI would (the engine test uses it). */
  command(id: string, command: LittleCommand): void {
    const app = this.windows.get(id)
    if (app) this.act(app, command)
  }

  private shortcut(id: string, input: KeyInput): boolean {
    const app = this.windows.get(id)
    if (!app) return false
    // ⌥⌘I, ⌥⌘J, ⌥⌘C and F12 open the tools of this window's page: left to the menu bar they would open those of a tab of the main window.
    const tools = devToolsRequestForKey(input, this.deps.store.get().settings.keyBindings, currentPlatform().id)
    if (tools) {
      this.openTools(app, tools)
      return true
    }
    // « Open Location » (⌘L), as the user set it, shows the address here: there is no command bar in this window.
    const bindings = this.deps.store.get().settings.keyBindings
    const platform = currentPlatform().id
    const pressed = acceleratorOf(input, platform)
    const location = effectiveAccelerator('openLocation', bindings, platform)
    if (pressed && location && (platform === 'darwin' ? location === pressed : samePress(location, pressed, platform))) {
      this.act(app, 'address')
      return true
    }
    const command = littleKeyCommand(input, bindings, platform)
    if (!command) return false
    this.act(app, command)
    return true
  }

  /** The developer tools of the window's page. A window like this has no toast: what failed is said in a box on the window. */
  private openTools(app: AppWindow, request: DevToolsRequest): void {
    void runDevTools(app.page, request, (message) => this.tellToolsFailed(app.id, message))
  }

  private tellToolsFailed(id: string, message: string): void {
    const win = this.windows.get(id)?.win
    if (win && !win.isDestroyed()) void dialog.showMessageBox(win, { type: 'warning', message })
  }

  private layout(app: AppWindow): void {
    if (app.win.isDestroyed()) return
    const { width, height } = app.win.getContentBounds()
    const room = { x: 0, y: WEB_APP_HEADER_HEIGHT, width: Math.max(0, width), height: Math.max(0, height - WEB_APP_HEADER_HEIGHT) }
    const place = this.deps.store.get().settings.roundedWindow ? roundedPlace(room, app.zoom) : { page: room }
    app.page.show(place.page)
    if (JSON.stringify(place.rounded) !== JSON.stringify(app.state.rounded)) {
      const { rounded: _old, ...state } = app.state
      app.state = place.rounded ? { ...state, rounded: place.rounded } : state
      this.push(app)
    }
    this.popovers.layout(app.id, app.win)
  }

  private push(app: AppWindow): void {
    const wc = app.win.webContents
    if (app.win.isDestroyed() || wc.isDestroyed()) return
    const extensions = this.buttons(app)
    this.drawn.set(app.id, JSON.stringify(extensions ?? null))
    wc.send(Channel.littleState, extensions ? { ...app.state, extensions } : app.state)
    this.popovers.send(this.placeOf(app), app.win, app.state)
  }

  private act(app: AppWindow, command: LittleCommand): void {
    if (this.popovers.handle(command, this.placeOf(app), app.win, app.state)) return
    switch (command) {
      case 'back':
        return app.page.goBack()
      case 'forward':
        return app.page.goForward()
      case 'reload':
        return app.page.reload()
      case 'copy-url':
        // Electron 45's clipboard is asynchronous: the tick only shows once the address is really there.
        return void clipboard.writeText(copyableUrl(app.state.url, this.deps.store.get().settings.stripCopiedLinks)).then(
          () => showHeaderNotice(() => this.windows.get(app.id), (window) => this.push(window), t('panels.adresse-copiee'), { copied: true }),
          (error: unknown) => console.error('[web-app] cannot copy the address:', error instanceof Error ? error.message : String(error))
        )
      case 'open-in-main':
        return this.promote(app)
      case 'close':
        return app.win.close()
      case 'app-menu':
        return this.openMenu(app)
      case 'address':
        app.state = { ...app.state, addressBar: true }
        // The keys go to the header: the address is selected there, ready to be copied.
        app.win.webContents.focus()
        return this.push(app)
      case 'address-close': {
        const { addressBar: _open, ...state } = app.state
        app.state = state
        app.page.focus()
        return this.push(app)
      }
      // The header listens now: what was sent as its page loaded may have come before it listened.
      case 'ready':
        return this.push(app)
      default:
      // The other commands (the space picker, the tray, the bar) belong to mini windows: an application window has none of them.
    }
  }

  /** The menu ⋯, under the right end of the header. */
  private openMenu(app: AppWindow): void {
    if (app.win.isDestroyed()) return
    // A window closed, or locked away, while its menu was up does nothing.
    const still = (run: () => void) => (): void => void (this.windows.get(app.id) === app && !shutByLock(Channel.littleAction) && run())
    const items: MenuItemConstructorOptions[] = [
      { label: t('panels.copier-l-adresse'), click: still(() => this.act(app, 'copy-url')) },
      { label: t('web-apps.ouvrir-dans-lucium'), click: still(() => this.act(app, 'open-in-main')) },
      { label: t('sidebar.recharger'), click: still(() => this.act(app, 'reload')) },
      { type: 'separator' },
      {
        label: t('web-apps.taille-du-texte'),
        submenu: [
          { label: t('menu.zoom-avant'), click: still(() => this.zoom(app, 1)) },
          { label: t('menu.zoom-arriere'), click: still(() => this.zoom(app, -1)) },
          { label: t('menu.taille-reelle'), click: still(() => this.zoom(app, 0)) }
        ]
      },
      { label: t('web-apps.autorisations-du-site'), click: still(() => this.deps.openSitePermissions()) }
    ]
    this.deps.popupMenu(app.win, items, { x: app.win.getContentBounds().width - 8, y: WEB_APP_HEADER_HEIGHT })
  }

  /** The zoom is the site's (the setting of the tabs, shared/site-zoom.ts): chosen here, it holds in a tab too. */
  private zoom(app: AppWindow, step: -1 | 0 | 1): void {
    const host = hostOf(app.state.url)
    if (!host) return
    const zooms = this.deps.store.get().settings.siteZoom
    const next = step === 0 ? 1 : stepZoom(siteZoomOf(zooms, app.state.url), step)
    this.deps.browser.dispatch({ type: 'settings/update', patch: { siteZoom: withSiteZoom(zooms, host, next) } })
    app.zoom = next
    app.page.setZoom(next)
    this.layout(app)
  }

  private applyZoom(app: AppWindow): void {
    const factor = siteZoomOf(this.deps.store.get().settings.siteZoom, app.state.url)
    if (factor === app.zoom) return
    app.zoom = factor
    app.page.setZoom(factor)
    this.layout(app)
  }

  /** "Ouvrir dans Lucium": the page on screen becomes a tab of the main window and the application window closes. */
  private promote(app: AppWindow): void {
    if (!isHttpAddress(app.state.url)) return
    this.deps.browser.dispatch({ type: 'tab/open', url: app.state.url })
    if (!app.win.isDestroyed()) app.win.close()
    this.deps.focusMain()
  }

  private cleanup(app: AppWindow): void {
    if (!this.windows.delete(app.id)) return
    this.drawn.delete(app.id)
    this.popovers.close(app.id, app.win)
    this.deps.trusted.delete(app.webContentsId)
    this.deps.windows.delete(app.id)
    this.deps.browser.forgetBlockerCss(app.id)
    app.page.destroy()
  }
}
