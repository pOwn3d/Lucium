// Tells the main process where the shield of the address is, so that a question of the page (a permission, a sign-in) hangs from it.

import { api } from './api'

/** A ref of the shield: its middle is said when it appears and when the address bar changes size, nothing when it goes. */
export function reportShield(shield: HTMLElement | null): (() => void) | undefined {
  if (!shield) return undefined
  const tell = (): void => {
    const box = shield.getBoundingClientRect()
    api().setShieldAt?.(box.left + box.width / 2)
  }
  tell()
  // The address moves with the size of the capsule it sits in.
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(tell)
  observer?.observe(shield.closest('.tb-address') ?? shield)
  return () => {
    observer?.disconnect()
    api().setShieldAt?.(null)
  }
}
