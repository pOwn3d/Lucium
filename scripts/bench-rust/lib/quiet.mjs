// A sample counts only when the load of the machine was within the limit both when it started and when it ended: one that ends above it is
// thrown away and taken again. The load, the pause and the clock are given by the caller, so that quiet.check.mjs can play a busy machine.
export const PATIENCE_MS = 60 * 60_000
export const PAUSE_MS = 15_000

// `patience` is how long one sample may wait before the run gives up; Infinity waits for as long as it takes (run.mjs --no-give-up).
export function quietSample(take, { max, load, pause, log = console.log, patience = PATIENCE_MS }) {
  let waited = 0
  let discarded = 0
  for (;;) {
    let before = load()
    if (before > max) log(`  load ${before.toFixed(1)} > ${max}: waiting`)
    while (before > max) {
      if (waited >= patience) throw new Error('the machine stayed loaded for an hour: nothing measured')
      pause(PAUSE_MS)
      waited += PAUSE_MS
      before = load()
    }
    const value = take()
    const after = load()
    if (after <= max) return { value, load: Math.max(before, after), discarded }
    discarded++
    log(`  load ${after.toFixed(1)} > ${max} after a sample: thrown away`)
    // Without this, a machine that rises at every sample would loop for ever.
    if (waited >= patience) throw new Error('the machine stayed loaded for an hour: nothing measured')
    pause(PAUSE_MS)
    waited += PAUSE_MS
  }
}
