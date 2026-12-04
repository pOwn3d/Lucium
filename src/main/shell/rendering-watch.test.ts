import { EventEmitter } from 'node:events'
import type { App } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GRAPHICS_SETTLE_MS, graphicsState, RenderingWatch, setRenderingWatch } from './rendering-watch'

function setup(compositing = 'disabled_software') {
  const engine = { value: compositing, reads: 0, fails: false }
  const app = Object.assign(new EventEmitter(), {
    getGPUFeatureStatus: () => {
      engine.reads++
      if (engine.fails) throw new Error('no status')
      return { gpu_compositing: engine.value }
    }
  })
  const log: string[] = []
  const watch = new RenderingWatch({ app: app as unknown as Pick<App, 'on' | 'getGPUFeatureStatus'>, log: (line) => log.push(line) }).start()
  const told = vi.fn()
  watch.onSoftware(told)
  const news = () => app.emit('gpu-info-update')
  const settle = () => vi.advanceTimersByTime(GRAPHICS_SETTLE_MS)
  return { app, engine, log, watch, told, news, settle }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('the watch of the graphics acceleration', () => {
  it('reads nothing before the engine has news, nor right at them: until the card has answered everything reads as disabled', () => {
    const t = setup()
    vi.advanceTimersByTime(60_000)
    t.news()
    vi.advanceTimersByTime(GRAPHICS_SETTLE_MS - 1)
    expect(t.engine.reads).toBe(0)
    expect(t.watch.state()).toBe('unknown')
  })

  it('says software once, to the journal and to whoever listens', () => {
    const t = setup()
    t.news()
    t.settle()
    t.news()
    t.settle()
    expect(t.watch.state()).toBe('software')
    expect(t.told).toHaveBeenCalledTimes(1)
    expect(t.log).toEqual(['[gpu] graphics acceleration is off, Lucium draws in software (gpu_compositing=disabled_software)'])
  })

  it('tells a listener that comes after the finding', () => {
    const t = setup()
    t.news()
    t.settle()
    const late = vi.fn()
    t.watch.onSoftware(late)
    expect(late).toHaveBeenCalledTimes(1)
  })

  it('says nothing of an accelerated engine, and finds a fall that comes later', () => {
    const t = setup('enabled')
    t.news()
    t.settle()
    expect(t.watch.state()).toBe('accelerated')
    expect(t.told).not.toHaveBeenCalled()
    expect(t.log).toEqual([])
    t.engine.value = 'disabled_software'
    t.app.emit('child-process-gone', {}, { type: 'GPU', reason: 'crashed', exitCode: 5 })
    t.settle()
    expect(t.log[0]).toBe('[gpu] the graphics process ended: crashed, exit code 5')
    expect(t.told).toHaveBeenCalledTimes(1)
  })

  it('does not mind the end of another process', () => {
    const t = setup()
    t.app.emit('child-process-gone', {}, { type: 'Utility', reason: 'crashed', exitCode: 1 })
    t.settle()
    expect(t.engine.reads).toBe(0)
    expect(t.log).toEqual([])
  })

  it('is not pushed back by news that keep coming', () => {
    const t = setup()
    for (let i = 0; i < 4; i++) {
      t.news()
      vi.advanceTimersByTime(GRAPHICS_SETTLE_MS / 4)
    }
    expect(t.watch.state()).toBe('software')
  })

  it('writes why when the engine cannot say, and reads again at the next news', () => {
    const t = setup()
    t.engine.fails = true
    t.news()
    t.settle()
    expect(t.log).toEqual(['[gpu] the state of the graphics acceleration could not be read: no status'])
    expect(t.watch.state()).toBe('unknown')
    t.engine.fails = false
    t.news()
    t.settle()
    expect(t.watch.state()).toBe('software')
  })

  it('gives its state to the settings, and none where nothing watches', () => {
    const t = setup('enabled')
    setRenderingWatch(t.watch)
    expect(graphicsState()).toBe('unknown')
    t.news()
    t.settle()
    expect(graphicsState()).toBe('accelerated')
    setRenderingWatch(null)
    expect(graphicsState()).toBeNull()
  })
})
