// The same key derivation as cases/floors.mjs (`kdf`) with the Node of the system, whose OpenSSL is not the BoringSSL of Electron.
// Run with that Node: `node scripts/bench-rust/kdf-system-node.mjs`. 11 new processes, the load read around each (lib/quiet.mjs).
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { scryptSync } from 'node:crypto'
import { loadavg } from 'node:os'
import { fileURLToPath } from 'node:url'
import { quietSample } from './lib/quiet.mjs'

if (process.argv[2] === 'one') {
  const start = performance.now()
  scryptSync(Buffer.from('a passphrase of the bench'), Buffer.alloc(16, 7), 64, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 })
  process.stdout.write(String(performance.now() - start))
} else {
  const self = fileURLToPath(import.meta.url)
  const samples = []
  const loads = []
  const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  for (let i = 0; i < 11; i++) {
    const { value, load } = quietSample(() => Number(execFileSync(process.execPath, [self, 'one'], { encoding: 'utf8' })), { max: 8, load: () => loadavg()[0], pause, patience: Infinity })
    samples.push(value)
    loads.push(load)
  }
  samples.sort((a, b) => a - b)
  const result = { node: process.version, openssl: process.versions.openssl, median: samples[5], p25: samples[2], p75: samples[8], loads }
  writeFileSync(new URL('./resultats/kdf-system-node.json', import.meta.url), `${JSON.stringify(result, null, 2)}\n`)
  console.log(result)
}
