// The keys that open the menu of the control that has the focus, as a right click does. Chromium does not turn them into a `contextmenu` event on
// every system, so a row that has a menu asks for them itself, in its `onKeyDown`.

/** The Menu key, or Shift+F10. */
export function opensMenu(event: { key: string; shiftKey?: boolean }): boolean {
  return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey === true)
}
