// The engine chain on several GitHub runners at once (Smoke (macOS)). The chain of src/main/smoke-suites.ts is cut into CONTIGUOUS blocks, one per
// machine, so that two suites of a block keep the order of the table. compat/smoke-shards.json names the first suite of each block and nothing else:
// a suite added to the table falls into the block where it stands, and cannot be forgotten. Once the machines are done, `gateShards` checks that
// every suite of the chain was run, on its own machine, and puts the reports back into one, in the order of the chain.
// No Electron, no Node and no value import here: scripts/smoke-shards.mjs loads this file with Node, and the unit tests read it.
import type { RunnerLimits } from './runner-limits'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Reads compat/smoke-shards.json: the first suite of each block, in the order of the chain, the first one being the first of the chain. */
export function readShardStarts(raw: unknown, chain: readonly string[], where: string): string[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.some((name) => typeof name !== 'string')) throw new Error(`${where}: a list of the first suite of each machine is expected`)
  const starts = raw as string[]
  let last = -1
  for (const [index, name] of starts.entries()) {
    const at = chain.indexOf(name)
    if (at < 0) throw new Error(`${where}: "${name}" is not a suite of the chain`)
    if (index === 0 && at !== 0) throw new Error(`${where}: the first block starts at "${name}", the chain starts at "${chain[0]}": the suites before would run nowhere`)
    if (at <= last) throw new Error(`${where}: "${name}" is out of the order of the chain`)
    last = at
  }
  return starts
}

/** The suites of each block, in the order of the chain. */
export function shardsOf(chain: readonly string[], starts: readonly string[]): string[][] {
  return starts.map((start, index) => {
    const next = starts[index + 1]
    return chain.slice(chain.indexOf(start), next === undefined ? chain.length : chain.indexOf(next))
  })
}

/** What LUCIUM_SMOKE_SKIP holds on the machine `shard` (1 for the first): the limits of the runner, and every suite of the chain of another machine. */
export function skipOfShard(chain: readonly string[], starts: readonly string[], limits: Readonly<RunnerLimits>, shard: number): string[] {
  const own = shardsOf(chain, starts)[shard - 1]
  if (own === undefined) throw new Error(`there is no machine ${shard}: compat/smoke-shards.json makes ${starts.length}`)
  return [...new Set([...Object.keys(limits), ...chain.filter((name) => !own.includes(name))])]
}

export interface ShardGate {
  /** Why the reports do not show a complete chain. Empty when they do. */
  problems: string[]
  /** One report of the whole chain, as one machine would have written it. */
  merged: Record<string, unknown>
}

/**
 * Checks the reports of the machines (`reports[0]` is the one of the first; null when it left none) against what each had to run, and merges them. A
 * suite that failed is not a problem here: the verdict of the runner (judgeRun) decides on it. A suite that did not run is one.
 */
export function gateShards(input: { chain: readonly string[]; starts: readonly string[]; limits: Readonly<RunnerLimits>; reports: ReadonlyArray<unknown> }): ShardGate {
  const { chain, starts, limits, reports } = input
  const problems: string[] = []
  const merged: Record<string, unknown> = {}
  const suites: Record<string, unknown> = {}
  let engine: Record<string, unknown> | null = null
  shardsOf(chain, starts).forEach((block, index) => {
    const machine = `machine ${index + 1}`
    const report = reports[index]
    if (!isRecord(report) || !isRecord(report['suites']) || !isRecord(report['engine'])) {
      problems.push(`${machine}: no report (${block.length} suites, from "${block[0]}", are not shown to have run)`)
      return
    }
    if (report['stopped'] !== undefined) problems.push(`${machine}: the chain did not run to its end: ${String(report['stopped'])}`)
    const planned = block.filter((name) => !Object.hasOwn(limits, name))
    for (const name of planned) {
      if (Object.hasOwn(report['suites'], name)) suites[name] = report['suites'][name]
      else problems.push(`${machine}: the suite "${name}" did not run`)
    }
    for (const name of Object.keys(report['suites'])) if (!planned.includes(name)) problems.push(`${machine}: the suite "${name}" is not one of its suites`)
    if (engine === null) engine = report['engine']
    else if (engine['version'] !== report['engine']['version'] || engine['chromium'] !== report['engine']['chromium']) problems.push(`${machine}: it ran another engine than the machines before`)
    // The facts a suite writes beside its checks, each at the top of the report (smoke-kit.ts runReportOf).
    for (const [key, value] of Object.entries(report)) if (!['engine', 'suites', 'stopped'].includes(key) && value !== null && value !== undefined) merged[key] = value
  })
  const ordered = Object.fromEntries(chain.filter((name) => Object.hasOwn(suites, name)).map((name) => [name, suites[name]]))
  return { problems, merged: { engine: engine ?? {}, ...merged, suites: ordered, ...(problems.length === 0 ? {} : { stopped: 'the reports of the machines are incomplete' }) } }
}
