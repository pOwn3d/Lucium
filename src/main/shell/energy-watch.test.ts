// What makes « the Mac saves energy » (shared/energy.ts) and its reader (energy-watch.ts), fed by a fake source: nothing runs while not wanted.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ENERGY_READING_MS, macSavesEnergy, parseLowPowerMode } from '@shared/energy'
import { EnergyWatch } from './energy-watch'

vi.mock('electron', () => ({ powerMonitor: {} }))

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function rig() {
  const facts = { text: ' powermode            0', onBattery: false, percent: 80 as number | null, fails: false }
  const stopped = vi.fn()
  let plug: () => void = () => undefined
  const settings = vi.fn(() => (facts.fails ? Promise.reject(new Error('no pmset')) : Promise.resolve(facts.text)))
  const watch = new EnergyWatch({ settings, onBattery: () => facts.onBattery, percent: async () => facts.percent, watch: (listener) => ((plug = listener), stopped) })
  const told = vi.fn()
  watch.subscribe(told)
  return { facts, watch, told, settings, stopped, plug: () => plug(), read: () => vi.advanceTimersByTimeAsync(ENERGY_READING_MS) }
}

describe('what saves energy', () => {
  it('is the low power mode of macOS, under either name, never the automatic or the high one', () => {
    expect(parseLowPowerMode(' sleep 1\n powermode            1\n')).toBe(true)
    expect(parseLowPowerMode(' lowpowermode         1')).toBe(true)
    for (const text of [' powermode 0', ' powermode 2', ' lowpowermode 0', ' highpowermode 1', '']) expect(parseLowPowerMode(text)).toBe(false)
  })

  it('is that mode, or a battery low and unplugged', () => {
    expect(macSavesEnergy(true, { onBattery: false, percent: 90 })).toBe(true)
    expect(macSavesEnergy(false, { onBattery: true, percent: 15 })).toBe(true)
    expect(macSavesEnergy(false, { onBattery: true, percent: 50 })).toBe(false)
    expect(macSavesEnergy(false, { onBattery: false, percent: 15 })).toBe(false)
    expect(macSavesEnergy(false, { onBattery: true, percent: null })).toBe(false)
  })
})

describe('the reader', () => {
  it('reads nothing until it is wanted', async () => {
    const r = rig()
    await r.read()
    expect(r.settings).not.toHaveBeenCalled()
  })

  it('says when the Mac starts and stops saving, at its beat and when it is plugged or unplugged', async () => {
    const r = rig()
    r.watch.configure(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(r.watch.saving()).toBe(false)
    r.facts.text = ' powermode 1'
    await r.read()
    expect(r.watch.saving()).toBe(true)
    expect(r.told).toHaveBeenCalledTimes(1)
    r.facts.text = ' powermode 0'
    r.plug()
    await vi.advanceTimersByTimeAsync(0)
    expect(r.watch.saving()).toBe(false)
  })

  it('stops whole, and lets the video go', async () => {
    const r = rig()
    r.facts.text = ' powermode 1'
    r.watch.configure(true)
    await vi.advanceTimersByTimeAsync(0)
    r.watch.configure(false)
    expect(r.watch.saving()).toBe(false)
    expect(r.stopped).toHaveBeenCalledOnce()
    r.settings.mockClear()
    await r.read()
    expect(r.settings).not.toHaveBeenCalled()
  })

  it('is armed once, however often it is asked', async () => {
    const r = rig()
    r.watch.configure(true)
    r.watch.configure(true)
    r.settings.mockClear()
    await r.read()
    expect(r.settings).toHaveBeenCalledTimes(1)
  })

  it('ignores a reading that answers after it stopped', async () => {
    const r = rig()
    r.facts.text = ' powermode 1'
    r.watch.configure(true)
    r.watch.configure(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(r.watch.saving()).toBe(false)
  })

  it('says a failed reading and keeps what was', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const r = rig()
    r.facts.text = ' powermode 1'
    r.watch.configure(true)
    await vi.advanceTimersByTimeAsync(0)
    r.facts.fails = true
    await r.read()
    expect(r.watch.saving()).toBe(true)
    expect(warn).toHaveBeenCalled()
  })
})
