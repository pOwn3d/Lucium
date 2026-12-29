// The platform layer: every call of the main process that exists on one operating system and not on the others, behind one interface. The
// rest of the code asks `platform` instead of reading `process.platform` and calling a macOS-only Electron method. On macOS each method
// does exactly what the code did before it was moved here; elsewhere it does the nearest thing that is safe, or nothing and says so by its result.
//
// What is written for Windows and Linux is held by tests that play each system on any machine (`createPlatform('win32')`), and partly run by the
// CI and in virtual machines (docs/plateformes.md says which); no real machine has been used. Electron objects are handed in by the caller (a
// window, the system preferences), so this file imports neither Electron nor, at start-up, anything that touches the disk.

import { isStorePackage } from './windows-store'
import { execFile } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import { parsePmsetPercent, parseSysfsCapacity, parseWmiCharge } from '@shared/battery-saver'
import { effectiveAccelerator, secondAccelerator, type KeyBindings } from '@shared/keybindings'
import { linksFromArgv, PLATFORM_FACTS, platformOf, settingsLink, splitPathList, type PlatformFacts, type PlatformId, type SettingsPane } from '@shared/platform'
import type { ControlsOverlay } from '@shared/window-controls'
import { NO_TOUCH_ID, type TouchIdPort } from '../lock-service'
import { adaptMenuTemplate } from './menu'
import { browserDataDir, importAvailable as sourceAvailable, type PathEnv, type SourceFolder } from './paths'

export interface Point {
  x: number
  y: number
}

/** The part of a window's constructor options that decides how its title bar looks. */
export interface WindowFrame {
  titleBarStyle?: 'hidden'
  trafficLightPosition?: Point
  titleBarOverlay?: { color: string; symbolColor: string; height: number }
  /** Linux: the menu bar stays in the window, always shown (design handoff § 14, MENUS.md § 4); Alt does not hide it. */
  autoHideMenuBar?: boolean
}

export type { ControlsOverlay }

/** What a window must have for the calls below; `BrowserWindow` has all of them (on its own platform). */
export interface VibrancyWindow {
  setVibrancy(material: string | null): void
}
export interface TrafficLightWindow {
  setWindowButtonVisibility(visible: boolean): void
  setWindowButtonPosition(position: Point | null): void
}
export interface MenuWindow {
  removeMenu(): void
}
export interface HiddenMenuWindow {
  setMenuBarVisibility(visible: boolean): void
}
/** A window whose menu bar is taken away for good. */
export interface SealedMenuWindow extends HiddenMenuWindow {
  setAutoHideMenuBar(hide: boolean): void
}
export interface ControlsWindow {
  setTitleBarOverlay(options: Partial<ControlsOverlay>): void
}

/** `systemPreferences`, for the two calls Touch ID needs. */
export interface TouchIdSource {
  canPromptTouchID(): boolean
  promptTouchID(reason: string): Promise<void>
}

/** The reads the battery needs, handed in so a test never runs a program or reads a file of the machine. */
export interface PlatformSeams {
  /** The text `pmset -g batt` prints; rejects when it cannot run. */
  pmset?: () => Promise<string>
  /** What Windows prints for the charge of each battery, one number per line; rejects when it cannot run. */
  wmiCharge?: () => Promise<string>
  /** The names in /sys/class/power_supply. */
  powerSupplies?: () => Promise<string[]>
  /** A text file of /sys/class/power_supply. */
  readText?: (path: string) => Promise<string>
}

/** The `appId` of electron-builder.yml, which the NSIS installer writes on the shortcuts of Lucium (platform.test.ts holds the two together). */
export const APP_USER_MODEL_ID = 'app.lucium.browser'

/** `app`, for the call that names the application to Windows. */
export interface AppIdentity {
  setAppUserModelId(id: string): void
}

const POWER_SUPPLY_DIR = '/sys/class/power_supply'

/** By its full path, so that a `powershell.exe` found earlier on the PATH or in the working folder is never the one that runs. */
const powershell = (): string => `${process.env['SystemRoot'] ?? 'C:\\Windows'}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`

