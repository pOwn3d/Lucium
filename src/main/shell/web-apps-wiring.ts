// A part of main() (index.ts), moved out as it was: the gate of « Ouvrir un site comme application ». Called once, where its lines were
// (after the gates exist, before the automatic update): what it installs comes in the same order as before.

import { BrowserWindow, Menu, nativeTheme, screen, type WebContents, type WebPreferences, WebContentsView } from 'electron'
import { panelWindowBackground } from '@shared/panel-window'
import { littleWindowBounds } from '@shared/little-window'
import { controlsOverlay } from '@shared/window-controls'
import type { ElectronEngine } from '../engine/electron-engine'
import type { WindowView } from '../store'
import { Browser } from './browser'
import { showDrawnTemplate } from './drawn-context-menu'
import type { FeatureGates } from './feature-gate'
import type { Surface } from './surface-load'
import { WebAppWindows, webAppWindowFrame } from './web-apps'
import { currentPlatform, type ControlsOverlay } from '../platform'

export interface WebAppsDeps {
  gates: FeatureGates
  engine: ElectronEngine
  /** The view of the first window on the shared state. */
  store: WindowView
  /** The browser of the first window. */
  browser: Browser
  /** Every window the engine can attach pages to. */
  windows: Map<string, BrowserWindow>
  /** The web contents of our own interface. */
  trusted: Set<number>
  focusMain: () => void
  webPreferences: WebPreferences
  /** Loads a surface of the interface, locked to our own pages (index.ts, `load`). */
  load: (target: WebContents, surface: Surface) => void
}

/** Gates the manager of the application windows; answers the one that runs now, or null while the setting is off. */
export function installWebApps({ gates, engine, store, browser, windows, trusted, focusMain, webPreferences, load }: WebAppsDeps): () => WebAppWindows | null {
  // Settings › Fonctions › "Ouvrir un site comme application": the manager of the application windows exists while the setting is on (it listens to the
  // IPC of its windows and nothing else); switching the setting off closes the windows and removes the listener. A private window never opens one.
  let webApps: WebAppWindows | null = null
  gates.gate('pwa', {
    start: () => {
      const apps = new WebAppWindows({
        engine,
        store,
        browser,
        windows,
        trusted,
        focusMain,
        popupMenu: (win, items, at) => {
          if (!showDrawnTemplate(win, items, false, { ...at, align: 'end' })) Menu.buildFromTemplate(items).popup({ window: win })
        },
        openSitePermissions: () => {
          focusMain()
          browser.openOverlay({ panel: 'settings', pane: 'protection', anchor: 'permissions' })
        },
        createExtensions: (id) => {
          const view = new WebContentsView({ webPreferences })
          view.setBackgroundColor('#00000000')
          load(view.webContents, { page: 'littlearc', query: { id, ext: '1' } })
          return view
        },
        createWindow: (id, request) => {
          const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
          // Windows: the system's three buttons over the right end of the header. The header is dark or light with the system's scheme (little.css, `.wa`), so
          // the symbols are, and they follow it when it changes (below).
          const controls = (): ControlsOverlay => controlsOverlay({ kind: 'app', margin: 0, toolbar: false, split: false, privateBar: false, appearance: nativeTheme.shouldUseDarkColors ? 'dark' : 'light' })
          const aw = new BrowserWindow({
            ...littleWindowBounds(area),
            minWidth: 480,
            minHeight: 360,
            show: false,
            title: request.name,
            backgroundColor: panelWindowBackground(nativeTheme.shouldUseDarkColors),
            // The lights are centred on the header (WEB_APP_HEADER_HEIGHT); Windows lays its buttons over it; elsewhere the system's title bar stays (the platform layer).
            ...webAppWindowFrame(currentPlatform(), controls()),
            webPreferences
          })
          currentPlatform().hideWindowMenu(aw)
          load(aw.webContents, { page: 'littlearc', query: { id, app: '1' } })
          if (currentPlatform().facts.controlsOverlay) {
            const follow = (): void => void (!aw.isDestroyed() && currentPlatform().syncControlsOverlay(aw, controls()))
            nativeTheme.on('updated', follow)
            aw.once('closed', () => nativeTheme.removeListener('updated', follow))
          }
          return aw
        }
      })
      Browser.setWebAppOpener((request) => apps.open(request))
      webApps = apps
      return () => {
        Browser.setWebAppOpener(null)
        apps.stop()
        if (webApps === apps) webApps = null
      }
    }
  })
  return () => webApps
}
