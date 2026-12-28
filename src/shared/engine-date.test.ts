import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ENGINE_RELEASE, engineReleaseDate } from './engine-date'
import { securityCheck } from './security-check'
import { defaultSettings } from './model'

const line = (version: string) => securityCheck({ settings: defaultSettings(), sitePermissions: {}, extensions: [], engine: { name: 'Electron', version } }).find((r) => r.id === 'upd-version')?.text

describe('the date of the engine', () => {
  it('is the one of the Electron of package.json', () => {
    const pinned = (JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8')) as { devDependencies: { electron: string } }).devDependencies.electron
    expect(ENGINE_RELEASE.electron).toBe(pinned)
  })

  it('is said in the security check, for this engine only', () => {
    expect(line('45.5.0+wvcus')).toContain('24 novembre 2026')
    expect(engineReleaseDate('44.0.0')).toBeNull()
    expect(line('44.0.0')).not.toContain('2026')
  })
})
