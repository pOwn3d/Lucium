// A part of main() (index.ts), moved out as it was: the windows of their own, made at the start and opened on demand. The mini windows,
// the floating video (« Image dans l'image »), Réglages, the task manager and À propos, with what tells the browser and the
// engine how to open them. Called once, after the first window and its browser exist. (The Extensions page is no window: it is a tab, Browser.openExtensionsTab.)

import { app, BrowserWindow, nativeTheme, screen, WebContentsView, type WebContents, type WebPreferences } from 'electron'
import { FLOATING_MIN_WIDTH } from '@shared/floating-video'
import { t } from '@shared/i18n'
import type { SettingsAnchor, SettingsPane } from '@shared/ipc'
import { panelWindowBackground } from '@shared/panel-window'
import { settingsHash } from '@shared/settings-target'
import type { ElectronEngine } from '../engine/electron-engine'
import type { HistoryBook } from '../history'
import type { currentPlatform } from '../platform'
import type { StateStore, WindowView } from '../store'
import type { Browser } from './browser'
import { FullscreenNotice } from './fullscreen-notice'
import { VideoSpace } from './video-space'
import { FloatingVideo } from './floating-video'
import { DrawnMenus, setDrawnMenus } from './drawn-menu'
import { keyboardLayout } from './keyboard-layout'
import { CallWindow } from './call-window'
import { CALL_WINDOW_MIN } from '@shared/call-window'
import { LITTLE_TRAFFIC_LIGHTS } from '@shared/little-window'
import { LittleArc } from './little'
import { electronDisplays, PanelScaling } from './panel-scaling'
import { setTaskManagerOpener } from './resource-ipc'
import { getLockService } from '../lock-service'
import { TEXT_WINDOW_MIN, TextTranslateWindow, setTextWindow } from './text-translate-window'
import { SETTINGS_WINDOW_OPTIONS, SettingsWindow } from './settings-window'
import { fileMemory } from './settings-window-memory'
import { defaultSettingsHeight } from '@shared/settings-window-bounds'
import { join } from 'node:path'
import type { Surface } from './surface-load'
import { TaskManager } from './task-manager'
import { getSyncService } from '../sync/registry'

export interface OwnWindowsDeps {
  engine: ElectronEngine
  /** The view of the first window on the shared state. */
  store: WindowView
  sharedStore: StateStore
  /** The browser of the first window. */
  browser: Browser
  history: HistoryBook
  /** Every window the engine can attach pages to. */
  windows: Map<string, BrowserWindow>
  /** The web contents of our own interface. */
  trusted: Set<number>
  focusMain: () => void
  webPreferences: WebPreferences
  platform: ReturnType<typeof currentPlatform>
  /** Loads a surface of the interface, locked to our own pages (index.ts, `load`). */
  load: (target: WebContents, surface: Surface) => void
  /** The calls the menus list changed (shell/call-window.ts). */
  callsChanged: () => void
}

export interface OwnWindows {
  little: LittleArc
  settings: SettingsWindow
  taskManager: TaskManager
  aboutWindow: TaskManager
}

