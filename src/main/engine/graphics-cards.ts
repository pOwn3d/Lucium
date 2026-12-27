// How many graphics cards the machine has, for « Carte graphique » (Settings.gpuChoice): with one card there is nothing to choose. Read once after the
// application is ready, from the basic GPU information of the engine. Unknown (no list, a refusal) keeps the row: nothing is hidden on a guess.

import { gpuChoiceOffered } from '@shared/gpu-choice'

/** PCI vendor of Microsoft: the « Basic Render Driver » Windows lists beside the real card draws in software. */
const MICROSOFT_VENDOR = 0x1414

/** The distinct real cards of `app.getGPUInfo('basic')`; null when it names none. */
export function graphicsCardCount(info: unknown): number | null {
  const devices: unknown = (info as { gpuDevice?: unknown } | null)?.gpuDevice
  if (!Array.isArray(devices)) return null
  const cards = new Set<string>()
  for (const device of devices) {
    const { vendorId, deviceId } = (device ?? {}) as { vendorId?: unknown; deviceId?: unknown }
    if (typeof vendorId !== 'number' || typeof deviceId !== 'number' || vendorId === 0 || vendorId === MICROSOFT_VENDOR) continue
    cards.add(`${vendorId}:${deviceId}`)
  }
  return cards.size === 0 ? null : cards.size
}

let single = false

/** Asks the engine once, only where the row is offered (Linux never shows it). */
export async function readGraphicsCards(app: { getGPUInfo(type: 'basic'): Promise<unknown> }, platform: string, arch: string, log: (line: string) => void): Promise<void> {
  single = false
  if (platform === 'linux' || !gpuChoiceOffered(platform, arch)) return
  try {
    single = graphicsCardCount(await app.getGPUInfo('basic')) === 1
  } catch (error) {
    log(`[gpu] the graphics cards could not be listed: ${error instanceof Error ? error.message : String(error)}`)
  }
}

export const graphicsCardsOfSnapshot = (): { singleGraphicsCard?: true } => (single ? { singleGraphicsCard: true } : {})
