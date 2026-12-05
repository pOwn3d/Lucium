#!/usr/bin/env node
// From a green Smoke (macOS) run to the test channel, in one command. THE MAINTAINER ALONE RUNS IT, in their terminal, on their Mac: it signs,
// notarizes, tags, pushes the tag and publishes. A coding assistant never runs it, not even with --dry-run (AGENTS.md §7).
//
//   node scripts/release-test-channel.mjs               on main, the commit of the version: checks, build, tag and publication on "test", two confirmations
//   node scripts/release-test-channel.mjs --dry-run     the checks that only read; every command that would change something is printed, not run
//   node scripts/release-test-channel.mjs --run <id>    rest on this Smoke (macOS) run of the commit, not on the last finished one
//   node scripts/release-test-channel.mjs --rebuild     build again even if dist-drm/ holds the build of this commit (never once the tag exists)
//
// What it reads on the Mac: ~/.config/lucium/release.json (names and paths, never a secret), or the environment variables of the same settings:
//   { "signIdentity": "Developer ID Application: …", "notaryProfile": "…", "keychainProfile": "/path/to/….provisionprofile", "publishSshKey": "/path/to/key" }
// The rules are in src/main/release-test.ts, with their tests. Exit code: 0 done, 1 stopped (the last line says why), 2 wrong options.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

process.removeAllListeners('warning')
process.on('warning', (warning) => {
  if (/** @type {NodeJS.ErrnoException} */ (warning).code !== 'MODULE_TYPELESS_PACKAGE_JSON') console.error(`${warning.name}: ${warning.message}`)
})
const { parseReleaseTestArgs, releaseToTest } = await import('../src/main/release-test.ts')
const gate = await import('../src/main/release-gate.ts')

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const parsed = parseReleaseTestArgs(process.argv.slice(2))
if (!parsed.ok) {
  console.error(`release-test-channel: ${parsed.problem}`)
  process.exit(2)
}
const at = (path) => resolve(root, path)
const result = await releaseToTest(parsed.options, {
  gate,
  say: (line) => console.log(line),
  run: (program, args, options) => {
    const done = spawnSync(program, args, { cwd: root, encoding: 'utf8', stdio: options?.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', env: { ...process.env, ...options?.env } })
    return { status: done.status, stdout: done.stdout ?? '', stderr: `${done.stderr ?? ''}${done.error ? `\n${done.error.message}` : ''}` }
  },
  exists: (path) => existsSync(at(path)),
  readText: (path) => readFileSync(at(path), 'utf8'),
  remove: (path) => rmSync(at(path), { recursive: true, force: true }),
  weigh: (path) => ({ sha256: createHash('sha256').update(readFileSync(at(path))).digest('hex'), size: statSync(at(path)).size }),
  archived: (archive, entry) => {
    const done = spawnSync('/usr/bin/unzip', ['-p', at(archive), entry], { maxBuffer: 1024 ** 3 })
    if (done.status !== 0) throw new Error(done.stderr?.toString().trim() || done.error?.message || `unzip ended with code ${done.status}`)
    return done.stdout
  },
  ask: async (question) => {
    const terminal = createInterface({ input: process.stdin, output: process.stdout })
    try {
      return await terminal.question(question)
    } finally {
      terminal.close()
    }
  },
  sleep: (ms) => sleep(ms),
  env: process.env,
  interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
  home: homedir()
})
if (!result.ok) {
  console.error(`\nrelease-test-channel: STOPPED: ${result.problem}`)
  process.exit(1)
}
