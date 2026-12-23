// The rules of the automatic pause of the video behind a space (shared/video-load-pause.ts): a call stops it at once, a loaded machine after several
// readings, and each lets it go by itself when the cause is over.

import { describe, expect, it } from 'vitest'
import { INITIAL_VIDEO_PAUSE, LOAD_EASED_READINGS, LOAD_PAUSE_CPU, LOAD_PAUSE_READINGS, LOAD_RESUME_CPU, nextVideoPause, saverHoldsStill, videoHeldStill, type VideoPauseReading, type VideoPauseState } from './video-load-pause'

const calm: VideoPauseReading = { capturing: false, cpu: 10, pressure: false }
const busy: VideoPauseReading = { capturing: false, cpu: LOAD_PAUSE_CPU, pressure: false }
/** The readings in turn, from the state each one leaves. */
const run = (readings: VideoPauseReading[], from: VideoPauseState = INITIAL_VIDEO_PAUSE): VideoPauseState => readings.reduce(nextVideoPause, from)

describe('a call', () => {
  it('stops the video at the first reading, and lets it go at the first reading without one', () => {
    expect(run([{ ...calm, capturing: true }]).reason).toBe('capture')
    expect(run([{ ...calm, capturing: true }, calm]).reason).toBeNull()
  })

  it('comes before the load: a call that ends while the machine is loaded leaves the load to be seen again', () => {
    const during = run([{ ...busy, capturing: true }])
    expect(during).toEqual({ reason: 'capture', loaded: 0, eased: 0, rest: 0 })
    expect(run([busy], during)).toEqual({ reason: null, loaded: 1, eased: 0, rest: 0 })
  })
})

describe('a loaded machine', () => {
  it('stops the video only after the readings in a row that the guard asks', () => {
    expect(run(Array(LOAD_PAUSE_READINGS - 1).fill(busy)).reason).toBeNull()
    expect(run(Array(LOAD_PAUSE_READINGS).fill(busy)).reason).toBe('load')
  })

  it('does not count a burst: a calm reading between two busy ones starts the count again', () => {
    expect(run([busy, busy, busy, calm, busy, busy, busy]).reason).toBeNull()
  })

  it('counts memory pressure as a load, whatever the processor says', () => {
    expect(run(Array(LOAD_PAUSE_READINGS).fill({ ...calm, pressure: true })).reason).toBe('load')
  })

  it('lets go once the processor is under the lower mark, not before (no start and stop at each reading)', () => {
    const held = run(Array(LOAD_PAUSE_READINGS).fill(busy))
    // Between the two marks: still held.
    expect(run([{ ...calm, cpu: LOAD_RESUME_CPU }], held).reason).toBe('load')
    expect(run([{ ...calm, cpu: LOAD_RESUME_CPU - 1 }], held).reason).toBeNull()
  })

  it('lets go when the processor stays high but steady, under the upper mark (the held video gets back the core it cost)', () => {
    const held = run(Array(LOAD_PAUSE_READINGS).fill(busy))
    // 10 minutes of readings at 70 % of a core: above the lower mark, under the upper one. It never went down to 50, yet the load is over.
    expect(run(Array(40).fill({ ...calm, cpu: 70 }), held).reason).toBeNull()
  })

  it('waits for the steady stretch: one reading short of it, the video is still held', () => {
    const held = run(Array(LOAD_PAUSE_READINGS).fill(busy))
    const steady = { ...calm, cpu: 70 }
    expect(run(Array(LOAD_EASED_READINGS - 1).fill(steady), held).reason).toBe('load')
    expect(run(Array(LOAD_EASED_READINGS).fill(steady), held).reason).toBeNull()
  })

  it('starts the steady stretch again at a busy reading or under memory pressure', () => {
    const held = run(Array(LOAD_PAUSE_READINGS).fill(busy))
    const steady = { ...calm, cpu: 70 }
    const half = Array(LOAD_EASED_READINGS - 1).fill(steady)
    expect(run([...half, busy, steady], held).reason).toBe('load')
    expect(run([...half, { ...steady, pressure: true }, steady], held).reason).toBe('load')
  })

  it('does not start and stop in a loop: after a steady release the load must be seen again for the full count', () => {
    const released = run(Array(LOAD_PAUSE_READINGS + LOAD_EASED_READINGS).fill({ ...calm, cpu: 70 }).fill(busy, 0, LOAD_PAUSE_READINGS))
    expect(released).toEqual({ reason: null, loaded: 0, eased: 0, rest: 70 })
    expect(run(Array(LOAD_PAUSE_READINGS - 1).fill(busy), released).reason).toBeNull()
  })

  it('is held while memory stays short even if the processor is calm', () => {
    const held = run(Array(LOAD_PAUSE_READINGS).fill(busy))
    expect(run([{ ...calm, pressure: true }], held).reason).toBe('load')
  })

  it('ignores a reading with no processor figure (the first of a meter): it neither counts nor resets', () => {
    const none: VideoPauseReading = { capturing: false, cpu: null, pressure: false }
    expect(run([busy, busy, none, busy, busy]).reason).toBe('load')
    const held = run(Array(LOAD_PAUSE_READINGS).fill(busy))
    expect(run([none], held).reason).toBe('load')
  })
})

