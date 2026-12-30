import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { baselineName } from './compat-report'

const root = new URL('../../', import.meta.url)

/** What is wrong with a pinned engine, or null: every pinned Electron needs the reference of that exact version. */
function missingBaseline(version: string, files: readonly string[]): string | null {
  if (files.includes(baselineName(version))) return null
  return `Electron ${version} is pinned in package.json but compat/${baselineName(version)} does not exist: run the engine checks on that version, then pnpm compat:baseline`
}

describe('the pinned Electron', () => {
  it('has the engine reference of its exact version', () => {
    const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as { devDependencies: { electron: string } }
    expect(missingBaseline(manifest.devDependencies.electron, readdirSync(new URL('compat/', root)))).toBeNull()
  })

  it('names the version and the command when the reference is missing', () => {
    const message = missingBaseline('45.6.1', ['baseline-electron-45.5.0.json'])
    expect(message).toContain('45.6.1')
    expect(message).toContain('pnpm compat:baseline')
  })
})
