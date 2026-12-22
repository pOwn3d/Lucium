// When the video behind a space stops by itself (the function `video-load-pause`): a call is on (a page was given the camera, the microphone or the
// screen) or the Mac is struggling (the processors of the browser together keep a core busy, or macOS says memory is short). A video that is decoded
// and composed all the time costs the graphic process a good share of a core: a call or a loaded machine has better use of it. Pure: the main process
// reads the facts at its own beat (shell/video-load-guard.ts), the sidebar holds the video still while the snapshot carries a reason.

/** Why the video is held still: a call, or a loaded machine. A call comes first when both hold. */
export type VideoPauseReason = 'capture' | 'load'

/** Whether saving energy replaces the video by its still picture: Lucium's battery saver is on or macOS saves energy, and the setting allows it. */
export function saverHoldsStill(flags: { batterySaverOn?: true; energySaving?: true }, saverStillVideo: boolean): boolean {
  return (flags.batterySaverOn === true || flags.energySaving === true) && saverStillVideo
}

/** Whether a call or a load holds the video behind the spaces still by itself (what the snapshot says); its controls stay. */
export function videoHeldStill(flags: { videoLoadPause?: VideoPauseReason }): boolean {
  return flags.videoLoadPause !== undefined
}

/** From this processor (in % of one core, every process of the browser together) the machine counts as loaded… */
export const LOAD_PAUSE_CPU = 100
/** …and counts as relieved again below this: a gap, so that the video does not start and stop at each reading. */
export const LOAD_RESUME_CPU = 50
/** The load must be seen on this many readings in a row before the video stops: a burst (a page that loads) does not stop it. */
export const LOAD_PAUSE_READINGS = 4
/**
 * A held video lets go also when the processor stays under the upper mark (LOAD_PAUSE_CPU) for this many readings in a row, even if it never goes down to the
 * lower one: a browser with many tabs rests above 50 % of a core, and the lower mark alone would hold the video for good. Twice the readings that stop it
 * (2 minutes), so that a video that costs its core back does not start and stop in a loop.
 */
export const LOAD_EASED_READINGS = 8
/**
 * What the video itself is assumed to cost at most, in % of one core. After a release by the steady stretch the machine is known to rest at some level
 * (below the upper mark) without the video: a reading that only goes above the upper mark by what the video adds is the video's own load, and does not
 * stop it again (else it would play 1 minute and stop 2, in a loop). A reading further above than this is a real load. Not measured on a Mac: adjust.
 */
export const LOAD_VIDEO_COST_MAX = 50
/** How often the guard reads the facts, in ms. */
export const LOAD_READING_MS = 15_000

/** What the guard remembers between two readings. */
export interface VideoPauseState {
  reason: VideoPauseReason | null
  /** The readings in a row that showed a load, while the video still plays. */
  loaded: number
  /** The readings in a row under the upper mark, while the video is held for the load. */
  eased: number
  /** The most the processor read during the steady stretch that let the video go (without the video): 0 when the video was not let go that way. */
  rest: number
}

export const INITIAL_VIDEO_PAUSE: VideoPauseState = { reason: null, loaded: 0, eased: 0, rest: 0 }

/** What one reading saw. `cpu` is null when it cannot be told (the first reading of a meter has no interval to average over). */
export interface VideoPauseReading {
  /** Some page of the browser was given the camera, the microphone or the screen. */
  capturing: boolean
  cpu: number | null
  /** macOS says memory is short. */
  pressure: boolean
}

/** The state after a reading. A call stops the video at once and lets it go as soon as it ends; the load stops it after several readings and lets it go once it eased (at once below the lower mark, or after a steady stretch under the upper one). */
export function nextVideoPause(state: VideoPauseState, reading: VideoPauseReading): VideoPauseState {
  if (reading.capturing) return { reason: 'capture', loaded: 0, eased: 0, rest: 0 }
  const cpu = reading.cpu !== null && Number.isFinite(reading.cpu) ? reading.cpu : null
  if (state.reason === 'load') {
    // A reading without a figure keeps what was.
    if (cpu === null) return state
    // Held for the load: memory still short, or the processor back at the upper mark, starts the wait again.
    if (reading.pressure || cpu >= LOAD_PAUSE_CPU) return { reason: 'load', loaded: 0, eased: 0, rest: 0 }
    // It lets go below the lower mark at once, or once the processor has stayed under the upper mark long enough (and remembers how high it rested).
    const eased = state.eased + 1
    const rest = Math.max(state.rest, cpu)
    if (cpu < LOAD_RESUME_CPU) return { reason: null, loaded: 0, eased: 0, rest: 0 }
    return eased >= LOAD_EASED_READINGS ? { reason: null, loaded: 0, eased: 0, rest } : { reason: 'load', loaded: 0, eased, rest }
  }
  // Playing after a steady release: what the video adds to the rest is not a load; the processor calm again ends that.
  const mark = state.rest > 0 ? Math.max(LOAD_PAUSE_CPU, state.rest + LOAD_VIDEO_COST_MAX) : LOAD_PAUSE_CPU
  const rest = cpu !== null && cpu < LOAD_RESUME_CPU ? 0 : state.rest
  const loaded = reading.pressure || (cpu !== null && cpu >= mark) ? state.loaded + 1 : cpu === null ? state.loaded : 0
  return loaded >= LOAD_PAUSE_READINGS ? { reason: 'load', loaded: 0, eased: 0, rest: 0 } : { reason: null, loaded, eased: 0, rest }
}