describe('a video that costs its own core back', () => {
  /** The guard over `count` readings of 15 s: the processor read is the browser at rest, plus what the video costs while it plays. */
  function simulate(rest: number, cost: number, count: number) {
    let state = run(Array(LOAD_PAUSE_READINGS).fill({ ...busy, cpu: 150 }))
    let stops = 0
    let played = 0
    for (let i = 0; i < count; i++) {
      const playing = state.reason === null
      if (playing) played++
      const next = nextVideoPause(state, { capturing: false, cpu: rest + (playing ? cost : 0), pressure: false })
      if (playing && next.reason === 'load') stops++
      state = next
    }
    return { stops, share: played / count }
  }

  it('does not stop and start in a loop when the rest plus the video passes the upper mark (30 min: at most one stop, or half of it played)', () => {
    for (const [rest, cost] of [[70, 32], [70, 40], [95, 32], [95, 40]] as const) {
      const { stops, share } = simulate(rest, cost, 120)
      expect(stops <= 1 || share >= 0.5, `rest ${rest} + video ${cost}: ${stops} stops, ${Math.round(share * 100)} % played`).toBe(true)
    }
  })

  it('still stops for a real overload after such a release: the processor far above what it was at rest', () => {
    const steady = { ...calm, cpu: 70 }
    const released = run([...Array(LOAD_PAUSE_READINGS).fill(busy), ...Array(LOAD_EASED_READINGS).fill(steady)])
    expect(released.reason).toBeNull()
    const overload = { ...calm, cpu: 250 }
    expect(run(Array(LOAD_PAUSE_READINGS - 1).fill(overload), released).reason).toBeNull()
    expect(run(Array(LOAD_PAUSE_READINGS).fill(overload), released).reason).toBe('load')
  })

  it('goes back to the plain rules once the processor is calm again', () => {
    const released = run([...Array(LOAD_PAUSE_READINGS).fill(busy), ...Array(LOAD_EASED_READINGS).fill({ ...calm, cpu: 70 })])
    const calmed = run([calm], released)
    expect(run(Array(LOAD_PAUSE_READINGS).fill(busy), calmed).reason).toBe('load')
  })
})

describe('what holds the video still', () => {
  it('is a call or a load, and the battery saver only while its still picture is wanted', () => {
    expect(videoHeldStill({})).toBe(false)
    expect(saverHoldsStill({ batterySaverOn: true }, true)).toBe(true)
    expect(saverHoldsStill({ batterySaverOn: true }, false)).toBe(false)
    expect(saverHoldsStill({ energySaving: true }, true)).toBe(true)
    expect(saverHoldsStill({ energySaving: true }, false)).toBe(false)
    expect(saverHoldsStill({}, true)).toBe(false)
    expect(videoHeldStill({ videoLoadPause: 'capture' })).toBe(true)
    expect(videoHeldStill({ videoLoadPause: 'load' })).toBe(true)
  })
})
