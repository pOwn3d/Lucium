// The version of the application Squirrel unpacked, read from the newest update folder (stand-ins, no real update).

import { describe, expect, it, vi } from 'vitest'
import { stagedVersion, type StagedReadDeps } from './squirrel-staging'

const deps = (over: Partial<StagedReadDeps> = {}): StagedReadDeps => ({
  bundleId: 'app.lucium.browser',
  cachesDir: '/caches',
  list: async (dir) => (dir.endsWith('.ShipIt') ? ['ShipItState.plist', 'update.old', 'update.new'] : ['Lucium.app']),
  modified: async (path) => (path.endsWith('new') ? 2 : 1),
  versionOf: async (app) => (app.includes('update.new') ? '1.2.0\n' : '1.0.0'),
  log: () => {},
  ...over
})

describe('the version Squirrel staged', () => {
  it('is that of the application of the newest update folder', async () => {
    expect(await stagedVersion(deps())).toBe('1.2.0')
  })

  it('is null, and said, when it cannot be read', async () => {
    const log = vi.fn()
    expect(await stagedVersion(deps({ list: async () => [], log }))).toBeNull()
    expect(log).toHaveBeenCalled()
  })
})
