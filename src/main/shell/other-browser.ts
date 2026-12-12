// "Open in another browser…" (File menu, menu of a tab): the way out when a site refuses Lucium. The browsers are found when the entry is
// chosen, by reading what the system says about them (the same readers as the import: application bundles on macOS, `.desktop` entries on
// Linux, the registry on Windows); they are offered in a menu under the pointer, and the chosen one gets the address of the page as its only
// argument, without a shell. Only the browsers of the import's list are looked for, under the names they give themselves.

import { homedir } from 'node:os'
import { join, win32 } from 'node:path'
import { dialog, Menu, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'
import { confirmButtons } from '@shared/confirm-box'
import { t } from '@shared/i18n'
import { IMPORT_SOURCES } from '@shared/import-sources'
import { otherBrowserAddress } from '@shared/other-browser'
import type { TabItem } from '@shared/model'
import type { PlatformId } from '@shared/platform'
import { installedAppNames } from '../importers/app-names'
import { desktopApps, desktopFolders } from '../importers/desktop-names'
import { windowsApps } from '../importers/windows-names'
import { currentPlatform } from '../platform'
import { launchDetached, type LaunchOptions } from './open-with'

/** A browser found on this computer: `target` is its bundle identifier (macOS), its executable (Windows) or its desktop entry (Linux). */
export interface OtherBrowser {
  name: string
  target: string
}

export interface DetectPorts {
  platform: PlatformId
  home: string
  /** macOS: the folders of applications. */
  appFolders?: readonly string[]
  /** Linux: the folders of `.desktop` entries. */
  entryFolders?: readonly string[]
  /** Windows: what reads the registry. */
  windows?: typeof windowsApps
}

/** The browsers installed on this computer, in the order of the import's list. Nothing is written by Lucium about them. */
export async function otherBrowsers({ platform, home, appFolders = ['/Applications', join(home, 'Applications')], entryFolders = desktopFolders(home), windows = windowsApps }: DetectPorts): Promise<OtherBrowser[]> {
  const ids = IMPORT_SOURCES.map((source) => source.id)
  if (platform === 'darwin') {
    // Each channel of a browser is an application of its own here, not one data folder as for the import.
    const bundles = IMPORT_SOURCES.flatMap((source) => source.bundleIds ?? [])
    const found = installedAppNames(appFolders, new Set(bundles))
    return bundles.flatMap((id) => {
      const app = found.get(id)
      return app ? [{ name: app.display, target: id }] : []
    })
  }
  const found = platform === 'linux' ? desktopApps(entryFolders, ids) : await windows(ids)
  return ids.flatMap((id) => {
    const app = found.get(id)
    return app ? [{ name: app.display, target: app.path }] : []
  })
}

export interface LaunchPlan {
  command: string
  args: string[]
  options: LaunchOptions
}

/** How the chosen browser is started on the address: a list of arguments, never a shell. */
export function launchPlan(platform: PlatformId, target: string, address: string, home: string): LaunchPlan {
  if (platform === 'darwin') return { command: '/usr/bin/open', args: ['-b', target, address], options: { cwd: home, awaitExit: true } }
  if (platform === 'linux') return { command: '/usr/bin/gio', args: ['launch', target, address], options: { cwd: home, awaitExit: true } }
  // The folder of the program as the working folder, as for "Open with…".
  return { command: target, args: [address], options: { cwd: win32.dirname(target), awaitExit: false } }
}

export interface OtherBrowserDeps {
  platform: PlatformId
  home: string
  detect(): Promise<OtherBrowser[]>
  launch(plan: LaunchPlan): Promise<void>
  popup(items: MenuItemConstructorOptions[], win: BrowserWindow): void
  /** Whether the user agrees that the page of a private tab goes to `browser`. */
  confirmPrivate(win: BrowserWindow, browser: string): Promise<boolean>
}

const realDeps: OtherBrowserDeps = {
  get platform() {
    return currentPlatform().id
  },
  get home() {
    return homedir()
  },
  detect: () => otherBrowsers({ platform: currentPlatform().id, home: homedir() }),
  launch: ({ command, args, options }) => launchDetached(command, args, options),
  popup: (items, win) => Menu.buildFromTemplate(items).popup({ window: win }),
  confirmPrivate: async (win, browser) => {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      message: t('other-browser.private-title', { browser }),
      detail: t('other-browser.private-detail'),
      // Cancel is the default: what another browser has recorded cannot be taken back from here.
      ...confirmButtons(t('other-browser.open'), t('confirm-box.annuler'), true)
    })
    return response === 0
  }
}

/** What this needs of the window's browser. */
export interface OtherBrowserHost {
  isPrivate(): boolean
  isGuest(): boolean
  /** Whether a lock covers the tab: its space, the whole application, or this window (a private window left alone). */
  isTabLocked(tab: Pick<TabItem, 'spaceId'>): boolean
  showToast(message: string): void
}

/**
 * Offers the other browsers for the page of `tab`. A private tab (or window) is asked about again once a browser is chosen.
 * Nothing leaves a locked window or space, nor a guest window: the browser would open in the owner's name, with the owner's sign-ins.
 * Every failure is told to the user and written to the log, without the address.
 */
export async function openInOtherBrowser(host: OtherBrowserHost, win: BrowserWindow, tab: Pick<TabItem, 'url' | 'private' | 'spaceId'>, deps: OtherBrowserDeps = realDeps): Promise<void> {
  if (host.isGuest()) return
  // Read again each time: the lock can fall while the menu or the question is on screen.
  const refusedByLock = (): boolean => {
    const locked = host.isTabLocked(tab)
    if (locked) host.showToast(t('other-browser.locked'))
    return locked
  }
  if (refusedByLock()) return
  const address = otherBrowserAddress(tab.url)
  if (address === null) return host.showToast(t('other-browser.not-a-web-page'))
  const secret = tab.private === true || host.isPrivate()

  const open = async (browser: OtherBrowser): Promise<void> => {
    try {
      if (refusedByLock()) return
      if (secret && !(await deps.confirmPrivate(win, browser.name))) return
      if (secret && refusedByLock()) return
      await deps.launch(launchPlan(deps.platform, browser.target, address, deps.home))
    } catch (error) {
      // The message alone: the error of a program that could not be spawned also carries its arguments, which hold the address.
      console.error(`[other-browser] ${browser.target} could not be started:`, error instanceof Error ? error.message : String(error))
      host.showToast(t('other-browser.failed', { browser: browser.name }))
    }
  }

  let found: OtherBrowser[]
  try {
    found = await deps.detect()
  } catch (error) {
    console.error('[other-browser] cannot look for the installed browsers:', error)
    found = []
  }
  if (found.length === 0) return host.showToast(t('other-browser.none'))
  if (win.isDestroyed()) return
  deps.popup(
    [
      { label: t('other-browser.heading'), enabled: false },
      // A `&` in a label marks a mnemonic on Windows and Linux: doubled, it is shown.
      ...found.map((browser) => ({ label: deps.platform === 'darwin' ? browser.name : browser.name.replaceAll('&', '&&'), click: () => void open(browser) }))
    ],
    win
  )
}
