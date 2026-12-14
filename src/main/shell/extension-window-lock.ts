// The windows of the extensions under the lock: the popup of a button of the toolbar and the sign-in window of `chrome.identity` are live pages of a
// profile, above the windows of the browser. The engine closes and refuses them; what the lock hides is said here (main() has it look again at each
// change of the lock).

import type { Engine } from '../engine/types'
import type { LockService } from '../lock-service'
import type { StateStore } from '../store'
import { FeatureGates } from './feature-gate'
import type { WindowManager } from './windows'

export interface ExtensionWindowLockDeps {
  engine: Pick<Engine, 'setExtensionWindowLock' | 'closeLockedExtensionWindows'>
  lock: Pick<LockService, 'isAppLocked' | 'isSpaceLocked'>
  store: StateStore
  windowManager: Pick<WindowManager, 'list'>
}

export function installExtensionWindowLock({ engine, lock, store, windowManager }: ExtensionWindowLockDeps): void {
  engine.setExtensionWindowLock((profileId, windowId) => {
    if (lock.isAppLocked()) return true
    // As for the mini windows: a profile shared with an open space stays reachable there.
    const spaces = store.get().spaces.filter((space) => space.profileId === profileId)
    if (spaces.length > 0 && spaces.every((space) => lock.isSpaceLocked(space.id))) return true
    // A popup hangs from a window: it does not stay over the lock screen of what that window shows, whoever else shares the profile.
    return windowId !== undefined && windowManager.list().find((record) => record.win.id === windowId)?.browser.isShownSpaceLocked() === true
  })
  // A space deleted or moved to another profile changes what the lock hides, with no event of the lock: followed while the lock is on.
  new FeatureGates(store).gate('lock', {
    start: () => {
      const profiles = (): string => store.get().spaces.map((space) => space.profileId).join()
      let known = profiles()
      return store.subscribe(() => {
        const now = profiles()
        if (now === known) return
        known = now
        engine.closeLockedExtensionWindows()
      })
    }
  })
}