export function createOwnWindows({ engine, store, sharedStore, browser, history, windows, trusted, focusMain, webPreferences, platform, load, callsChanged }: OwnWindowsDeps): OwnWindows {
  const little = new LittleArc({
    engine,
    store,
    browser,
    history,
    windows,
    trusted,
    focusMain,
    // The screen of the window the link comes from, else the one of the pointer (a link from another application has no window of ours).
    workArea: (near) => (near ? screen.getDisplayMatching(near) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())).workArea,
    createWindow: (id, bar, bounds) => {
      // The first state is the command bar alone (490 x 329); the window only gets its minimum size once a page is chosen.
      const lw = new BrowserWindow({
        ...bounds,
        minWidth: bar ? undefined : 480,
        minHeight: bar ? undefined : 360,
        resizable: !bar,
        show: false,
        backgroundColor: panelWindowBackground(nativeTheme.shouldUseDarkColors),
        // The window buttons in the middle of the 32 px header the window draws (shared/little-window.ts). Its corners and its shadow are the system's:
        // a window with a title bar takes no radius of its own (`roundedCorners` only switches them off on a frameless one).
        ...platform.windowFrame(LITTLE_TRAFFIC_LIGHTS),
        webPreferences
      })
      platform.hideWindowMenu(lw)
      load(lw.webContents, { page: 'littlearc', query: bar ? { id, bar: '1' } : { id } })
      return lw
    },
    createPicker: (id) => {
      const view = new WebContentsView({ webPreferences })
      view.setBackgroundColor('#00000000')
      load(view.webContents, { page: 'littlearc', query: { id, picker: '1' } })
      return view
    },
    createExtensions: (id) => {
      const view = new WebContentsView({ webPreferences })
      view.setBackgroundColor('#00000000')
      load(view.webContents, { page: 'littlearc', query: { id, ext: '1' } })
      return view
    },
    createTray: (id) => {
      const view = new WebContentsView({ webPreferences })
      view.setBackgroundColor('#00000000')
      load(view.webContents, { page: 'littlearc', query: { id, tray: '1' } })
      return view
    }
  })
  browser.setLittleOpener((url, origin, window) => little.openLink(url, origin, window))
  // « Image dans l'image » asked from Lucium (the menu, the media player): the live view of the tab in a small window without a frame, above the others,
  // with a bar of controls over it (shell/floating-video.ts). One for the whole group of windows. Its own content is black and loads nothing: the page
  // is lent to it, and the bar is a view of the interface laid over the page.
  const floatingVideo = new FloatingVideo({
    windows,
    trusted,
    createWindow: (bounds) =>
      new BrowserWindow({
        ...bounds,
        minWidth: FLOATING_MIN_WIDTH,
        minHeight: Math.round(FLOATING_MIN_WIDTH / 4),
        frame: false,
        show: false,
        resizable: true,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        hasShadow: true,
        backgroundColor: '#000000',
        title: t('floating-video.titre-sans-site'),
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webviewTag: false }
      }),
    createBar: () => {
      const view = new WebContentsView({ webPreferences })
      view.setBackgroundColor('#00000000')
      load(view.webContents, { page: 'floating-video' })
      return view
    },
    workArea: (near) => (near ? screen.getDisplayMatching(near) : screen.getPrimaryDisplay()).workArea,
    place: {
      get: () => sharedStore.get().settings.floatingVideoPlace,
      set: (place) => sharedStore.dispatch({ type: 'settings/update', patch: { floatingVideoPlace: place } })
    },
    beforeFloat: () => {
      callWindow.release()
      videoSpace.dismiss()
    }
  })
  browser.setFloatingVideo(floatingVideo)
  // The menu of a page drawn by Lucium (shell/drawn-menu.ts): one view of the interface, transparent, laid over the window whose page was clicked. Not in
  // the engine checks: they read the entries of the page's menu from the system's menu (`Menu.buildFromTemplate`), which has the same ones.
  if (!process.argv.includes('--smoke')) {
    setDrawnMenus(
      new DrawnMenus({
        trusted,
        look: () => store.get().settings,
        createView: () => {
          const view = new WebContentsView({ webPreferences })
          view.setBackgroundColor('#00000000')
          load(view.webContents, { page: 'drawn-menu' })
          return view
        }
      })
    )
  }
  // The call mini window: the whole page of a tab in a call under a band of the interface (shell/call-window.ts). One floating window at a time.
  const callWindow = new CallWindow({
    windows,
    trusted,
    platform: process.platform,
    bindings: () => store.get().settings.keyBindings,
    layout: keyboardLayout,
    createWindow: (bounds) => {
      const cw = new BrowserWindow({
        ...bounds,
        minWidth: CALL_WINDOW_MIN.width,
        minHeight: CALL_WINDOW_MIN.height,
        frame: false,
        show: false,
        resizable: true,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        hasShadow: true,
        backgroundColor: panelWindowBackground(nativeTheme.shouldUseDarkColors),
        title: t('call-window.titre-sans-site'),
        webPreferences
      })
      load(cw.webContents, { page: 'call-window' })
      return cw
    },
    workArea: (near) => (near ? screen.getDisplayMatching(near) : screen.getPrimaryDisplay()).workArea,
    beforeOpen: () => {
      floatingVideo.release()
      videoSpace.dismiss()
    }
  })
  browser.setCallWindow(callWindow, callsChanged)
  // « Vidéo en plein écran dans son Space » (macOS, off by default): the page of a tab in full screen in a window of its own (shell/video-space.ts).
  const videoSpace = new VideoSpace({
    windows,
    createWindow: (near) =>
      new BrowserWindow({
        ...screen.getDisplayMatching(near.getBounds()).workArea,
        show: false,
        fullscreenable: true,
        backgroundColor: '#000000',
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webviewTag: false }
      }),
    createNotice: (win, relayout) => new FullscreenNotice(win, relayout),
    pointer: (win) => ({ at: screen.getCursorScreenPoint(), display: screen.getDisplayMatching(win.getBounds()).bounds })
  })
  browser.setVideoSpace(videoSpace)
  // File › New Mini Window opens the window in its first state: a small window with the command bar alone.
  browser.setLittleBarOpener((from) => little.openBar(from))
  // An error page's « Ouvrir en mini-fenêtre » opens the address in one of these windows.
  engine.setMiniWindowOpener((url, pageId) => browser.openLittle(url, pageId))
  // The page of a crashed tab leads to Aide › Signaler un problème… in the window that holds the tab.
  engine.setProblemReporter((pageId) => browser.problemReporter(pageId))

  // The windows of their own (Réglages, the task manager, À propos) take the size the screen they open on gives the panels (Settings › Apparence):
  // their size is multiplied and their page zoomed by that factor, and they follow it while they are open (shell/panel-scaling.ts).
  const panelScaling = new PanelScaling({
    store: sharedStore,
    displays: electronDisplays(screen),
    around: () => BrowserWindow.getFocusedWindow()?.getBounds() ?? null,
    setTimer: (run, ms) => setTimeout(run, ms),
    clearTimer: (timer) => clearTimeout(timer as NodeJS.Timeout)
  })
  const settings = new SettingsWindow({
    browser,
    trusted,
    // The size and the place it was left at (SPEC § 19.4), in the data folder.
    memory: fileMemory(join(app.getPath('userData'), 'settings-window.json'), () => screen.getAllDisplays().map((display) => display.workArea)),
    createWindow: (pane: SettingsPane, anchor?: SettingsAnchor) => {
      // 760 high, or 85 % of the screen it opens on when that is shorter.
      const around = BrowserWindow.getFocusedWindow()?.getBounds()
      const area = (around ? screen.getDisplayMatching(around) : screen.getPrimaryDisplay()).workArea
      const sw = panelScaling.open({ ...SETTINGS_WINDOW_OPTIONS, height: defaultSettingsHeight(area.height) }, (options) => new BrowserWindow({ ...options, backgroundColor: panelWindowBackground(nativeTheme.shouldUseDarkColors), webPreferences }), true)
      platform.hideWindowMenu(sw)
      load(sw.webContents, { page: 'settings', hash: settingsHash(pane, anchor) })
      return sw
    },
    // The Mac listens for the iPhone only while the page « Synchronisation » is open: the window closes with the Settings window (docs/synchronisation.md §6.1).
    onClosed: () => void getSyncService()?.leave().catch((error: unknown) => console.error('[sync] the window could not be closed with the Settings:', error))
  })
  browser.setSettingsOpener((pane, anchor) => settings.open(pane, anchor))
  const taskManager = new TaskManager({
    trusted,
    createWindow: () => {
      const tw = panelScaling.open(
        { width: 760, height: 480, minWidth: 720, minHeight: 300 },
        (size) =>
          new BrowserWindow({
            ...size,
            show: false,
            title: t('app.gestionnaire-de-taches'),
            backgroundColor: panelWindowBackground(nativeTheme.shouldUseDarkColors),
            webPreferences
          })
      )
      platform.hideWindowMenu(tw)
      load(tw.webContents, { page: 'taskmanager' })
      return tw
    }
  })
  // « Gestionnaire complet… » of the resource panel of the sidebar opens the same window as the menu.
  setTaskManagerOpener(() => taskManager.open())
  // So does the page of a crashed tab, in every window but a guest's.
  engine.setTaskManagerOpener((pageId) => (browser.hasTaskManager(pageId) ? () => taskManager.open() : undefined))

  // Lucium › À propos de Lucium: a small window in the theme, one at a time, trusted only while it exists (the same holder as the task manager's).
  const aboutWindow = new TaskManager({
    trusted,
    createWindow: () => {
      const aw = panelScaling.open(
        { width: 400, height: 520 },
        (size) =>
          new BrowserWindow({
            ...size,
            useContentSize: true,
            resizable: false,
            minimizable: false,
            maximizable: false,
            fullscreenable: false,
            show: false,
            title: t('menu.a-propos-d-lucium'),
            backgroundColor: panelWindowBackground(nativeTheme.shouldUseDarkColors),
            webPreferences
          })
      )
      platform.hideWindowMenu(aw)
      load(aw.webContents, { page: 'about' })
      return aw
    }
  })
  // ⋯ › « Traduire du texte… »: its own small window, one at a time, trusted only while it exists.
  const textTranslate = new TextTranslateWindow({
    trusted,
    memoryPath: join(app.getPath('userData'), 'translate-text-window.json'),
    locked: (spaceId) => getLockService()?.isAppLocked() === true || (spaceId !== null && getLockService()?.isSpaceLocked(spaceId) === true),
    workAreas: () => screen.getAllDisplays().map((display) => display.workArea),
    create: (bounds) => {
      const win = new BrowserWindow({
        ...bounds,
        minWidth: TEXT_WINDOW_MIN.width,
        minHeight: TEXT_WINDOW_MIN.height,
        show: false,
        title: t('translate.text-title'),
        fullscreenable: false,
        maximizable: false,
        backgroundColor: panelWindowBackground(nativeTheme.shouldUseDarkColors),
        webPreferences
      })
      platform.hideWindowMenu(win)
      win.webContents.on('before-input-event', (event, input) => {
        if (input.type === 'keyDown' && (input.key === 'Escape' || (input.key.toLowerCase() === 'w' && (input.meta || input.control)))) {
          event.preventDefault()
          win.close()
        }
      })
      win.on('moved', () => textTranslate.keepBounds())
      win.on('resized', () => textTranslate.keepBounds())
      win.on('close', () => textTranslate.keepBounds())
      load(win.webContents, { page: 'translate-text' })
      return {
        webContentsId: win.webContents.id,
        isDestroyed: () => win.isDestroyed(),
        focus: () => win.focus(),
        show: () => win.show(),
        close: () => win.close(),
        bounds: () => win.getBounds(),
        setPinned: (on) => win.setAlwaysOnTop(on),
        onClosed: (run) => void win.on('closed', run),
        onReady: (run) => void win.once('ready-to-show', run),
        reload: () => win.webContents.reload()
      }
    }
  })
  setTextWindow(textTranslate)
  return { little, settings, taskManager, aboutWindow }
}
