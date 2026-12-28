// What differs from one operating system to another, as data and pure functions (docs/plateformes.md). Lucium was written and measured on macOS.
// The CI builds it and runs tests on Windows and Linux (windows.yml, linux.yml, engine-linux-windows.yml), and some of it was tried in virtual
// machines: a rule below that is not about macOS stays an assumption unless one of those holds it, never a measurement on a real machine.
//
// Nothing here reads the real platform: callers hand the platform in (the main process reads `process.platform` once, in
// main/platform/index.ts), so a test can play any system on any machine. A function called without a platform behaves as on macOS.
// Importable by the interface as well as the main process: no Node and no Electron types.

import { AUTOMATION_SCHEME } from './automation-url'
import { localFileUrl, localFileUrlOfAddress } from './local-documents'
import { DISK_ACCESS_SETTINGS_URL } from './import-sources'
import { t } from './i18n'
import type { LinuxPackaging } from './linux-install'
import type { Settings } from './model'

export type PlatformId = 'darwin' | 'win32' | 'linux'

export const PLATFORM_IDS: readonly PlatformId[] = ['darwin', 'win32', 'linux']

/** The platform a `process.platform` value stands for: macOS and Windows are themselves, every other Unix is treated as Linux (X11, freedesktop). */
export function platformOf(value: unknown): PlatformId {
  return value === 'darwin' || value === 'win32' ? value : 'linux'
}

/** What a system offers. `true` means "the code path exists and was written for it", which for Windows and Linux is not "was tried". */
export interface PlatformFacts {
  /** Close, minimise and zoom buttons drawn by the system over a window whose title bar is hidden, placed by the application. */
  trafficLights: boolean
  /**
   * The three buttons of the system laid over the right end of a window whose title bar the page draws (`titleBarOverlay`: minimise, maximise, close, at
   * the right, the page leaving the room). Written for Windows. Linux has the option too, but the side of the buttons follows the desktop (a layout
   * with them at the left exists), which nobody has looked at here: it is off there until a Linux window has been seen with it.
   */
  controlsOverlay: boolean
  /** The translucent material behind a window (`BrowserWindow.setVibrancy`). */
  vibrancy: boolean
  /** The Dock (`app.dock`): its icon can be changed. */
  dock: boolean
  /** Fingerprint unlock through the system (`systemPreferences.promptTouchID`). */
  touchId: boolean
  /** One menu bar for the whole application, outside the windows (the app menu, Services, Hide). Elsewhere each window carries its own bar. */
  globalMenuBar: boolean
  /**
   * The window draws the menu bar itself, above the page, and keeps the system's hidden (refonte T16, Linux; Windows too, centred on the row of the
   * system's buttons). Without it the menus are behind the button ☰.
   */
  drawnMenuBar: boolean
  /** The system translates pages itself (Apple's Translation framework, main/translate/engines.ts). */
  systemTranslation: boolean
  /** The text of an image is read on the machine (main/ocr/): Vision on macOS, Windows.Media.Ocr on Windows, the Tesseract the person installed on Linux. */
  imageText: boolean
  /** The system keeps an index an application may write to, searched from everywhere (Spotlight). */
  spotlight: boolean
  /** The text of a scanned PDF can be recognized (main/ocr/pdf-ocr.ts). What is missing on a machine (Tesseract, Poppler) is said there. */
  pdfText: boolean
  /** The clicks on the annotated view of a shared window can be sent to that window (main/shell/window-share-native.ts, the Accessibility of macOS). */
  sharePassThrough: boolean
  /** Links into the system settings (`x-apple.systempreferences:`). */
  settingsLinks: boolean
  /** The system share sheet (`role: 'shareMenu'`). */
  shareSheet: boolean
  /** Links from other applications arrive as an `open-url` event, before the window exists. Elsewhere they are in the command line. */
  openUrlEvent: boolean
  /** The system asks before an application may record the screen (`systemPreferences.getMediaAccessStatus('screen')`). */
  screenRecordingPermission: boolean
  /** The browsers whose data this system can import, besides the file-based ones. */
  importSafari: boolean
  importArc: boolean
  /** Where the charge of the battery can be read from: `pmset` (macOS), `/sys/class/power_supply` (Linux), the WMI class `Win32_Battery` (Windows). */
  batteryPercent: 'pmset' | 'sysfs' | 'wmi'
  /** Two paths that differ only by their case are one file (macOS and Windows volumes by default). On Linux they are two. */
  caseInsensitivePaths: boolean
  /** Ctrl+Alt is the AltGr key of many layouts (French, German, Spanish…): a Ctrl+Alt+letter shortcut fires while a character is typed. */
  ctrlAltIsAltGr: boolean
  /** The key that carries the shortcuts: ⌘ on macOS, Ctrl elsewhere. */
  commandKey: 'meta' | 'control'
  /** Native messaging hosts are found by manifests in folders (macOS, Linux) or by registry keys (Windows). */
  nativeHosts: 'folders' | 'registry'
  /** The separator of a list of paths in an environment variable. */
  pathDelimiter: ':' | ';'
  /** The spell checker is the system's own. Elsewhere Chromium downloads its dictionaries from its CDN (Google's) the first time it checks. */
  systemSpellChecker: boolean
  /**
   * Files have POSIX permission bits (0600 for the owner alone). Windows reports 0666 for every file whatever its access list: what keeps a file private
   * there is the access list of the user's profile folder, which Node cannot read, so a check of the mode cannot be made (and must not refuse the file).
   */
  posixFileModes: boolean
}

