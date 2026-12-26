// Windows: Alt alone opens the menu of ☰, from the page as from the interface. Elsewhere the system has its menu bar (on Linux, Alt shows the hidden one).

import { app } from 'electron'
import { AltTap } from '@shared/alt-tap'
import { currentPlatform } from '../platform'

/** Call once at startup, before any window: `open` acts on the window in front. */
export function followAltMenu(open: () => void): void {
  if (!currentPlatform().facts.controlsOverlay) return
  const tap = new AltTap()
  app.on('browser-window-blur', () => tap.cancel())
  app.on('web-contents-created', (_event, contents) => {
    contents.on('before-input-event', (_e, input) => {
      if (tap.key(input)) open()
    })
    contents.on('before-mouse-event', (_e, mouse) => {
      if (mouse.type === 'mouseDown' || mouse.type === 'mouseWheel') tap.cancel()
    })
  })
}
