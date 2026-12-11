// Do the most installed extensions start? Downloads those of extensions.json from the Chrome Web Store (fetch.mjs, into a new folder outside
// the repository), loads each one alone in an engine with no account, and fails unless each of them has a background that stays up.
//   node scripts/extension-audit/startup.mjs --engine=lucium [--out=startup.json]   (opens windows; `electron-vite build` first)
//   node scripts/extension-audit/startup.mjs --engine=chrome --chrome=<binary>      (headless)
// `--only=<id,id>` limits the run.

import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { attach, launch, options, sleep, targets } from './engines.mjs'
import { answeredAs, problems, staysUp } from './startup-verdict.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const args = options(process.argv.slice(2))
if (!args.engine) throw new Error('--engine=chrome|lucium is needed')
const only = args.only?.split(',')
const wanted = JSON.parse(readFileSync(join(HERE, 'extensions.json'), 'utf8')).filter((e) => !only || only.includes(e.id))

const from = mkdtempSync(join(tmpdir(), 'extension-startup-'))
const fetched = spawnSync(process.execPath, [join(HERE, 'fetch.mjs'), `--into=${from}`, ...(args.only ? [`--only=${args.only}`] : [])], { stdio: 'inherit' })
if (fetched.status !== 0 || !existsSync(join(from, 'index.json'))) throw new Error('the extensions were not downloaded')
const downloaded = JSON.parse(readFileSync(join(from, 'index.json'), 'utf8'))

async function start(entry) {
  const mine = `chrome-extension://${entry.id}/`
  const running = await launch({ engine: args.engine, extensions: [join(from, entry.id)], chromeBinary: args.chrome, appDir: args.app, electronBinary: args.electron })
  try {
    const look = async () => {
      const background = (await targets(running.port)).find((t) => ['service_worker', 'background_page'].includes(t.type) && t.url.startsWith(mine))
      if (!background) return false
      let worker
      try {
        worker = await attach(background)
        return answeredAs(await worker.evaluate('chrome.runtime.id'), entry.id)
      } catch (error) {
        console.warn(`[startup] ${entry.name}: its background went away: ${error.message}`)
        return false
      } finally {
        worker?.close()
      }
    }
    return { started: await staysUp(look, { sleep }) }
  } finally {
    await running.close()
  }
}

const results = {}
for (const entry of downloaded.filter((one) => !one.failed)) {
  // A second try alone: a large extension was once seen not to start in time, and to start on the next run.
  for (let attempt = 1; attempt <= 2 && !results[entry.id]?.started; attempt++) {
    try {
      results[entry.id] = await start(entry)
    } catch (error) {
      results[entry.id] = { started: false, error: error.message }
    }
    console.log(`[startup] ${entry.name} ${entry.version}, try ${attempt}: ${results[entry.id].started ? 'started' : 'did NOT start'}`)
  }
}

const found = problems(wanted, downloaded, results)
if (args.out) writeFileSync(args.out, JSON.stringify({ downloaded: downloaded.map(({ id, name, version, failed }) => ({ id, name, version, failed })), results, problems: found }, null, 1))
for (const line of found) console.error(`[startup] ${line}`)
console.log(`[startup] ${wanted.length} extensions, ${found.length} problem(s)`)
if (found.length > 0) process.exitCode = 1