export const PLATFORM_FACTS: Readonly<Record<PlatformId, PlatformFacts>> = {
  darwin: {
    trafficLights: true,
    controlsOverlay: false,
    vibrancy: true,
    dock: true,
    touchId: true,
    globalMenuBar: true,
    drawnMenuBar: false,
    systemTranslation: true,
    imageText: true,
    spotlight: true,
    pdfText: true,
    sharePassThrough: true,
    settingsLinks: true,
    shareSheet: true,
    openUrlEvent: true,
    screenRecordingPermission: true,
    importSafari: true,
    importArc: true,
    batteryPercent: 'pmset',
    caseInsensitivePaths: true,
    ctrlAltIsAltGr: false,
    commandKey: 'meta',
    nativeHosts: 'folders',
    pathDelimiter: ':',
    systemSpellChecker: true,
    posixFileModes: true
  },
  win32: {
    trafficLights: false,
    controlsOverlay: true,
    vibrancy: false,
    dock: false,
    touchId: false,
    globalMenuBar: false,
    drawnMenuBar: true,
    systemTranslation: false,
    imageText: true,
    spotlight: false,
    pdfText: true,
    sharePassThrough: false,
    settingsLinks: false,
    shareSheet: false,
    openUrlEvent: false,
    screenRecordingPermission: false,
    importSafari: false,
    // Where the data to import lives on Windows is not known here (and nobody may look at a user's installation to find out): the import is not offered.
    importArc: false,
    batteryPercent: 'wmi',
    caseInsensitivePaths: true,
    ctrlAltIsAltGr: true,
    commandKey: 'control',
    nativeHosts: 'registry',
    pathDelimiter: ';',
    systemSpellChecker: false,
    posixFileModes: false
  },
  linux: {
    trafficLights: false,
    controlsOverlay: false,
    vibrancy: false,
    dock: false,
    touchId: false,
    globalMenuBar: false,
    drawnMenuBar: true,
    systemTranslation: false,
    imageText: true,
    spotlight: false,
    pdfText: true,
    sharePassThrough: false,
    settingsLinks: false,
    shareSheet: false,
    openUrlEvent: false,
    screenRecordingPermission: false,
    importSafari: false,
    importArc: false,
    batteryPercent: 'sysfs',
    caseInsensitivePaths: false,
    ctrlAltIsAltGr: false,
    commandKey: 'control',
    nativeHosts: 'folders',
    pathDelimiter: ':',
    systemSpellChecker: false,
    posixFileModes: true
  }
}

