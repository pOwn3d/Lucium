// Runs cases of the bench with the engine of the Electron of the project (ELECTRON_RUN_AS_NODE: no window), one new process a sample,
// the variants taken in turn. A sample counts only when the load of the machine was within LOAD_MAX before and after it (lib/quiet.mjs).
//   node scripts/bench-rust/run.mjs <case>[,<case>…] [--n 11] [--sizes a,b] [--variants a,b]
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus, loadavg, totalmem } from 'node:os'
import { fileURLToPath } from 'node:url'
import { quietSample } from './lib/quiet.mjs'

// Never above 8; BENCH_LOAD_MAX can only make the guard stricter (and shows that it holds).
const LOAD_MAX = Math.min(8, Number(process.env.BENCH_LOAD_MAX ?? 8))

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`)
  return at < 0 ? fallback : args[at + 1]
}
const n = Number(option('n', '11'))
// With --no-give-up a loaded machine is waited for as long as it takes; the limit of the load stays the same.
const patience = args.includes('--no-give-up') ? Infinity : undefined
const electron = createRequire(import.meta.url)('electron')
const child = fileURLToPath(new URL('./lib/child.mjs', import.meta.url))
const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
const electronVersions = JSON.parse(execFileSync(electron, ['-p', 'JSON.stringify(process.versions)'], { env, encoding: 'utf8' }))

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const quantile = (sorted, q) => {
  const at = (sorted.length - 1) * q
  const low = Math.floor(at)
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (at - low)
}
const round = (value) => Math.round(value * 1000) / 1000

for (const name of args[0].split(',')) {
  const module = await import(new URL(`./cases/${name}.mjs`, import.meta.url).href)
  const sizes = option('sizes', null)?.split(',') ?? module.sizes
  const start = (variant, size) =>
    execFileSync(electron, ['--expose-gc', '--experimental-transform-types', '--no-warnings', child, name, variant, size], { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (module.prepare) start('__prepare', '-')
  const report = {
    case: name,
    date: new Date().toISOString(),
    n,
    machine: { cpu: cpus()[0].model, cores: cpus().length, memoryGb: Math.round(totalmem() / 2 ** 30) },
    electron: electronVersions.electron,
    v8: electronVersions.v8,
    sizes: {}
  }
  const wanted = option('variants', null)?.split(',')
  for (const size of sizes) {
    // A case may compare other variants at one size than at another.
    const variants = wanted ?? module.variantsOf?.[size] ?? module.variants
    const samples = Object.fromEntries(variants.map((v) => [v, []]))
    const loads = []
    let discarded = 0
    for (let i = 0; i < n; i++) {
      // The order turns at each round: no variant is always first, or always after the same one.
      const order = variants.map((_, k) => variants[(k + i) % variants.length])
      for (const variant of i % 2 ? order.reverse() : order) {
        const sample = quietSample(() => start(variant, size), { max: LOAD_MAX, load: () => loadavg()[0], pause: sleep, patience })
        loads.push(sample.load)
        discarded += sample.discarded
        const out = sample.value
        const line = out.split('\n').findLast((l) => l.startsWith('BENCH '))
        if (!line) throw new Error(`${name} ${variant} ${size}: no result\n${out.slice(-2000)}`)
        samples[variant].push(JSON.parse(line.slice(6)))
      }
    }
    const entry = { date: new Date().toISOString(), load: { min: round(Math.min(...loads)), max: round(Math.max(...loads)), discarded }, variants: {}, digests: {} }
    for (const variant of variants) {
      const metrics = {}
      for (const key of Object.keys(samples[variant][0].metrics)) {
        const sorted = samples[variant].map((s) => s.metrics[key]).sort((a, b) => a - b)
        metrics[key] = { median: round(quantile(sorted, 0.5)), p25: round(quantile(sorted, 0.25)), p75: round(quantile(sorted, 0.75)) }
      }
      entry.variants[variant] = { metrics, info: samples[variant][0].info }
      entry.digests[variant] = [...new Set(samples[variant].map((s) => s.digest))]
    }
    entry.identical = new Set(Object.values(entry.digests).flat()).size === 1
    report.sizes[size] = entry
    console.log(`\n${name} ${size}  (load ${entry.load.min}–${entry.load.max}, thrown away: ${discarded}, identical results: ${entry.identical})`)
    for (const variant of variants) {
      const line = Object.entries(entry.variants[variant].metrics)
        .map(([k, m]) => `${k}=${m.median} [${m.p25};${m.p75}]`)
        .join('  ')
      console.log(`  ${variant.padEnd(10)} ${line}`)
    }
    // Written after each size: a machine that stays loaded ends the run without losing what was measured.
    const folder = fileURLToPath(new URL('./resultats/', import.meta.url))
    mkdirSync(folder, { recursive: true })
    const file = `${folder}${name}.json`
    // A run limited to some sizes keeps what the file holds of the others.
    const kept = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).sizes : {}
    writeFileSync(file, `${JSON.stringify({ ...report, sizes: { ...kept, ...report.sizes } }, null, 2)}\n`)
  }
}
