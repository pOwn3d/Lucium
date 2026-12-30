// The two switches of the command line that ask for a window: `--new-window` and `--private-window`. They are read by the instance that runs (a second launch
// of the program, shell/single-instance.ts) and by a first launch (shell/external-links-wiring.ts), and obeyed only while the setting `urlAutomation` is on:
// they drive the application from outside, as the commands by address do (shared/automation-url.ts), so they have the same switch, off by default.
// They open an empty window, never a page: an address on the command line goes the way a link from another application does.

export type LaunchWindow = 'new' | 'private'

/**
 * The switch the system's own menus of the icon start Lucium with: the tasks of the Windows taskbar (main/shell/taskbar-tasks.ts), the actions of the Linux
 * launcher (electron-builder.yml, `desktopActions`). It asks for what the menu of the Dock asks for on macOS, an empty window with the command bar, so it does
 * not wait for the setting `urlAutomation`; it opens no address, and nothing while Lucium is locked.
 */
export const LAUNCHER_WINDOW_SWITCH = '--launcher-window'

/** The window a menu of the icon asks for: `--launcher-window=new` or `--launcher-window=private`, exactly; the case does not count on Windows; nothing after a bare `--`. */
export function launcherWindowFromArgv(argv: readonly string[], windows: boolean = false): LaunchWindow | null {
  const end = argv.indexOf('--')
  for (const given of end === -1 ? argv : argv.slice(0, end)) {
    const arg = windows ? given.toLowerCase() : given
    if (arg === `${LAUNCHER_WINDOW_SWITCH}=new`) return 'new'
    if (arg === `${LAUNCHER_WINDOW_SWITCH}=private`) return 'private'
  }
  return null
}

const SWITCHES: Readonly<Record<string, LaunchWindow>> = { '--new-window': 'new', '--private-window': 'private' }

/**
 * The windows the command line asks for, in the order written, each once. Exactly the two switches (no value, no abbreviation); on Windows the case does not
 * count, as for Chromium's own switches (runtime.ts). What follows a bare `--` is not a switch.
 */
export function launchWindowsFromArgv(argv: readonly string[], windows: boolean = false): LaunchWindow[] {
  const end = argv.indexOf('--')
  const asked: LaunchWindow[] = []
  for (const arg of end === -1 ? argv : argv.slice(0, end)) {
    const kind = SWITCHES[windows ? arg.toLowerCase() : arg]
    if (kind !== undefined && !asked.includes(kind)) asked.push(kind)
  }
  return asked
}

/** The switch of Aide › Dépannage › « Redémarrer sans extensions »: this run loads no extension. It asks nothing of the outside and changes no saved setting. */
export const NO_EXTENSIONS_SWITCH = '--no-extensions'

/** The switch of a launch where every tab sleeps, the one on screen included: the way out when a page brings Lucium down. It changes no saved setting. */
export const TABS_ASLEEP_SWITCH = '--tabs-asleep'

/** Whether the command line carries `flag` (exactly, no value; the case does not count on Windows; nothing after a bare `--`). */
function carries(flag: string, argv: readonly string[], windows: boolean): boolean {
  const end = argv.indexOf('--')
  return (end === -1 ? argv : argv.slice(0, end)).some((arg) => (windows ? arg.toLowerCase() : arg) === flag)
}

export const noExtensionsFromArgv = (argv: readonly string[], windows: boolean = false): boolean => carries(NO_EXTENSIONS_SWITCH, argv, windows)
export const tabsAsleepFromArgv = (argv: readonly string[], windows: boolean = false): boolean => carries(TABS_ASLEEP_SWITCH, argv, windows)
