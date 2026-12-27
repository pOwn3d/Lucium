import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { GpuChoice } from '@shared/gpu-choice'
import { applyGpuChoice, applySoftwareDrawing, followGraphicsSettings, GPU_CHOICE_MARK, graphicsRestartOfSnapshot, graphicsRestartPending, markGpuChoice, markSoftwareDrawing, softwareDrawingChosen, SOFTWARE_DRAWING_MARK } from './software-drawing'

const folder = (): string => mkdtempSync(join(tmpdir(), 'lucium-drawing-'))

describe('drawing without the graphics card', () => {
  it('leaves the engine alone while nobody asked', () => {
    const app = { disableHardwareAcceleration: vi.fn() }
    expect(applySoftwareDrawing({ userDataDir: folder(), app })).toBe(false)
    expect(app.disableHardwareAcceleration).not.toHaveBeenCalled()
    expect(softwareDrawingChosen()).toBe(false)
  })

  it('gives the card up at the next launch once the setting is on, and takes it back once it is off', () => {
    const dir = folder()
    const app = { disableHardwareAcceleration: vi.fn() }
    markSoftwareDrawing(dir, true, () => undefined)
    expect(applySoftwareDrawing({ userDataDir: dir, app })).toBe(true)
    expect(app.disableHardwareAcceleration).toHaveBeenCalledTimes(1)
    expect(softwareDrawingChosen()).toBe(true)
    markSoftwareDrawing(dir, false, () => undefined)
    expect(existsSync(join(dir, SOFTWARE_DRAWING_MARK))).toBe(false)
    expect(applySoftwareDrawing({ userDataDir: dir, app })).toBe(false)
  })

  it('follows the setting as it turns', () => {
    const dir = folder()
    const mark = join(dir, SOFTWARE_DRAWING_MARK)
    let turn = (_on: boolean): void => undefined
    followGraphicsSettings(dir, { get: () => ({ settings: { softwareDrawing: false, gpuChoice: 'auto' } }), subscribe: (listener) => (turn = (on) => listener({ settings: { softwareDrawing: on, gpuChoice: 'auto' } })) }, () => undefined)
    expect(existsSync(mark)).toBe(false)
    turn(true)
    expect(existsSync(mark)).toBe(true)
    turn(false)
    expect(existsSync(mark)).toBe(false)
  })

  it('writes why when the mark cannot be written', () => {
    const log = vi.fn()
    markSoftwareDrawing(join(folder(), 'gone'), true, log)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('could not be kept'))
  })
})

describe('the choice of the graphics card', () => {
  const launch = (dir: string): string[] => {
    const appendSwitch = vi.fn<(name: string) => void>()
    applyGpuChoice({ userDataDir: dir, app: { commandLine: { appendSwitch } } })
    return appendSwitch.mock.calls.map(([name]) => name)
  }

  it('asks the engine for nothing while nobody chose', () => {
    expect(launch(folder())).toEqual([])
  })

  it('asks at the next launch for the card chosen, and for nothing once back to automatic', () => {
    const dir = folder()
    markGpuChoice(dir, 'high-performance', () => undefined)
    expect(launch(dir)).toEqual(['force_high_performance_gpu'])
    markGpuChoice(dir, 'low-power', () => undefined)
    expect(launch(dir)).toEqual(['force_low_power_gpu'])
    markGpuChoice(dir, 'auto', () => undefined)
    expect(existsSync(join(dir, GPU_CHOICE_MARK))).toBe(false)
    expect(launch(dir)).toEqual([])
  })

  it('takes no switch from a mark that names no choice', () => {
    const dir = folder()
    writeFileSync(join(dir, GPU_CHOICE_MARK), 'no-sandbox')
    expect(launch(dir)).toEqual([])
  })

  it('follows the setting at launch and as it turns', () => {
    const dir = folder()
    let turn = (_choice: GpuChoice): void => undefined
    followGraphicsSettings(dir, { get: () => ({ settings: { softwareDrawing: false, gpuChoice: 'low-power' } }), subscribe: (listener) => (turn = (gpuChoice) => listener({ settings: { softwareDrawing: false, gpuChoice } })) }, () => undefined)
    expect(launch(dir)).toEqual(['force_low_power_gpu'])
    turn('high-performance')
    expect(launch(dir)).toEqual(['force_high_performance_gpu'])
    turn('auto')
    expect(launch(dir)).toEqual([])
  })

  it('writes why when the mark cannot be written or taken back', () => {
    const log = vi.fn()
    markGpuChoice(join(folder(), 'gone'), 'low-power', log)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('could not be kept'))
    const dir = folder()
    mkdirSync(join(dir, GPU_CHOICE_MARK))
    markGpuChoice(dir, 'auto', log)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('could not be taken back'))
  })
})

describe('the restart that a change of drawing waits for', () => {
  const launched = (software: boolean, choice: GpuChoice): void => {
    const dir = folder()
    markSoftwareDrawing(dir, software, () => undefined)
    markGpuChoice(dir, choice, () => undefined)
    applySoftwareDrawing({ userDataDir: dir, app: { disableHardwareAcceleration: () => undefined } })
    applyGpuChoice({ userDataDir: dir, app: { commandLine: { appendSwitch: () => undefined } } })
  }
  const pending = (softwareDrawing: boolean, gpuChoice: GpuChoice): boolean => graphicsRestartPending({ softwareDrawing, gpuChoice })

  it('waits for one when the settings no longer say what this launch took, and not once they say it again', () => {
    launched(false, 'auto')
    expect(pending(false, 'auto')).toBe(false)
    expect(pending(true, 'auto')).toBe(true)
    expect(pending(false, 'low-power')).toBe(true)
    launched(false, 'low-power')
    expect(pending(false, 'low-power')).toBe(false)
    expect(pending(false, 'auto')).toBe(true)
    launched(true, 'auto')
    expect(pending(true, 'auto')).toBe(false)
    expect(pending(false, 'auto')).toBe(true)
    expect(graphicsRestartOfSnapshot({ softwareDrawing: false, gpuChoice: 'auto' })).toEqual({ graphicsRestartPending: true })
    expect(graphicsRestartOfSnapshot({ softwareDrawing: true, gpuChoice: 'auto' })).toEqual({})
  })

  it('does not count the card while drawing without one', () => {
    launched(true, 'auto')
    expect(pending(true, 'high-performance')).toBe(false)
  })
})