/**
 * Whether an update of Lucium is made by hand in this run: macOS and Windows have an update installer that runs after the user's click (Squirrel.Mac, the NSIS
 * installer of the signed feed: main/shell/windows-update.ts). Linux has one only for a copy installed as an AppImage (it replaces itself) or as a .deb or a .rpm (it is told
 * the command: shared/linux-install.ts, `packaging`); a copy that is neither (a run from the sources, an unpacked build) has nothing to read or to install over,
 * so the menu says where to download the latest version and the Settings show no switch for a check that cannot act. `platform` is a `process.platform` value (any
 * Unix other than macOS counts as Linux, as in `platformOf`); anything that is not a string (a stand-in snapshot with no platform) is not a system and gets the
 * macOS behaviour. `packaging` is what the running copy is (`linuxInstallOf`); left out, a Linux copy is taken for one that is neither.
 */
export function updatesByHand(platform: unknown, packaging?: LinuxPackaging | null): boolean {
  return typeof platform === 'string' && platformOf(platform) === 'linux' && !packaging
}

/**
 * The setting that switches the daily look for an update on, on this system: Windows and Linux, which read a feed of their own, have one, `windowsAutoUpdate` (the
 * name it was born with; it is the switch of both), off by default for everyone; macOS reads `autoUpdate`. Not a fact of the table above: a fact says what a system
 * offers, this says which switch is the person's. Anything that is not a string gets the macOS behaviour, as in `updatesByHand`.
 */
export function autoUpdateKey(platform: unknown): 'autoUpdate' | 'windowsAutoUpdate' {
  return typeof platform === 'string' && platformOf(platform) !== 'darwin' ? 'windowsAutoUpdate' : 'autoUpdate'
}

/**
 * Whether the person has switched the look for an update by itself on, on this system. Strictly `true`: a value that is not a boolean (a file written by hand) is off,
 * and on Windows and Linux the old `autoUpdate` says nothing, whatever it holds.
 */
export const autoUpdateOn = (settings: Pick<Settings, 'autoUpdate' | 'windowsAutoUpdate'>, platform: unknown): boolean => settings[autoUpdateKey(platform)] === true

/** Whether a version found by the look is downloaded and installed with no click: the look is on and the person switched the installation on. */
export const autoInstallOn = (settings: Pick<Settings, 'autoUpdate' | 'windowsAutoUpdate' | 'autoInstallUpdates'>, platform: unknown): boolean =>
  autoUpdateOn(settings, platform) && settings.autoInstallUpdates === true

// ---- words ----

/** "Move to Trash" under another name: Windows calls it the Recycle Bin, Linux keeps the freedesktop word. */
export function trashLabel(platform: PlatformId = 'darwin'): string {
  return platform === 'win32' ? t('ctx.mettre-a-la-corbeille-windows') : t('ctx.mettre-a-la-corbeille')
}

/** "Show in the Finder" under another name: what shows a file in its folder is not called the same on each system. */
export function revealLabel(platform: PlatformId = 'darwin'): string {
  return platform === 'darwin' ? t('panels.afficher-dans-le-finder') : platform === 'win32' ? t('platform.afficher-dans-l-explorateur-de-fichiers') : t('platform.afficher-dans-le-dossier')
}

/** The same on the button of the mini window's bubble, one line in a 380 px card: off macOS the name of `revealLabel` is too long for it. */
export function bubbleRevealLabel(platform: PlatformId = 'darwin'): string {
  return platform === 'darwin' ? revealLabel(platform) : platform === 'win32' ? t('platform.dans-l-explorateur') : t('platform.dans-le-dossier')
}

/**
 * The pane Language & Region of macOS, whose button « Langues de traduction… » installs the languages of the system's translation. The pane has no
 * documented anchor for that sheet: the address opens the pane (its extension, com.apple.Localization-Settings.extension, declares
 * `allowsXAppleSystemPreferencesURLScheme`), the person clicks the button.
 */
