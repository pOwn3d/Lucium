// The load guard of the bench, played on a machine that does not exist: `node scripts/bench-rust/lib/quiet.check.mjs`.
import assert from 'node:assert/strict'
import { quietSample } from './quiet.mjs'

const machine = (loads) => {
  let at = 0
  return () => loads[Math.min(at++, loads.length - 1)]
}
const play = (loads) => {
  let taken = 0
  const result = quietSample(() => ++taken, { max: 8, load: machine(loads), pause: () => {}, log: () => {} })
  return { ...result, taken }
}

// Quiet before and after: the first sample counts, with the higher of the two readings.
assert.deepEqual(play([5, 6]), { value: 1, load: 6, discarded: 0, taken: 1 })
// Busy before: nothing is taken until the machine is quiet.
assert.deepEqual(play([11, 9, 7, 7]), { value: 1, load: 7, discarded: 0, taken: 1 })
// Quiet before, busy after: that sample is thrown away and another is taken.
assert.deepEqual(play([7, 11, 6, 6]), { value: 2, load: 6, discarded: 1, taken: 2 })
// A machine that never comes down ends in an error, not in a measure.
assert.throws(() => play([12]), /stayed loaded/)
// A machine that rises at every sample ends in an error too.
let turn = 0
assert.throws(() => quietSample(() => 0, { max: 8, load: () => (turn++ % 2 ? 12 : 5), pause: () => {}, log: () => {} }), /stayed loaded/)

// Told never to give up, it waits past the hour and still takes nothing above the limit.
const long = [...Array(1000).fill(12), 7, 7]
assert.throws(() => play(long), /stayed loaded/)
let samples = 0
const patient = quietSample(() => ++samples, { max: 8, load: machine(long), pause: () => {}, log: () => {}, patience: Infinity })
assert.deepEqual(patient, { value: 1, load: 7, discarded: 0 })

console.log('load guard: ok')