const realSeams: Required<PlatformSeams> = {
  // A fixed command, no value of anybody's in it. A longer limit than `pmset`: PowerShell is slow to start. `windowsHide`: no console may flash.
  wmiCharge: () =>
    new Promise((resolve, reject) => {
      const args = ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance -ClassName Win32_Battery -ErrorAction Stop).EstimatedChargeRemaining']
      execFile(powershell(), args, { timeout: 10_000, windowsHide: true }, (error, stdout) => (error ? reject(error) : resolve(stdout)))
    }),
  pmset: () =>
    new Promise((resolve, reject) => {
      execFile('pmset', ['-g', 'batt'], { timeout: 3000 }, (error, stdout) => (error ? reject(error) : resolve(stdout)))
    }),
  powerSupplies: () => readdir(POWER_SUPPLY_DIR),
  readText: (path) => readFile(path, 'utf8')
}

export interface Platform {
  readonly id: PlatformId
  readonly facts: PlatformFacts
  /**
   * The options of a window whose title bar the page draws: macOS keeps the system's three buttons at `trafficLight`; Windows lays them over the right end
   * of the window, in the colours of `overlay`, when it is given (`facts.controlsOverlay`); anywhere else, and without `overlay`, the system's own title bar stays.
   * Linux (no menu bar of the system, no buttons over the page) keeps the menus of the application in a bar of the window, shown for good.
   */
  windowFrame(trafficLight: Point, overlay?: ControlsOverlay): WindowFrame
  /**
   * What a browser window is given where it draws its menu bar itself (Linux): the system's is hidden. The menu stays installed, so its shortcuts
   * answer, and Alt shows the system's bar as before.
   */
  browserWindowMenu(): Pick<WindowFrame, 'autoHideMenuBar'>
  /** The icon a window carries where the system takes none from the package (an AppImage has no desktop entry). `read` is called on Linux only. */
  windowIcon<T>(read: () => T): { icon?: T }
  /** Gives the buttons laid over a window (see `windowFrame`) new colours or a new height. False when this system has none (nothing was called). */
  syncControlsOverlay(win: ControlsWindow, overlay: ControlsOverlay): boolean
  /** Puts the material behind the window ('none' removes it). False when the system has none (nothing was called). */
  applyVibrancy(win: VibrancyWindow, material: string): boolean
  /** Shows or hides the three buttons and puts them at `position`. False when the system has none. */
  syncTrafficLights(win: TrafficLightWindow, lights: { visible: boolean; position: Point }): boolean
  /** Shows or hides the three buttons. False when the system has none. */
  setWindowButtonVisibility(win: Pick<TrafficLightWindow, 'setWindowButtonVisibility'>, visible: boolean): boolean
  /** Takes the menu bar off a window (where each window carries one). False on macOS, where the menu is the application's. */
  removeWindowMenu(win: MenuWindow): boolean
  /**
   * Hides the menu bar of a secondary window (Settings, About, a mini window…) where each window carries one. The menu stays on the window, so that its
   * shortcuts answer. False on macOS, where there is nothing to hide.
   */
  hideWindowMenu(win: HiddenMenuWindow): boolean
  /**
   * Linux: takes the system's menu bar of a browser window away for good once the menu is installed. `browserWindowMenu` only hides it, and a bar that hides
   * itself comes back above the one Lucium draws when Alt is pressed alone. Not before the menu is there: a window whose bar does not hide itself shows it as it gets its menu.
   */
  sealWindowMenu(win: SealedMenuWindow): boolean
  /**
   * Gives the process the identifier of the installer's shortcuts, by which Windows ties a notification to Lucium. To call before `ready`.
   * False on the other systems, which have no such thing (nothing was called).
   */
  declareAppUserModelId(application: AppIdentity): boolean
  /** Touch ID as the lock wants it: the system's on macOS, never available elsewhere. */
  touchId(source: TouchIdSource): TouchIdPort
  /** The charge of the battery, 0 to 100, or null when this system cannot say. */
  batteryPercent(): Promise<number | null>
  /** The menu template for this system (macOS: the same object). */
  adaptMenu<T extends Parameters<typeof adaptMenuTemplate>[1]>(template: T): T
  /** The accelerator of a command on this system. */
  accelerator(commandId: string, bindings: KeyBindings | undefined): string | undefined
  /** The second press of a command on this system, when it has one in force (shared/keybindings.ts). */
  secondAccelerator(commandId: string, bindings: KeyBindings | undefined): string | undefined
  settingsLink(pane: SettingsPane): string | null
  importAvailable(sourceId: string): boolean
  browserDataDir(source: SourceFolder, env: PathEnv): string | null
  splitPathList(value: string): string[]
  /** The links in the command line of a first launch. macOS also brings the links of other applications by the `open-url` event, and reads no `file:` address here. */
  commandLineLinks(argv: readonly string[]): string[]
}

