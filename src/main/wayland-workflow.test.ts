// The text of .github/workflows/linux-wayland.yml and the guards of scripts/wayland-ci.sh. The job itself only runs on GitHub.
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SUITES } from './smoke-suites'

const here = (relative: string): string => fileURLToPath(new URL(`../../${relative}`, import.meta.url))
const workflow = readFileSync(here('.github/workflows/linux-wayland.yml'), 'utf8')
  .split('\n')
  .filter((line) => !line.trimStart().startsWith('#'))
  .join('\n')

describe('.github/workflows/linux-wayland.yml', () => {
  it('starts by hand or once a week, never on a push, a tag or a pull request', () => {
    expect(workflow).toMatch(/^on:\n {2}workflow_dispatch:\n {2}schedule:\n {4}- cron: '\d+ \d+ \* \* \d'\n\npermissions:/m)
    expect(workflow).not.toMatch(/pull_request|workflow_run|push:/)
  })

  it('reads no secret, signs nothing, publishes nothing, hides no failure and keeps the sandbox', () => {
    expect(workflow).not.toMatch(/secrets\.|GITHUB_TOKEN|GH_TOKEN|CSC_|codesign|gh release|electron-builder|contents: write/)
    expect(workflow).not.toMatch(/continue-on-error|no-sandbox|xvfb/i)
    expect(workflow).not.toMatch(/\|\|\s*(true\b|:)|set \+e/)
  })

  it('leaves no token in the checkout', () => {
    expect(workflow).toMatch(/uses: actions\/checkout@[0-9a-f]{40}.*\n +with:\n +persist-credentials: false$/m)
  })

  it('starts the compositor, checks the session, then starts Lucium on Wayland with the suite of the table, and requires its report', () => {
    const order = ['wayland-ci.sh start', 'wayland-ci.sh check', '--ozone-platform=wayland', "grep -q '^LUCIUM_SMOKE_WAYLAND '"].map((piece) => workflow.indexOf(piece))
    expect(order.every((at) => at >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(workflow).toMatch(/LUCIUM_SMOKE_ONLY: wayland$/m)
    expect(SUITES.find((suite) => suite.name === 'wayland')?.chain).toBe(false)
  })
})

describe.skipIf(process.platform === 'win32')('scripts/wayland-ci.sh', () => {
  const run = (args: string[], env: Record<string, string>) => spawnSync('bash', [here('scripts/wayland-ci.sh'), ...args], { env: { PATH: process.env['PATH'] ?? '', ...env }, encoding: 'utf8' })
  const check = (env: Record<string, string>) => run(['check'], env)

  let dir = ''
  let server: Server
  let session: Record<string, string> = {}
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'wl-'))
    server = createServer()
    await new Promise<void>((resolve) => server.listen(join(dir, 'sock'), resolve))
    session = { XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'sock', XDG_RUNTIME_DIR: dir }
  })
  afterAll(() => {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('passes with a live socket and no X server', () => {
    expect(check(session).status).toBe(0)
  })

  it('fails when an X server is there too', () => {
    const result = check({ ...session, DISPLAY: ':0' })
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('DISPLAY is set')
  })

  it('start fails, and exports nothing, when weston makes no socket', () => {
    // A weston that ends at once, and a sleep that does not wait the 30 s.
    for (const name of ['weston', 'sleep']) {
      writeFileSync(join(dir, name), '#!/bin/sh\nexit 0\n')
      chmodSync(join(dir, name), 0o755)
    }
    const exported = join(dir, 'github-env')
    writeFileSync(exported, '')
    const result = run(['start', join(dir, 'weston.log')], { PATH: `${dir}:${process.env['PATH'] ?? ''}`, GITHUB_ENV: exported, TMPDIR: dir })
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('made no Wayland socket')
    expect(readFileSync(exported, 'utf8')).toBe('')
  })

  it.each([
    ['no session', {}, 'not wayland'],
    ['no compositor', { XDG_SESSION_TYPE: 'wayland' }, 'WAYLAND_DISPLAY is not set'],
    ['a socket that is not there', { XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'gone', XDG_RUNTIME_DIR: '/nonexistent' }, 'no Wayland socket']
  ])('fails with its reason: %s', (_case, env, reason) => {
    const result = check(env)
    expect(result.status).toBe(1)
    expect(result.stdout).toContain(reason)
  })
})
