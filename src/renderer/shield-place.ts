// Tells the main process where the shield of the address is, so that a question of the page (a permission, a sign-in) and the panel of the site hang from it.

import { api } from './api'

let shown: HTMLElement | null = null

/** Says where the middle of the shield is now; nothing to hang from while it is not drawn (the whole field goes under the buttons of the system, window-controls.css). The toolbar calls it after each redraw: the chip of a private page moves the shield without changing any size. */
export function tellShield(): void {
  if (!shown) return
  const box = shown.getBoundingClientRect()
  api().setShieldAt?.(box.width > 0 ? box.left + box.width / 2 : null)
}

/** A ref of the shield: its middle is said when it appears and when the address bar changes size, nothing when it goes. */
export function reportShield(shield: HTMLElement | null): (() => void) | undefined {
  if (!shield) return undefined
  shown = shield
  tellShield()
  // The address moves with the size of the capsule it sits in.
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(tellShield)
  observer?.observe(shield.closest('.tb-address') ?? shield)
  return () => {
    observer?.disconnect()
    shown = null
    api().setShieldAt?.(null)
  }
}
