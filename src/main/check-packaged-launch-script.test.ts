// The check CI runs on the packaged application (scripts/check-packaged-launch.mjs), on a package written for the test: the archive header and the
// script it leaves outside. The command itself runs in Electron as Node, which no unit test starts; its wiring in ci.yml is read here.
import { createHash } from 'node:crypto'
import * as fs from 'node:fs'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
// @ts-expect-error -- a plain script of Node, without declarations
import * as script from '../../scripts/check-packaged-launch.mjs'

const check = script.packagedLaunchProblems as (app: string, load: (id: string) => unknown) => string[]
const load = (): unknown => fs
const PRELOAD = 'console.log("guard")'
const work = mkdtempSync(join(tmpdir(), 'lucium-packaged-launch-'))
afterAll(() => rmSync(work, { recursive: true, force: true }))

let made = 0
/** A .app whose archive leaves `page-guard.js` outside (none when `sealed` is false); `onDisk` is what the file holds, null for no file. */
function app(onDisk: string | null = PRELOAD, sealed = true): string {
  const root = join(work, `app-${made++}`, 'Lucium.app')
  const resources = join(root, 'Contents', 'Resources')
  const unpacked = join(resources, 'app.asar.unpacked', 'out', 'preload')
  mkdirSync(unpacked, { recursive: true })
  if (onDisk !== null) writeFileSync(join(unpacked, 'page-guard.js'), onDisk)
  const entry = { size: PRELOAD.length, unpacked: true, integrity: { algorithm: 'SHA256', hash: createHash('sha256').update(PRELOAD).digest('hex') } }
  const body = Buffer.from(JSON.stringify({ files: { out: { files: { preload: { files: sealed ? { 'page-guard.js': entry } : {} } } } } }))
  const head = Buffer.alloc(16)
  head.writeUInt32LE(4, 0)
  head.writeUInt32LE(body.length + 8, 4)
  head.writeUInt32LE(body.length + 4, 8)
  head.writeUInt32LE(body.length, 12)
  writeFileSync(join(resources, 'app.asar'), Buffer.concat([head, body]))
  return root
}

describe('the launch check of a packaged application', () => {
  it('passes a package as it was built', () => {
    expect(check(app(), load)).toEqual([])
  })

  it('refuses a preload that was changed or removed', () => {
    expect(check(app('changed'), load)).toEqual([expect.stringContaining('out/preload/page-guard.js')])
    expect(check(app(null), load)).toEqual([expect.stringContaining('out/preload/page-guard.js')])
  })

  it('refuses an archive that is missing or cannot be read, and a package with no script outside it', () => {
    const broken = app()
    writeFileSync(join(broken, 'Contents', 'Resources', 'app.asar'), 'not an archive, but longer than sixteen bytes')
    expect(check(broken, load)).toHaveLength(1)
    expect(check(join(work, 'nothing.app'), load)).toHaveLength(1)
    expect(check(app(null, false), load)).toEqual([expect.stringContaining('leaves no script outside')])
  })

  it('reads through the `original-fs` it asks for', () => {
    const asked = vi.fn(load)
    check(app(), asked)
    expect(asked).toHaveBeenCalledWith('original-fs')
  })

  it('is run by ci.yml on the packaged folder, in the Electron of the project and not in the packaged binary', () => {
    const ci = readFileSync(join(__dirname, '../../.github/workflows/ci.yml'), 'utf8')
    const built = ci.indexOf('test -d dist/mac-arm64/Lucium.app')
    const run = ci.indexOf('node_modules/electron/dist/Electron.app/Contents/MacOS/Electron scripts/check-packaged-launch.mjs dist/mac-arm64/Lucium.app')
    expect(built).toBeGreaterThan(-1)
    expect(run).toBeGreaterThan(built)
    expect(ci).toContain("ELECTRON_RUN_AS_NODE: '1'")
  })
})
