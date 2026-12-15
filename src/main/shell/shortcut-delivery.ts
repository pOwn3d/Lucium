import { globalShortcutUncertain } from '@shared/display-media'
import type { UiSnapshot } from '@shared/ipc'

/** The rule of `globalShortcutUncertain` for the session Lucium runs in. */
export function shortcutUncertainHere(): boolean {
  return globalShortcutUncertain(process.platform, process.env['XDG_SESSION_TYPE'])
}

export function shortcutDeliveryOfSnapshot(): Pick<UiSnapshot, 'globalShortcutUncertain'> {
  return shortcutUncertainHere() ? { globalShortcutUncertain: true } : {}
}
