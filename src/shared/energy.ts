// « Le Mac économise son énergie »: macOS's own low power mode, or a battery low and unplugged. The video behind a space then gives way to its
// still picture (setting `saverStillVideo`), whether or not Lucium's battery saver is on. Pure: shell/energy-watch.ts reads the facts.

import { saverActive, type PowerFacts } from './battery-saver'

/** Whether the text `pmset -g` prints says low power mode is on: `powermode 1` (newer Macs: 0 automatic, 2 high) or `lowpowermode 1`. */
export function parseLowPowerMode(output: string): boolean {
  return /^\s*(?:low)?powermode\s+1\b/m.test(output)
}

export function macSavesEnergy(lowPowerMode: boolean, facts: PowerFacts): boolean {
  return lowPowerMode || saverActive(true, false, facts)
}

/** How often the facts are read, in ms: low power mode can be switched on with the Mac plugged in, and no event tells it. */
export const ENERGY_READING_MS = 60_000
