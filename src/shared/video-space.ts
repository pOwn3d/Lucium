// « Vidéo en plein écran dans son Space » (macOS, setting `fullscreenOwnSpace`): a page that goes into HTML full screen is lent to a window of its
// own that goes into native full screen, and the browser window stays where it is. The rules are here; the window is shell/video-space.ts.

/** Whether pages made now are prepared for a Space of their own (a page keeps what it was made with: Electron cannot change it later). */
export function ownSpaceWanted(setting: boolean | undefined, platform: string): boolean {
  return platform === 'darwin' && setting === true
}

/**
 * Whether the full screen of a page is taken over by the window of its own: only a page prepared for it, on show, and not already elsewhere
 * (the mini window of a call or the floating video have their own full screen).
 */
export function takesSpace(facts: { ownSpace: boolean; shown: boolean; inCallWindow: boolean; floating: boolean }): boolean {
  return facts.ownSpace && facts.shown && !facts.inCallWindow && !facts.floating
}

/** How close to the top edge of its screen the pointer must come to bring the notice back (CSS pixels). */
export const NOTICE_EDGE = 2

/** The pointer is at the top edge of the screen `display`. */
export function pointerAtTop(pointer: { x: number; y: number }, display: { x: number; y: number; width: number }): boolean {
  return pointer.x >= display.x && pointer.x < display.x + display.width && pointer.y >= display.y && pointer.y <= display.y + NOTICE_EDGE
}

/** How often the pointer is read while a page holds its Space, in ms. */
export const NOTICE_POINTER_MS = 250
