// The verdict script of the engine checks in CI, run on reports of its own: how many suites a second run alone may save (MAX_FLAKY_SUITES).

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { MAX_FLAKY_SUITES } from '@shared/runner-limits'

const SCRIPT = fileURLToPath(new URL('../../scripts/smoke-runner-verdict.mjs', import.meta.url))
const BASELINE = JSON.parse(readFileSync(new URL('../../compat/baseline-electron-45.5.0.json', import.meta.url), 'utf8')) as Record<string, unknown>
const dir = mkdtempSync(join(tmpdir(), 'lucium-verdict-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** A run where `count` suites fail in the chain and pass when run again alone. */
function verdict(count: number): { code: number; output: string; summary: string } {
  const folder = mkdtempSync(join(dir, 'run-'))
  const check = (ok: boolean) => ({ code: ok ? 0 : 1, checks: [{ name: 'a', ok }] })
  const names = Array.from({ length: count }, (_, i) => `suite${i}`)
  writeFileSync(join(folder, 'report.json'), JSON.stringify({ ...BASELINE, suites: Object.fromEntries(names.map((name) => [name, check(false)])) }))
  for (const name of names) writeFileSync(join(folder, `again-${name}.json`), JSON.stringify({ ...BASELINE, suites: { [name]: check(true) } }))
  writeFileSync(join(folder, 'limits.json'), '{}')
  const summary = join(folder, 'summary.md')
  writeFileSync(summary, '')
  let code = 0
  let output = ''
  try {
    output = execFileSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', SCRIPT, '--report', join(folder, 'report.json'), '--limits', join(folder, 'limits.json'), '--chain-code', '1', '--again', folder], { encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: summary } })
  } catch (error) {
    const failed = error as { status: number; stdout: string; stderr: string }
    code = failed.status
    output = failed.stdout + failed.stderr
  }
  return { code, output, summary: readFileSync(summary, 'utf8') }
}

describe('the suites a second run alone may save', () => {
  it('passes up to the bound, and says how many on the page of the run', () => {
    const run = verdict(MAX_FLAKY_SUITES)
    expect(run.output).toContain('flaky on the runner')
    expect(run.code).toBe(0)
    expect(run.summary).toContain(`Suites saved by a second run alone: ${MAX_FLAKY_SUITES}`)
  })

  it('fails beyond it', () => {
    const run = verdict(MAX_FLAKY_SUITES + 1)
    expect(run.output).toContain('more than')
    expect(run.code).toBe(1)
  })
})
