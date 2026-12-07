import { globalShortcut } from 'electron'
import type { UiSnapshot } from '@shared/ipc'
import type { GateStore, FeatureGates } from './feature-gate'

/** The part of Electron's `globalShortcut` this uses (a stand-in can be given in tests). */
export interface ShortcutHost {
  register(accelerator: string, callback: () => void): boolean
  unregister(accelerator: string): void
}

// One answer for all windows, read when a snapshot is built. It only changes inside a notification of the store (or before the first window loads), and a
// publication is sent after every subscriber has run (publish-queue.ts): no listener of its own is needed.
let takenElsewhere = false

export function reportLittleShortcutTaken(taken: boolean): void {
  takenElsewhere = taken
}

/** What the snapshot says of the shortcut: present while the setting is on and the system refused the keys. */
export function littleShortcutOfSnapshot(): Pick<UiSnapshot, 'littleShortcutTaken'> {
  return takenElsewhere ? { littleShortcutTaken: true } : {}
}

/**
 * Settings › Links › "Raccourci de la mini-fenêtre dans toutes les apps": the shortcut of the mini window command is
 * also a system-wide one while the setting is on. It follows the shortcut the user gave the command, and stops when the setting goes off.
 */
export class LittleShortcut {
  private active: string | null = null

  constructor(
    private readonly press: () => void,
    private readonly host: ShortcutHost = globalShortcut,
    /** Told, at every sync that settles it, whether the keys are another application's. */
    private readonly report: (taken: boolean) => void = () => undefined
  ) {}

  /** The accelerator now held system-wide, or null. */
  held(): string | null {
    return this.active
  }

  /** Brings the registration in line with the setting and the command's accelerator. Cheap to call on every change. Returns whether a shortcut is held. */
  sync(enabled: boolean, accelerator: string | undefined): boolean {
    const wanted = enabled && accelerator ? accelerator : null
    if (!wanted) this.report(false)
    if (wanted === this.active) return this.active !== null
    if (this.active) this.host.unregister(this.active)
    this.active = null
    if (!wanted) return false
    // Another application may already own the combination: then it stays theirs, the setting stays on, and the row says so.
    if (this.host.register(wanted, this.press)) this.active = wanted
    else console.warn(`[little] the shortcut ${wanted} is taken by another application`)
    this.report(this.active === null)
    return this.active !== null
  }

  stop(): void {
    this.sync(false, undefined)
  }
}

/**
 * Ties the system-wide shortcut to its setting: while "Raccourci de la mini-fenêtre dans toutes les apps" is on, the shortcut is held and the state is
 * followed for a change of the command's accelerator; off, the shortcut is released and nothing listens to the state any more.
 */
export function gateLittleShortcut(gates: FeatureGates, shortcut: LittleShortcut, store: GateStore, accelerator: () => string | undefined): void {
  gates.gate('little-shortcut', {
    start() {
      // A notification already under way when the setting goes off may still reach `follow`: it must not take the shortcut back.
      let live = true
      const follow = (): void => {
        if (live) shortcut.sync(true, accelerator())
      }
      follow()
      const unsubscribe = store.subscribe(follow)
      return () => {
        live = false
        unsubscribe()
        shortcut.stop()
      }
    }
  })
}