export const TRANSLATION_LANGUAGES_SETTINGS_URL = 'x-apple.systempreferences:com.apple.Localization-Settings.extension'

export type SettingsPane = 'disk-access' | 'translation-languages'

/** The address of the pane of the system settings the application sends the user to, or null when this system has no such link. */
export function settingsLink(pane: SettingsPane, platform: PlatformId = 'darwin'): string | null {
  if (!PLATFORM_FACTS[platform].settingsLinks) return null
  if (pane === 'translation-languages') return TRANSLATION_LANGUAGES_SETTINGS_URL
  return DISK_ACCESS_SETTINGS_URL
}

// ---- files ----

/**
 * Whether the mode of a file shows it private to its owner (0600), as the vault requires of its file. On Windows the answer is always yes: there is no mode
 * to read (PlatformFacts.posixFileModes), and refusing the file would make the vault impossible to write there.
 */
export function isOwnerOnlyMode(mode: number, platform: PlatformId = 'darwin'): boolean {
  return !PLATFORM_FACTS[platform].posixFileModes || (mode & 0o777) === 0o600
}

/**
 * Whether the mode of a file or a folder keeps the group and the others out (no bit of 0o077). On Windows the answer is always yes, for the same reason as
 * `isOwnerOnlyMode`: the mode it reports (0666, 0777) says nothing of the access list, and acting on it would "tighten" every file at every launch.
 */
export function isClosedToOthers(mode: number, platform: PlatformId = 'darwin'): boolean {
  return !PLATFORM_FACTS[platform].posixFileModes || (mode & 0o077) === 0
}

// ---- paths and command lines ----

/**
 * The entries of an environment variable holding a list of paths (`LUCIUM_EXTENSIONS`): Windows paths contain a colon, so they are separated by a semicolon.
 * On Windows a colon right before another drive letter separates too: the scripts of package.json join their lists with `:`, and the bash of Git hands them
 * over as `D:\a:D:\b`. No Windows path holds `:X:\` or `:X:/`.
 */
export function splitPathList(value: string, platform: PlatformId = 'darwin'): string[] {
  const separator = platform === 'win32' ? /;|:(?=[A-Za-z]:[\\/])/ : PLATFORM_FACTS[platform].pathDelimiter
  return value.split(separator).filter(Boolean)
}

