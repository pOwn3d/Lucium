import { describe, expect, it, vi } from 'vitest'
import { graphicsCardCount, graphicsCardsOfSnapshot, readGraphicsCards } from './graphics-cards'

const card = (vendorId: number, deviceId: number) => ({ vendorId, deviceId })
const app = (gpuDevice: unknown) => ({ getGPUInfo: vi.fn(async () => ({ gpuDevice })) })

describe('the number of graphics cards', () => {
  it('counts the distinct real cards, not the software adapter of Windows', () => {
    expect(graphicsCardCount({ gpuDevice: [card(0x8086, 1), card(0x1414, 0x8c), card(0, 0)] })).toBe(1)
    expect(graphicsCardCount({ gpuDevice: [card(0x8086, 1), card(0x10de, 2), card(0x10de, 2)] })).toBe(2)
  })

  it('is unknown when the engine names no card', () => {
    for (const info of [null, {}, { gpuDevice: [] }, { gpuDevice: [card(0x1414, 0x8c), null] }]) expect(graphicsCardCount(info)).toBeNull()
  })

  it('tells the windows of a single card only when it is sure of it', async () => {
    await readGraphicsCards(app([card(0x8086, 1)]), 'win32', 'x64', () => undefined)
    expect(graphicsCardsOfSnapshot()).toEqual({ singleGraphicsCard: true })
    for (const devices of [[card(0x8086, 1), card(0x10de, 2)], []]) {
      await readGraphicsCards(app(devices), 'win32', 'x64', () => undefined)
      expect(graphicsCardsOfSnapshot()).toEqual({})
    }
  })

  it('asks nothing where the row is never drawn', async () => {
    for (const [platform, arch] of [['linux', 'x64'], ['darwin', 'arm64']] as const) {
      const engine = app([card(0x8086, 1)])
      await readGraphicsCards(engine, platform, arch, () => undefined)
      expect(engine.getGPUInfo).not.toHaveBeenCalled()
    }
  })

  it('writes why when the engine refuses, and hides nothing', async () => {
    const log = vi.fn()
    await readGraphicsCards({ getGPUInfo: async () => Promise.reject(new Error('GPU disabled')) }, 'win32', 'x64', log)
    expect(log).toHaveBeenCalledWith('[gpu] the graphics cards could not be listed: GPU disabled')
    expect(graphicsCardsOfSnapshot()).toEqual({})
  })
})
