import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { applySoftwareDrawing, followSoftwareDrawing, markSoftwareDrawing, softwareDrawingChosen, SOFTWARE_DRAWING_MARK } from './software-drawing'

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
    followSoftwareDrawing(dir, { get: () => ({ settings: { softwareDrawing: false } }), subscribe: (listener) => (turn = (on) => listener({ settings: { softwareDrawing: on } })) }, () => undefined)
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
