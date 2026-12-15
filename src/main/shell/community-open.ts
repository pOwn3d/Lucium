// A Tweak file the system opens with Lucium (a double-click on a `.lucium-boost`, « Ouvrir avec », the Finder's open-file event, the command line of a first or a
// second launch). It never installs anything and never switches anything on: the path waits here, the Settings window opens on the page of the Tweaks, and the
// page takes the path (`take-opened-file`) to show the import sheet, where the switch is off. Reading and judging the file is the shell's, as for a dropped one.

import { isOpenedCommunityPath } from '@shared/boost-share'

export interface OpenedCommunityDeps {
  /** Whether the application is locked: a locked application shows nothing of its settings. */
  isAppLocked(): boolean
  /** Opens (or brings forward) the Settings window on the page of the Tweaks. */
  showSettings(): void
}

export class OpenedCommunityFile {
  private path: string | null = null
  private deps: OpenedCommunityDeps | null = null

  /** A file the system opened. False when it is not a Tweak file to offer (a path that is not absolute, a network share, another extension). Only the last one waits. */
  offer(path: unknown): boolean {
    if (!isOpenedCommunityPath(path)) return false
    this.path = path
    this.show()
    return true
  }

  /** The windows exist: a file that arrived at the very start (the Finder opens it before the application is ready) is shown now. */
  connect(deps: OpenedCommunityDeps): void {
    this.deps = deps
    this.show()
  }

  /** The path that waits, once: the page that asks for it gets it, and nobody else does. */
  take(): string | null {
    const path = this.path
    this.path = null
    return path
  }

  private show(): void {
    if (this.path === null || this.deps === null) return
    if (this.deps.isAppLocked()) {
      console.warn('[links] a Tweak file was ignored: the application is locked')
      this.path = null
      return
    }
    this.deps.showSettings()
  }
}

/** The one the application uses: the open-file event is heard before anything else exists (index.ts). */
export const openedCommunityFile = new OpenedCommunityFile()
