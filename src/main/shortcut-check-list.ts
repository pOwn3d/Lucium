// What the engine check "every command of the shortcut list is the shortcut of a menu entry" (smoke-iso-menus.ts) needs to know. It lives
// apart, without Electron, so that shortcut-check-list.test.ts runs the same check on every pull request: the engine run is on no pull request, and
// an optional feature forgotten here was found there after the release (1.1.12, the JSON formatter).

/** The optional features whose menu entry exists only while they are on: switched on for the check. */
export const SHORTCUT_CHECK_FEATURES = { qrCode: true, pageWatch: true, scrollSync: true, batterySaver: true, pdfWithSource: true, compactMode: true, tabTree: true, translateLocal: true, jsonFormatter: true, nameWindows: true }

/** The commands with no menu entry by design: ⌃Tab and ⇧⌃Tab are taken from the key events (a menu accelerator never sees ⌃ released), "Verrouiller maintenant" exists only with a lock set. */
export const NO_MENU_ENTRY: ReadonlySet<string> = new Set(['recentTab', 'recentTabBack', 'lockNow'])
