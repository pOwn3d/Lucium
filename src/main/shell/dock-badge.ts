// Writes the number of unread pages on the Dock icon while the setting is on (shared/dock-badge.ts says what is counted). It holds no timer and no
// listener: the main window asks it to look again each time the windows are told of a change (browser-publish.ts).

export interface DockBadgeDeps {
  count(): number
  /** `app.setBadgeCount`: false when the system refused. */
  write(count: number): boolean
}

export class DockBadge {
  private shown = 0
  private refused = false

  constructor(private readonly deps: DockBadgeDeps) {}

  refresh(): void {
    this.show(this.deps.count())
  }

  /** The setting was switched off: the icon is left bare. */
  stop(): void {
    this.show(0)
  }

  private show(count: number): void {
    if (count === this.shown) return
    if (this.deps.write(count)) {
      this.shown = count
      return
    }
    // Said once: the next publications would repeat it several times a second.
    if (!this.refused) console.warn('[dock-badge] the system refused the number on the Dock icon (are the notifications of Lucium allowed?)')
    this.refused = true
  }
}
