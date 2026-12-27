// Refuses a release whose lists of safe browsing are old (src/main/release-gate.ts, `safeListsProblem`). scripts/build-drm-release.sh asks it.
//
//   node scripts/check-safe-lists.mjs      exit 0 the snapshot is recent, 1 it is not (said)
import { readFileSync } from 'node:fs'

process.removeAllListeners('warning')
process.on('warning', (warning) => {
  if (/** @type {NodeJS.ErrnoException} */ (warning).code !== 'MODULE_TYPELESS_PACKAGE_JSON' && warning.name !== 'ExperimentalWarning') console.error(`${warning.name}: ${warning.message}`)
})
const { safeListsProblem } = await import('../src/main/release-gate.ts')

const problem = safeListsProblem(readFileSync(new URL('../resources/safe-browsing/SOURCES.json', import.meta.url), 'utf8'), new Date())
if (problem) {
  console.error(`❌ ${problem}`)
  process.exit(1)
}
