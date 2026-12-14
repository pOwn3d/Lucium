// Measures the real application inside the test virtual machine (Tart, started with --no-graphics --no-audio: no window on the Mac).
//   node scripts/bench-rust/vm/run-vm.mjs <seed|startup|navigate> [--n 11]
// Needs VM_SSH (user@address), VM_KEY (private key file), VM_KNOWN_HOSTS and VM_FOLDER: a folder of the machine holding the built
// application (package.json, out/, resources/, node_modules), probe.cjs and data/ (state.json, history.json). See ../README.md.
// The load guard of the bench applies to the Mac: a run during which its load passes 8 is thrown away and taken again.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { fileURLToPath } from 'node:url'
import { quietSample } from '../lib/quiet.mjs'

const need = (name) => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set (../README.md)`)
  return value
}
const [target, key, knownHosts, folder] = ['VM_SSH', 'VM_KEY', 'VM_KNOWN_HOSTS', 'VM_FOLDER'].map(need)
const mode = process.argv[2]
if (!['seed', 'startup', 'navigate'].includes(mode)) throw new Error('usage: run-vm.mjs <seed|startup|navigate> [--n 11]')
const at = process.argv.indexOf('--n')
const n = mode === 'seed' ? 1 : Number(at < 0 ? 11 : process.argv[at + 1])
const URLS = ['https://www.wikipedia.org/', 'https://www.lemonde.fr/', 'https://www.theguardian.com/', 'https://github.com/electron/electron', 'https://developer.mozilla.org/', 'https://www.allocine.fr/', 'https://www.leboncoin.fr/', 'https://edition.cnn.com/']

const ssh = (command) => execFileSync('ssh', ['-i', key, '-o', `UserKnownHostsFile=${knownHosts}`, '-o', 'BatchMode=yes', target, command], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// `seed` fills the folder `seed` (the application fetches its filter lists), then puts the data in it. Every other run starts from a copy.
const profile = mode === 'seed' ? 'seed' : 'run'
const prepare = mode === 'seed' ? 'mkdir -p seed' : 'rsync -a --delete seed/ run/'
const command = `cd ${folder} && ${prepare} && PROBE_MODE=${mode} PROBE_OUT=$PWD/report.json PROBE_URLS='${URLS.join(' ')}' node_modules/electron/dist/Electron.app/Contents/MacOS/Electron -r $PWD/probe.cjs . --user-data-dir=$PWD/${profile} > ${mode}.log 2>&1; if test -s report.json; then cat report.json && mv report.json last-report.json; else tail -30 ${mode}.log >&2; exit 1; fi`

// The virtual machine has its own work (it has just started, its system scans files): a run waits until its load is under its cores.
function guestQuiet() {
  for (let waited = 0; ; waited += 10_000) {
    const [load, cores] = ssh('sysctl -n vm.loadavg hw.ncpu').replace(/[{}]/g, '').trim().split(/\s+/).filter((_, i) => i === 0 || i === 3).map(Number)
    if (load < cores) return load
    if (waited >= 20 * 60_000) throw new Error('the virtual machine stayed loaded for 20 minutes: nothing measured')
    sleep(10_000)
  }
}

const runs = []
const loads = []
let discarded = 0
for (let i = 0; i < n; i++) {
  const sample = quietSample(() => ({ guest: mode === 'seed' ? null : guestQuiet(), report: JSON.parse(ssh(command)) }), { max: 8, load: () => loadavg()[0], pause: sleep })
  loads.push(sample.load)
  discarded += sample.discarded
  runs.push({ guestLoadBefore: sample.value.guest, ...sample.value.report })
  console.log(`${mode} ${i + 1}/${n}: shown ${sample.value.report.marks.shown} ms, host load ${sample.load.toFixed(1)}`)
}
if (mode === 'seed') {
  ssh(`cd ${folder} && cp data/state.json data/history.json seed/ && find seed -maxdepth 2 -type f | head -40`)
}
const out = fileURLToPath(new URL('../resultats/', import.meta.url))
mkdirSync(out, { recursive: true })
writeFileSync(`${out}vm-${mode}.json`, `${JSON.stringify({ date: new Date().toISOString(), n, hostLoad: { min: Math.min(...loads), max: Math.max(...loads), discarded }, runs }, null, 1)}\n`)
