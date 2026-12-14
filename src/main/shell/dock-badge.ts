// Marks the icon of Lucium with the unread pages while the setting is on (shared/dock-badge.ts says what is counted): a number on the Dock icon (macOS)
// and on the docks of Linux that follow Unity, a dot over the taskbar button on Windows, which has no number to give. It holds no timer and no listener:
// the main window asks it to look again each time the windows are told of a change (browser-publish.ts).

import type { BrowserWindow, NativeImage } from 'electron'
import type { PlatformId } from '@shared/platform'

export interface DockBadgeDeps {
  count(): number
  /** Puts the mark for this many pages (0 takes it away): false when the system refused. */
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
    if (!this.refused) console.warn('[dock-badge] the system refused the mark of the unread pages (macOS: are the notifications of Lucium allowed? Linux: only docks that follow Unity show it)')
    this.refused = true
  }
}

/** The side of the dot, in pixels: twice the 16 × 16 of a taskbar overlay, for screens at 200 %. */
export const DOT_SIZE = 32

/** A red disc with a white rim, so that it stands out on a dark and on a light taskbar: premultiplied BGRA, as `nativeImage.createFromBitmap` reads it. */
export function unreadDotBitmap(size: number = DOT_SIZE): Buffer {
  const pixels = Buffer.alloc(size * size * 4)
  const radius = size / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x + 0.5 - radius, y + 0.5 - radius)
      // One pixel of smooth edge.
      const alpha = Math.min(1, Math.max(0, radius - distance))
      const [blue, green, red] = distance > radius - size / 8 ? [255, 255, 255] : [35, 17, 232]
      pixels.set([blue * alpha, green * alpha, red * alpha, 255 * alpha].map(Math.round), (y * size + x) * 4)
    }
  }
  return pixels
}

export interface BadgeWriterDeps {
  platform: PlatformId
  /** `app.setBadgeCount` (macOS and Linux). */
  setBadgeCount(count: number): boolean
  /** The main window, whose taskbar button carries the dot (Windows). */
  window: Pick<BrowserWindow, 'isDestroyed' | 'setOverlayIcon'>
  /** The dot, made at the first need. */
  dot(): NativeImage
  /** What a screen reader says of the dot. */
  description(): string
}

/** The `write` of the badge for a system. */
export function badgeWriter(deps: BadgeWriterDeps): (count: number) => boolean {
  if (deps.platform !== 'win32') return (count) => deps.setBadgeCount(count)
  let dot: NativeImage | null = null
  return (count) => {
    // A window that is gone has no button left to clear.
    if (deps.window.isDestroyed()) return true
    try {
      if (count > 0) deps.window.setOverlayIcon((dot ??= deps.dot()), deps.description())
      else deps.window.setOverlayIcon(null, '')
      return true
    } catch (error) {
      console.warn('[dock-badge] the dot over the taskbar button could not be set:', error instanceof Error ? error.message : String(error))
      return false
    }
  }
}
