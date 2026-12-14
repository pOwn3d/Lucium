#!/usr/bin/env node
// The engine chain of the Smoke (macOS) workflow on several machines (src/shared/smoke-shards.ts, compat/smoke-shards.json). Nothing here opens a window.
//
//   node scripts/smoke-shards.mjs --skip <n>        the value of LUCIUM_SMOKE_SKIP of the machine <n> (1 for the first): the limits of the runner and the
//                                                   suites of the chain that run on another machine
//   node scripts/smoke-shards.mjs --gate <folder>   reads what the machines left (<folder>/engine-shard-<n>/), writes into out-engine/ (--out) one report,
//                                                   one log, the runs alone and summary.json (--commit <sha>)
//
// Exit code: 0, or 1 when --gate finds a suite that did not run or one that failed and is not excused, 2 when something cannot be read.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

// Node's own TypeScript reads the table of the suites and the two modules; it says once that their module type is not declared.
process.removeAllListeners('warning')
process.on('warning', (warning) => {
  if (/** @type {NodeJS.ErrnoException} */ (warning).code !== 'MODULE_TYPELESS_PACKAGE_JSON') console.error(`${warning.name}: ${warning.message}`)
})
const { gateShards, readShardPlan, skipOfShard } = await import('../src/shared/smoke-shards.ts')
const { judgeRun, readRunnerLimits } = await import('../src/shared/runner-limits.ts')
const { readReport } = await import('../src/shared/compat-report.ts')
// The table loads a suite by import() only when it runs, so nothing of Electron is loaded here. Named through a variable: the type check of scripts/ would otherwise pull every suite in.
const tableModule = '../src/main/smoke-suites.ts'
const { CHAIN } = await import(tableModule)

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** @type {(message: string) => never} */
const stop = (message) => {
  console.error(`smoke-shards: ${message}`)
  process.exit(2)
}

let args
let limits
let plan
const chain = CHAIN.map((suite) => suite.name)
try {
  args = parseArgs({ options: { skip: { type: 'string' }, gate: { type: 'string' }, out: { type: 'string' }, commit: { type: 'string' } } }).values
  limits = readRunnerLimits(JSON.parse(readFileSync(join(root, 'compat', 'runner-limits.json'), 'utf8')), 'compat/runner-limits.json')
  plan = readShardPlan(JSON.parse(readFileSync(join(root, 'compat', 'smoke-shards.json'), 'utf8')), chain, 'compat/smoke-shards.json')
  if (args.skip !== undefined) {
    console.log(skipOfShard(chain, plan, limits, Number(args.skip)).join(','))
    process.exit(0)
  }
} catch (error) {
  stop(error.message)
}
if (args.gate === undefined) stop('--skip <n> or --gate <folder>')
if (!/^[0-9a-f]{40}$/.test(args.commit ?? '')) stop('--gate needs --commit <the 40 hexadecimal digits of the commit of the run>')

const from = resolve(args.gate)
const out = resolve(args.out ?? join(root, 'out-engine'))
mkdirSync(out, { recursive: true })

const readJson = (file) => {
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    console.error(`smoke-shards: ${file} cannot be read: ${error.message}`)
    return null
  }
}

const logs = []
const again = {}
const reports = plan.starts.map((_, index) => {
  const folder = join(from, `engine-shard-${index + 1}`)
  if (!existsSync(folder)) return null
  for (const file of readdirSync(folder)) {
    if (!/^again-.+\.(json|log)$/.test(file)) continue
    copyFileSync(join(folder, file), join(out, file))
    const suite = /^again-(.+)\.json$/.exec(file)?.[1]
    if (suite === undefined) continue
    try {
      again[suite] = readReport(readJson(join(folder, file)), file)
    } catch (error) {
      console.error(`smoke-shards: ${file} cannot be read (${error.message}): the suite is not counted as having passed alone`)
    }
  }
  const log = join(folder, 'engine.log')
  if (existsSync(log)) logs.push(`##### machine ${index + 1}\n${readFileSync(log, 'utf8')}`)
  return readJson(join(folder, 'report.json'))
})

const gate = gateShards({ chain, plan, limits, reports })
writeFileSync(join(out, 'report.json'), `${JSON.stringify(gate.merged, null, 2)}\n`)
writeFileSync(join(out, 'engine.log'), logs.join('\n'))

/** @type {import('../src/shared/runner-limits.ts').RunVerdict} */
let verdict = { unexpected: [], flaky: [], tolerated: [], stale: [], notRun: [] }
let suites = 0
let checks = 0
try {
  const report = readReport(gate.merged, 'the merged report')
  verdict = judgeRun(report, limits, again)
  suites = Object.keys(report.suites).length
  checks = Object.values(report.suites).reduce((total, suite) => total + suite.checks.length, 0)
} catch (error) {
  gate.problems.push(`the merged report cannot be read: ${error.message}`)
}

const summary = { commit: args.commit, machines: plan.starts.length, suites, checks, problems: gate.problems, unexpected: verdict.unexpected, passedAlone: verdict.flaky, notRun: Object.keys(limits) }
writeFileSync(join(out, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`)

console.log(`smoke-shards: ${plan.starts.length} machines, ${suites} suites of the chain, ${checks} checks`)
if (verdict.flaky.length > 0) console.log(`passed only when run again alone: ${verdict.flaky.join(', ')}`)
console.log(`not run on a runner (compat/runner-limits.json): ${Object.keys(limits).join(', ') || 'none'}`)
for (const problem of gate.problems) console.log(`MISSING: ${problem}`)
for (const suite of verdict.unexpected) console.log(`FAILED: ${suite}`)
process.exit(gate.problems.length === 0 && verdict.unexpected.length === 0 ? 0 : 1)
