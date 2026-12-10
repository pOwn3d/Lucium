// The profile data of the measures in the application: the "usual" state of the case `state` and the largest history it keeps.
//   ELECTRON_RUN_AS_NODE=1 electron --experimental-transform-types scripts/bench-rust/vm/make-data.mjs <folder>
import '../lib/loader.mjs'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const { stateOf } = await import('../cases/state.mjs')
const { visits } = await import('../cases/history.mjs')
const { persistableState } = await import('../../../src/shared/sidebar-state.ts')

const folder = process.argv[2]
if (!folder) throw new Error('usage: make-data.mjs <folder>')
writeFileSync(join(folder, 'state.json'), JSON.stringify(persistableState(await stateOf('usual'))))
writeFileSync(join(folder, 'history.json'), JSON.stringify(visits(20_000)))
