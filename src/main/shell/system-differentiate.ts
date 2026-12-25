// What the system says of "Differentiate without colour" (System Settings › Accessibility › Display, macOS). One service for all the windows, on the model of
// system-scroll-bars.ts: read at launch, read again when macOS posts that the display options changed, when `nativeTheme` is updated and when the application
// becomes active (a missed notification costs only that), and told to each window through the snapshot (`UiSnapshot.differentiate`).

import type { UiSnapshot } from '@shared/ipc'

export interface DifferentiateSource {
  /** `nativeTheme.shouldDifferentiateWithoutColor`. May throw. */
  read(): unknown
  /** Calls `refresh` when the system may have changed the answer; answers the way to stop listening. */
  watch(refresh: () => void): () => void
}

/** The notification of the workspace that the display options of the accessibility changed. */
export const DISPLAY_OPTIONS_NOTIFICATION = 'NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification'

/** The part of Electron's `nativeTheme` and `systemPreferences` the source uses (a test gives it stand-ins). */
export interface DifferentiateSystem {
  theme: { readonly shouldDifferentiateWithoutColor: boolean; on(event: 'updated', listener: () => void): unknown; removeListener(event: 'updated', listener: () => void): unknown }
  preferences: { subscribeWorkspaceNotification(event: string, callback: () => void): number; unsubscribeWorkspaceNotification(id: number): void }
}

export function systemDifferentiateSource({ theme, preferences }: DifferentiateSystem): DifferentiateSource {
  return {
    read: () => theme.shouldDifferentiateWithoutColor,
    watch: (refresh) => {
      theme.on('updated', refresh)
      const id = preferences.subscribeWorkspaceNotification(DISPLAY_OPTIONS_NOTIFICATION, () => refresh())
      return () => {
        theme.removeListener('updated', refresh)
        preferences.unsubscribeWorkspaceNotification(id)
      }
    }
  }
}

export class SystemDifferentiate {
  private asked = false
  private source: DifferentiateSource | null = null
  private stopWatching: (() => void) | null = null
  private readonly listeners = new Set<() => void>()

  start(source: DifferentiateSource): void {
    this.stopWatching?.()
    this.source = source
    this.refresh()
    this.stopWatching = source.watch(() => this.refresh())
  }

  /** Reads the answer again; the listeners hear of a change. An answer that cannot be read is said, and the drawing stays as it was. */
  refresh(): void {
    if (!this.source) return
    let next: boolean
    try {
      next = this.source.read() === true
    } catch (error) {
      console.warn('[differentiate] the system setting could not be read; the drawing stays as it was:', error)
      return
    }
    if (next === this.asked) return
    this.asked = next
    for (const listener of [...this.listeners]) listener()
  }

  /** False until started (another system, a test). */
  isAsked(): boolean {
    return this.asked
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  stop(): void {
    this.stopWatching?.()
    this.stopWatching = null
    this.source = null
    this.asked = false
  }
}

let service: SystemDifferentiate | null = null

export function systemDifferentiate(): SystemDifferentiate {
  service ??= new SystemDifferentiate()
  return service
}

/** What the snapshot says of the setting: present while the system asks (a change is published by each window, `Browser.start`). */
export function differentiateOfSnapshot(): Pick<UiSnapshot, 'differentiate'> {
  return systemDifferentiate().isAsked() ? { differentiate: true } : {}
}
