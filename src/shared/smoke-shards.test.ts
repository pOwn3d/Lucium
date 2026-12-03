import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { CHAIN } from '../main/smoke-suites'
import { gateShards, readShardStarts, shardsOf, skipOfShard } from './smoke-shards'

const here = (relative: string): string => fileURLToPath(new URL(`../../${relative}`, import.meta.url))
const json = (relative: string): unknown => JSON.parse(readFileSync(here(relative), 'utf8'))
const chain = CHAIN.map((suite) => suite.name)
const starts = readShardStarts(json('compat/smoke-shards.json'), chain, 'compat/smoke-shards.json')
const limits = json('compat/runner-limits.json') as Record<string, string>

const engine = { name: 'electron', version: '45.2.1', chromium: '1' }
const passed = { code: 0, checks: [{ name: 'a check', ok: true }] }
const reportOf = (names: readonly string[]): { engine: typeof engine; suites: Record<string, unknown> } => ({ engine, suites: Object.fromEntries(names.map((name) => [name, passed])) })
const planned = (): string[][] => shardsOf(chain, starts).map((block) => block.filter((name) => !Object.hasOwn(limits, name)))

describe('the blocks of the engine chain', () => {
  it('hold every suite of the chain once, in the order of the table', () => {
    expect(shardsOf(chain, starts).flat()).toEqual(chain)
    expect(shardsOf(chain, starts).every((block) => block.length > 0)).toBe(true)
  })

  it('leave out of a machine the limits of the runner and the suites of the others, and nothing of its own', () => {
    for (let machine = 1; machine <= starts.length; machine++) {
      const skip = skipOfShard(chain, starts, limits, machine)
      expect(chain.filter((name) => !skip.includes(name))).toEqual(planned()[machine - 1])
      for (const name of Object.keys(limits)) expect(skip).toContain(name)
    }
    expect(() => skipOfShard(chain, starts, limits, starts.length + 1)).toThrow(/no machine/)
    expect(() => skipOfShard(chain, starts, limits, 0)).toThrow(/no machine/)
  })

  it('refuses a list that would leave a suite on no machine', () => {
    const c = ['a', 'b', 'c']
    expect(() => readShardStarts(['b'], c, 'f')).toThrow(/would run nowhere/)
    expect(() => readShardStarts(['a', 'z'], c, 'f')).toThrow(/not a suite of the chain/)
    expect(() => readShardStarts(['a', 'c', 'b'], c, 'f')).toThrow(/out of the order/)
    expect(() => readShardStarts(['a', 'a'], c, 'f')).toThrow(/out of the order/)
    expect(() => readShardStarts([], c, 'f')).toThrow(/expected/)
  })
})

describe('the gate of the machines', () => {
  const run = (reports: unknown[]): ReturnType<typeof gateShards> => gateShards({ chain, starts, limits, reports })
  const complete = (): ReturnType<typeof reportOf>[] => planned().map((names) => reportOf(names))

  it('puts the reports back into one, in the order of the chain, with the facts of each', () => {
    const reports = complete().map((report, index) => ({ ...report, ...(index === 0 ? { apiProbe: { present: 1 } } : {}), ...(index === 2 ? { extensionNetworkRules: { a: 'applied' }, apiProbe: null } : {}) }))
    const { problems, merged } = run(reports)
    expect(problems).toEqual([])
    expect(Object.keys(merged['suites'] as object)).toEqual(planned().flat())
    expect(merged).toMatchObject({ engine, apiProbe: { present: 1 }, extensionNetworkRules: { a: 'applied' } })
    expect(merged['stopped']).toBeUndefined()
  })

  it('says each suite that did not run, and marks the merged report as incomplete', () => {
    const reports = complete()
    const gone = planned()[1]?.[0] as string
    delete reports[1]?.suites[gone]
    const { problems, merged } = run(reports)
    expect(problems).toEqual([`machine 2: the suite "${gone}" did not run`])
    expect(merged['stopped']).toBeDefined()
  })

  it('refuses a machine without a report, a chain that was stopped, a suite of another machine and another engine', () => {
    const [one, two, three] = complete()
    expect(run([one, null, three]).problems.join()).toMatch(/machine 2: no report/)
    expect(run([one, two]).problems.join()).toMatch(/machine 3: no report/)
    expect(run([{ ...one, stopped: 'the Mac slept' }, two, three]).problems).toEqual(['machine 1: the chain did not run to its end: the Mac slept'])
    expect(run([one, { ...two, suites: { ...two?.suites, [chain[0] as string]: passed } }, three]).problems.join()).toMatch(/is not one of its suites/)
    expect(run([one, { ...two, engine: { ...engine, version: '46.0.0' } }, three]).problems.join()).toMatch(/another engine/)
  })
})

