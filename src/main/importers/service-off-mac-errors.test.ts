import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { setKeyPlatform } from '@shared/i18n'
import type { PlatformId } from '@shared/platform'
import { createInitialState, type Ctx } from '@shared/sidebar'
import { ImportService } from './service'

// What the import says when it cannot read, on each system. The refusal is played by the read itself, so that it does not depend on file modes
// (a Windows runner has none); the data folders are replaced by folders of a pretend home (their real shape is tested in platform/platform.test.ts).
const refused = vi.hoisted(() => ({ on: false }))
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  return {
    ...fs,
    readFileSync: ((...args: Parameters<typeof fs.readFileSync>) => {
      if (refused.on && String(args[0]).endsWith('Bookmarks')) throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
      return fs.readFileSync(...args)
    }) as typeof fs.readFileSync
  }
})
vi.mock('../platform/paths', async (original) => ({
  ...(await original<typeof import('../platform/paths')>()),
  browserDataDir: (source: { id: string }, _platform: string, env: { home: string }) => join(env.home, source.id)
}))

const home = mkdtempSync(join(tmpdir(), 'lucium-import-errors-'))
afterAll(() => rmSync(home, { recursive: true, force: true }))
afterEach(() => {
  refused.on = false
  setKeyPlatform(undefined)
})
mkdirSync(dirname(join(home, 'chrome/Default/Bookmarks')), { recursive: true })
writeFileSync(join(home, 'chrome/Default/Bookmarks'), JSON.stringify({ roots: {} }))

const service = (platform: PlatformId) => {
  setKeyPlatform(platform)
  const ctx: Ctx = { now: 1, newId: () => 'x' }
  return new ImportService({ home, platform, ctx: () => ctx, dispatch: () => undefined, state: () => createInitialState(ctx), mergeHistory: () => 0, chooseFile: async () => null })
}

describe.each(['win32', 'linux'] as const)('an import that cannot read, on %s', (platform) => {
  it('says that no profile was found, for a browser that has none', async () => {
    const report = await service(platform).run({ source: 'edge', categories: ['bookmarks'] })
    expect(report.ok).toBe(false)
    expect(report.message).toMatch(/^Aucun profil de .+ n’a été trouvé sur cet ordinateur\.$/)
  })

  it('says that the system refuses the folder, names nothing of macOS, and offers to pick the file instead of System Settings', async () => {
    refused.on = true
    const report = await service(platform).run({ source: 'chrome', categories: ['bookmarks'] })
    expect(report.ok).toBe(false)
    expect(report.message).toBe('Le système refuse l’accès à ce dossier. Vérifiez les droits d’accès au dossier, ou choisissez vous-même le fichier à importer.')
    expect(report.needsDiskAccess).toBeUndefined()
    expect(report.canPick).toBe(true)
  })
})

describe('an import macOS refuses', () => {
  it('keeps its sentence and its way to Full Disk Access', async () => {
    refused.on = true
    const report = await service('darwin').run({ source: 'chrome', categories: ['bookmarks'] })
    expect(report.message).toMatch(/^macOS protège ce dossier\./)
    expect(report.needsDiskAccess).toBe(true)
  })
})