export function createPlatform(id: PlatformId, seams: PlatformSeams = {}): Platform {
  const facts = PLATFORM_FACTS[id]
  const { pmset, wmiCharge, powerSupplies, readText } = { ...realSeams, ...seams }

  const readers: Record<PlatformFacts['batteryPercent'], () => Promise<number | null>> = {
    pmset: async () => parsePmsetPercent(await pmset()),
    wmi: async () => parseWmiCharge(await wmiCharge()),
    sysfs: async () => {
      const names = (await powerSupplies()).filter((name) => /^BAT\d+$/.test(name)).sort()
      const texts: string[] = []
      for (const name of names) texts.push(await readText(`${POWER_SUPPLY_DIR}/${name}/capacity`))
      return parseSysfsCapacity(texts)
    }
  }
  const batteryPercent = async (): Promise<number | null> => {
    try {
      return await readers[facts.batteryPercent]()
    } catch (error) {
      console.warn('[battery] cannot read the charge:', error instanceof Error ? error.message : String(error))
      return null
    }
  }

  return {
    id,
    facts,
    windowFrame: (trafficLight, overlay) => {
      if (facts.trafficLights) return { titleBarStyle: 'hidden', trafficLightPosition: trafficLight }
      if (facts.controlsOverlay) return overlay ? { titleBarStyle: 'hidden', titleBarOverlay: overlay } : {}
      return facts.globalMenuBar ? {} : { autoHideMenuBar: false }
    },
    syncControlsOverlay: (win, overlay) => {
      if (!facts.controlsOverlay) return false
      win.setTitleBarOverlay(overlay)
      return true
    },
    applyVibrancy: (win, material) => {
      if (!facts.vibrancy) return false
      win.setVibrancy(material === 'none' ? null : material)
      return true
    },
    syncTrafficLights: (win, lights) => {
      if (!facts.trafficLights) return false
      win.setWindowButtonVisibility(lights.visible)
      win.setWindowButtonPosition(lights.position)
      return true
    },
    setWindowButtonVisibility: (win, visible) => {
      if (!facts.trafficLights) return false
      win.setWindowButtonVisibility(visible)
      return true
    },
    // Windows draws its bar too, over a hidden title bar: the system shows none there, so nothing is asked of it.
    browserWindowMenu: () => (facts.drawnMenuBar && !facts.controlsOverlay ? { autoHideMenuBar: true } : {}),
    windowIcon: (read) => (id === 'linux' ? { icon: read() } : {}),
    removeWindowMenu: (win) => {
      if (facts.globalMenuBar) return false
      win.removeMenu()
      return true
    },
    hideWindowMenu: (win) => {
      if (facts.globalMenuBar) return false
      win.setMenuBarVisibility(false)
      return true
    },
    sealWindowMenu: (win) => {
      if (!facts.drawnMenuBar || facts.controlsOverlay) return false
      win.setAutoHideMenuBar(false)
      win.setMenuBarVisibility(false)
      return true
    },
    declareAppUserModelId: (application) => {
      // A package of the Microsoft Store has the identity its manifest gives it: another one would part the windows from their tile and notifications.
      if (id !== 'win32' || isStorePackage()) return false
      application.setAppUserModelId(APP_USER_MODEL_ID)
      return true
    },
    touchId: (source) => (facts.touchId ? { available: () => source.canPromptTouchID(), prompt: (reason) => source.promptTouchID(reason) } : NO_TOUCH_ID),
    batteryPercent,
    adaptMenu: (template) => adaptMenuTemplate(id, template) as typeof template,
    accelerator: (commandId, bindings) => effectiveAccelerator(commandId, bindings, id),
    secondAccelerator: (commandId, bindings) => secondAccelerator(commandId, bindings, id),
    settingsLink: (pane) => settingsLink(pane, id),
    importAvailable: (sourceId) => sourceAvailable(sourceId, id),
    browserDataDir: (source, env) => browserDataDir(source, id, env),
    splitPathList: (value) => splitPathList(value, id),
    commandLineLinks: (argv) => linksFromArgv(argv, !facts.openUrlEvent)
  }
}

let current: Platform | null = null

/** The platform this process runs on, made on first use. The only place `process.platform` is read for the layer. */
export function currentPlatform(): Platform {
  current ??= createPlatform(platformOf(process.platform))
  return current
}