describe('scripts/smoke-shards.mjs', () => {
  let folder = ''
  afterEach(() => {
    if (folder) rmSync(folder, { recursive: true, force: true })
  })
  const script = (...args: string[]): { status: number | null; stdout: string; stderr: string } =>
    spawnSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', here('scripts/smoke-shards.mjs'), ...args], { encoding: 'utf8' })
  const commit = 'a'.repeat(40)
  const machines = (edit: (reports: ReturnType<typeof reportOf>[]) => void, again?: { machine: number; suite: string; report: unknown }): { status: number | null; stdout: string; summary: Record<string, unknown> } => {
    folder = mkdtempSync(join(tmpdir(), 'shards-'))
    const reports = planned().map((names) => reportOf(names))
    edit(reports)
    reports.forEach((report, index) => {
      const own = join(folder, 'in', `engine-shard-${index + 1}`)
      mkdirSync(own, { recursive: true })
      writeFileSync(join(own, 'report.json'), JSON.stringify(report))
      writeFileSync(join(own, 'engine.log'), `log ${index + 1}\n`)
      if (again?.machine === index + 1) writeFileSync(join(own, `again-${again.suite}.json`), JSON.stringify(again.report))
    })
    const out = join(folder, 'out')
    const done = script('--gate', join(folder, 'in'), '--out', out, '--commit', commit)
    return { status: done.status, stdout: done.stdout, summary: JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8')) as Record<string, unknown> }
  }
  const failed = { code: 1, checks: [{ name: 'a check', ok: false }] }

  it('gives the skip list of a machine from the table of the suites', () => {
    const done = script('--skip', '2')
    expect(done.status, done.stderr).toBe(0)
    expect(done.stdout.trim().split(',')).toEqual(skipOfShard(chain, starts, limits, 2))
    expect(script('--skip', '9').status).toBe(2)
  })

  it('passes a complete chain and writes its summary', () => {
    const { status, summary } = machines(() => {})
    expect(status).toBe(0)
    expect(summary).toMatchObject({ commit, machines: starts.length, suites: planned().flat().length, problems: [], unexpected: [], passedAlone: [], notRun: Object.keys(limits) })
  })

  it('fails when a suite did not run, or failed twice; says the one that passed only alone', () => {
    const suite = planned()[1]?.[0] as string
    expect(machines((reports) => delete reports[1]?.suites[suite]).status).toBe(1)
    rmSync(folder, { recursive: true, force: true })
    const twice = machines((reports) => Object.assign(reports[1]?.suites ?? {}, { [suite]: failed }))
    expect(twice.status).toBe(1)
    expect(twice.summary['unexpected']).toEqual([suite])
    rmSync(folder, { recursive: true, force: true })
    const alone = machines((reports) => Object.assign(reports[1]?.suites ?? {}, { [suite]: failed }), { machine: 2, suite, report: reportOf([suite]) })
    expect(alone.status).toBe(0)
    expect(alone.summary['passedAlone']).toEqual([suite])
  })

  // The message is asserted, not the code alone: Node ends with a code of its own when a script crashes.
  it('refuses to gate without the commit, to guess what was asked, and an option it does not know', () => {
    for (const [args, message] of [
      [['--gate', tmpdir()], 'smoke-shards: --gate needs --commit'],
      [[], 'smoke-shards: --skip <n> or --gate <folder>'],
      [['--nope'], "smoke-shards: Unknown option '--nope'"]
    ] as const) {
      const done = script(...args)
      expect(done.status, done.stderr).toBe(2)
      expect(done.stderr).toContain(message)
    }
  })
})
