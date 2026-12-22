// The reader of macOS's energy state (shared/energy.ts). It runs only while it is wanted (macOS, the setting on, a space with a video behind it):
// off, no timer, no listener and no process.

import { execFile } from 'node:child_process'
import { powerMonitor } from 'electron'
import { ENERGY_READING_MS, macSavesEnergy, parseLowPowerMode } from '@shared/energy'
import { currentPlatform } from '../platform'

export interface EnergySource {
  /** The text `pmset -g` prints; rejects when it cannot run. */
  settings(): Promise<string>
  onBattery(): boolean
  percent(): Promise<number | null>
  /** Calls the listener when the Mac is plugged in or unplugged. Returns the call that stops listening. */
  watch(listener: () => void): () => void
}

const systemEnergy: EnergySource = {
  settings: () => new Promise((resolve, reject) => execFile('pmset', ['-g'], { timeout: 3000 }, (error, stdout) => (error ? reject(error) : resolve(stdout)))),
  onBattery: () => powerMonitor.isOnBatteryPower(),
  percent: () => currentPlatform().batteryPercent(),
  watch: (listener) => {
    powerMonitor.on('on-battery', listener)
    powerMonitor.on('on-ac', listener)
    return () => {
      powerMonitor.off('on-battery', listener)
      powerMonitor.off('on-ac', listener)
    }
  }
}

export class EnergyWatch {
  private on = false
  private stopAll: (() => void) | null = null
  private readonly listeners = new Set<() => void>()
  /** A reading that returns after the watch stopped must not change anything. */
  private generation = 0

  constructor(private readonly source: EnergySource = systemEnergy) {}

  /** Whether the Mac saves energy now. */
  saving(): boolean {
    return this.on
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  configure(wanted: boolean): void {
    if (wanted === (this.stopAll !== null)) return
    this.generation++
    if (!wanted) {
      this.stopAll?.()
      this.stopAll = null
      this.set(false)
      return
    }
    const unwatch = this.source.watch(() => void this.read())
    const timer = setInterval(() => void this.read(), ENERGY_READING_MS)
    this.stopAll = () => {
      unwatch()
      clearInterval(timer)
    }
    void this.read()
  }

  private async read(): Promise<void> {
    const generation = this.generation
    try {
      const [text, percent] = await Promise.all([this.source.settings(), this.source.percent()])
      if (generation === this.generation) this.set(macSavesEnergy(parseLowPowerMode(text), { onBattery: this.source.onBattery(), percent }))
    } catch (error) {
      console.warn('[energy] the energy state of the Mac could not be read, the video stays as it is:', error instanceof Error ? error.message : String(error))
    }
  }

  private set(on: boolean): void {
    if (on === this.on) return
    this.on = on
    for (const listener of [...this.listeners]) listener()
  }
}

let service: EnergyWatch | null = null

/** The application's one, for all windows. */
export function energyWatch(): EnergyWatch {
  service ??= new EnergyWatch()
  return service
}