/** Whether a path from a file (the manifest of a native messaging host) is absolute on this system. */
export function isAbsolutePath(path: string, platform: PlatformId = 'darwin'): boolean {
  if (platform === 'win32') return /^(?:[A-Za-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/.test(path)
  return path.startsWith('/')
}

/**
 * The web addresses in a command line, and the commands by address (`lucium://open?url=…`, shared/automation-url.ts), which reach the application the
 * way a link does. Elsewhere than macOS, a link another application opens arrives there (a first launch, or the second instance that hands it over);
 * macOS delivers it through an event instead, and its command line holds what a person wrote when starting the program. `fileAddresses` also reads a `file:` address, which only a system other than macOS hands over that way.
 */
export function linksFromArgv(argv: readonly string[], fileAddresses = false): string[] {
  return argv.flatMap((arg) => {
    if (/^https?:\/\//i.test(arg) || arg.slice(0, AUTOMATION_SCHEME.length + 2).toLowerCase() === `${AUTOMATION_SCHEME}//`) return [arg]
    // A file the system opens with Lucium (a double-click on Windows, « Ouvrir avec » on Linux) arrives as its path: it opens as a `file:` address, of the types a tab shows only.
    const file = localFileUrl(arg) ?? (fileAddresses ? localFileUrlOfAddress(arg) : null)
    return file === null ? [] : [file]
  })
}

// ---- shortcuts ----

/**
 * What the default shortcut of a command becomes where the Command key does not exist (Ctrl is the command key there). On macOS the defaults
 * stand and nothing changes. The commands below have a macOS shortcut that, with ⌘ read as Ctrl, falls on another command's shortcut or on
 * the AltGr key; '' means "no default, the user can give one" (the rule for every command without a default shortcut). These are proposals,
 * not keys measured on Windows or Linux: `platform.test.ts` holds the one thing that can be checked here, that no two commands collide.
 */
export const NON_MAC_DEFAULTS: Readonly<Record<string, string>> = {
  // ⌃⌘N, ⇧⌃⌘C, ⌃⌘F and ⌃⌘S read Ctrl+Ctrl+…: the same as New window, Copy URL, Find and the sidebar shown or hidden.
  blankWindow: '',
  copyUrlQuote: '',
  dockSidebar: '',
  fullscreen: 'F11',
  // ⌃1…⌃9 (spaces) and ⌘1…⌘9 (items) are both Ctrl+1…9 once ⌘ is Ctrl: the items keep Ctrl (the browser habit), the spaces take Alt.
  space1: 'Alt+1',
  space2: 'Alt+2',
  space3: 'Alt+3',
  space4: 'Alt+4',
  space5: 'Alt+5',
  space6: 'Alt+6',
  space7: 'Alt+7',
  space8: 'Alt+8',
  space9: 'Alt+9',
  // ⌃D (developer mode) is Ctrl+D, the same as ⌘D (pin).
  developerMode: '',
  // ⌃⇧= and ⌃⇧- are Ctrl+Shift+= and Ctrl+Shift+-, which Chromium reads as zoom in and zoom out.
  addSplit: '',
  closeSplitPane: '',
  // ⌥⌘E (Nouvelle note) is Ctrl+Alt+E, AltGr+E: the € of most European layouts would open a note.
  newNote: '',
  // The keys of the browsers on Windows and Linux. « [ » and « ] » are not typed alone on a French or German keyboard; ⌘Y read as Ctrl is « Redo » on Windows.
  back: 'Alt+Left',
  forward: 'Alt+Right',
  history: 'CmdOrCtrl+H',
  downloads: 'CmdOrCtrl+J',
  // Ctrl+J is the downloads there.
  jumpToSelection: '',
  clearEverything: 'CmdOrCtrl+Shift+Delete',
  // Ctrl+Shift+I is the developer tools of every browser there; the site panel takes the press the tools had.
  devTools: 'CmdOrCtrl+Shift+I'
}

/**
 * What the default shortcut of a command becomes on Linux, over `NON_MAC_DEFAULTS`. GNOME (Ubuntu's desktop) binds Ctrl+Alt+arrows to the
 * workspaces and Ctrl+Alt+Shift+arrows to « move the window to the workspace »: the window manager takes them before the application, so
 * the six shortcuts that went from tab to tab, from space to space and moved a tab (⌥⌘ and ⌥⇧⌘ arrows on macOS) never arrived (trial of
 * 17 November 2026, docs/plateformes.md §8). GNOME 46 itself binds Super+Page Up and Super+Page Down for the workspaces, and nothing with Ctrl
 * and the Page keys, nor with Alt and the Page keys (gsettings-desktop-schemas 46.0; `platform.test.ts` holds the list).
 *  - Tabs: Ctrl+Page Down / Ctrl+Page Up are the keys every browser has for the next and previous tab. Ctrl+Shift with them moves the tab, as in
 *    Chrome and Firefox; the tabs are a list down the sidebar, so « down » is the tab after.
 *  - Spaces: Alt is already what picks a space off macOS (Alt+1…9, above), so Alt+Page Down / Alt+Page Up go to the next and previous one. Not
 *    Alt+arrows: those are Back and Forward in the browsers.
 * Windows keeps the macOS shortcuts for these six: AltGr types nothing with an arrow (`WINDOWS_DEFAULTS` explains the letters).
 */
export const LINUX_DEFAULTS: Readonly<Record<string, string>> = {
  nextTab: 'CmdOrCtrl+PageDown',
  previousTab: 'CmdOrCtrl+PageUp',
  moveTabDown: 'CmdOrCtrl+Shift+PageDown',
  moveTabUp: 'CmdOrCtrl+Shift+PageUp',
  nextSpace: 'Alt+PageDown',
  previousSpace: 'Alt+PageUp',
  // Ctrl+Shift+I is the developer tools: the site panel takes the press they had. Ctrl+Alt is not AltGr here.
  siteInfo: 'CmdOrCtrl+Alt+I'
}

/**
 * What the default shortcut of a command becomes on Windows, over `NON_MAC_DEFAULTS`. Ctrl+Alt is the AltGr key of many layouts (French, German,
 * Spanish…): Windows reports AltGr+N as Ctrl+Alt+N, so a Ctrl+Alt+letter shortcut fires while a character is typed (decision of the project lead,
 * 17 November 2026; docs/plateformes.md §9). Ctrl+Shift+Alt+letter is the same press with Shift added, which AltGr does not carry. macOS and
 * Linux keep Ctrl+Alt (⌥⌘ is not AltGr there).
 *  - The three commands that were already Ctrl+Shift+Alt+letter (`captureFull`, `copyUrlMarkdown`, `clearSiteDataNow`) are not listed: they stand.
 *  - `captureVisible` and `inspectElement` would become Ctrl+Shift+Alt+S and Ctrl+Shift+Alt+C, which `captureFull` and `copyUrlMarkdown` already
 *    hold: a press runs one command, so these two have no default on Windows ('' = the user can give one in Settings) and the others keep theirs.
 *  - The four commands on the arrows (`nextTab`, `previousTab`, `nextSpace`, `previousSpace`) are not listed: AltGr types nothing with an arrow, and
 *    Ctrl+Shift+Alt+arrows already move the tab (`moveTabUp`, `moveTabDown`).
 * These are proposals, as the rest of this file: no Windows keyboard was available. `platform.test.ts` holds what can be checked here, that no
 * default is Ctrl+Alt without Shift on a key that types a character, and that no two commands share a press.
 */
export const WINDOWS_DEFAULTS: Readonly<Record<string, string>> = {
  newLittleArc: 'CmdOrCtrl+Alt+Shift+N',
  clearSiteCache: 'CmdOrCtrl+Alt+Shift+R',
  captureVisible: '',
  findReplace: 'CmdOrCtrl+Alt+Shift+F',
  viewSource: 'CmdOrCtrl+Alt+Shift+U',
  // Ctrl+Alt+I is AltGr+I.
  siteInfo: 'CmdOrCtrl+Alt+Shift+I',
  inspectElement: '',
  jsConsole: 'CmdOrCtrl+Alt+Shift+J',
  archive: 'CmdOrCtrl+Alt+Shift+A'
}

/**
 * The second press of a command where the Command key does not exist (`CommandDef.second` is macOS's). What was the default, or what the other
 * browsers also answer to. A press another command holds is dropped (`secondAccelerator`).
 */
export const NON_MAC_SECONDS: Readonly<Record<string, string>> = {
  back: 'CmdOrCtrl+[',
  forward: 'CmdOrCtrl+]',
  reload: 'F5',
  openLocation: 'Alt+D',
  downloads: 'CmdOrCtrl+Shift+J',
  nextTab: 'CmdOrCtrl+PageDown',
  previousTab: 'CmdOrCtrl+PageUp'
}

/** The default shortcut of a command on this system, given the macOS one (`standard`, '' for none). */
export function defaultAcceleratorFor(platform: PlatformId, commandId: string, standard: string): string {
  if (platform === 'darwin') return standard
  if (platform === 'linux' && Object.hasOwn(LINUX_DEFAULTS, commandId)) return LINUX_DEFAULTS[commandId]!
  if (platform === 'win32' && Object.hasOwn(WINDOWS_DEFAULTS, commandId)) return WINDOWS_DEFAULTS[commandId]!
  return Object.hasOwn(NON_MAC_DEFAULTS, commandId) ? NON_MAC_DEFAULTS[commandId]! : standard
}

/**
 * The accelerator in one spelling per meaning: where the Command key does not exist `CmdOrCtrl` is `Ctrl`, so a key pressed (which reads
 * Ctrl) and a default (which reads CmdOrCtrl) can be compared. Modifiers come out sorted, the key last. `Cmd` alone is not an accelerator there:
 * null.
 */
export function canonicalAccelerator(accelerator: string, platform: PlatformId = 'darwin'): string | null {
  const parts = accelerator.split('+')
  const key = parts.at(-1)
  if (!key) return null
  const modifiers: string[] = []
  for (const part of parts.slice(0, -1)) {
    if (part === 'CmdOrCtrl') modifiers.push(platform === 'darwin' ? 'Cmd' : 'Ctrl')
    else if (part === 'Cmd' && platform !== 'darwin') return null
    else modifiers.push(part)
  }
  return [...new Set(modifiers)].sort().concat(key).join('+')
}

/** The shortcut as the interface shows it: ⇧⌘J on macOS, "Ctrl+Maj+J" elsewhere in French (the Shift key of a French keyboard is "Maj"), "Ctrl+Shift+J" in English. */
export function formatAcceleratorFor(accelerator: string, platform: PlatformId): string {
  // The roles of Electron name their default shortcuts in full (`CommandOrControl+C`, `Control+Y`): same modifiers, same words.
  const short: Record<string, string> = { CommandOrControl: 'CmdOrCtrl', Control: 'Ctrl', Command: 'Cmd' }
  const parts = accelerator.split('+').map((part) => short[part] ?? part)
  const key = parts.at(-1)!
  const has = (m: string) => parts.includes(m)
  const arrows: Record<string, string> = { Up: '↑', Down: '↓', Left: '←', Right: '→' }
  if (platform === 'darwin') {
    const symbols = `${has('Ctrl') ? '⌃' : ''}${has('Alt') ? '⌥' : ''}${has('Shift') ? '⇧' : ''}${has('CmdOrCtrl') || has('Cmd') ? '⌘' : ''}`
    const shown: Record<string, string> = { ...arrows, Return: '↩', Backspace: '⌫', Delete: '⌦', Space: '␣', Tab: '⇥', PageUp: '⇞', PageDown: '⇟', Plus: '+' }
    return symbols + (shown[key] ?? key)
  }
  const words = [has('Ctrl') || has('CmdOrCtrl') ? 'Ctrl' : '', has('Alt') ? 'Alt' : '', has('Shift') ? t('platform.maj') : '']
  const shown: Record<string, string> = { ...arrows, Return: t('platform.entree'), Backspace: t('platform.retour-arriere'), Delete: t('platform.suppr'), Space: t('platform.espace'), PageUp: t('platform.page-prec'), PageDown: t('platform.page-suiv'), Plus: '+' }
  return [...words.filter(Boolean), shown[key] ?? key].join('+')
}

/**
 * The press of the main modifier and one key as a hint of a sheet draws it: "⌘↵" on macOS, "Ctrl+Entrée" elsewhere (the Command key does not exist
 * there). `key` is the key as the macOS hint writes it (↵, ↩, Z, 1…); the Enter glyphs become the word of the system.
 */
export function commandPress(key: string, platform: PlatformId): string {
  if (platform === 'darwin') return `⌘${key}`
  return `Ctrl+${key === '↵' || key === '↩' ? t('platform.entree') : key}`
}

/** The `aria-keyshortcuts` of a press of the main modifier and one key: « Meta+Z » on macOS, « Control+Z » elsewhere. */
export function ariaKeyShortcut(key: string, platform: PlatformId): string {
  return `${platform === 'darwin' ? 'Meta' : 'Control'}+${key}`
}

/** Whether an accelerator holds Ctrl and Alt together: where that is AltGr, it fires while a character is being typed. */
export function usesCtrlAlt(accelerator: string, platform: PlatformId): boolean {
  if (!PLATFORM_FACTS[platform].ctrlAltIsAltGr) return false
  const canonical = canonicalAccelerator(accelerator, platform)
  if (canonical === null) return false
  const parts = canonical.split('+')
  return parts.includes('Alt') && parts.includes('Ctrl')
}
