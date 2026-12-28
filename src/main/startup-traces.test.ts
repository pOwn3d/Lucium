import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fitToDisplays } from '@shared/window-session'
import { ExtensionLedger } from './engine/extension-ledger'
import { profileExtensionOrigins } from './engine/site-data'
import { appendFatal, FATAL_LOG_MAX, FATAL_LOG_NAME } from './fatal-log'
import { takePersistenceNotices } from './persistence-notices'
import { noteSkippedCopy, tellSkippedCopy } from './profile-copy-skipped'
import { createUpdatePreparation } from './shell/update-prepare'
import { tempDir } from './temp-dir'

const dir = () => tempDir('lucium-traces-')
afterEach(() => {
  vi.restoreAllMocks()
  takePersistenceNotices()
})

describe('the journal of the failures', () => {
  it('keeps the failure without any address, and only its end', () => {
    const folder = dir()
    appendFatal(folder, 'fatal Error: cannot load https://secret.example/page?q=1\n    at main')
    const written = readFileSync(join(folder, FATAL_LOG_NAME), 'utf8')
    expect(written).toContain('fatal Error')
    expect(written).not.toContain('secret.example')
    appendFatal(folder, 'x'.repeat(FATAL_LOG_MAX))
    expect(readFileSync(join(folder, FATAL_LOG_NAME), 'utf8')).toHaveLength(FATAL_LOG_MAX)
  })

  it('says it when it cannot be written', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const folder = dir()
    writeFileSync(join(folder, 'file'), '')
    appendFatal(join(folder, 'file'), 'x')
    expect(warn).toHaveBeenCalled()
  })
})

describe('a copy of the profile skipped before an update', () => {
  it('is said once by the next launch', async () => {
    const folder = dir()
    await createUpdatePreparation({
      copyOn: () => true,
      flush: async () => undefined,
      copy: async () => ({ kind: 'skipped', reason: 'no room' }),
      files: () => ({}) as never,
      takeIconOff: async () => undefined,
      log: () => undefined,
      skipped: (reason) => noteSkippedCopy(folder, reason)
    })()
    tellSkippedCopy(folder)
    tellSkippedCopy(folder)
    expect(takePersistenceNotices()).toEqual([{ kind: 'update-copy-skipped', reason: 'no room' }])
  })
})

describe('the extensions an erasure spares', () => {
  it('include those the profile knows but has not loaded', () => {
    const ledger = new ExtensionLedger(join(dir(), 'ledger.json'))
    ledger.record('work', 'off', '1')
    ledger.record('other', 'elsewhere', '1')
    ledger.rememberPath('/tmp/ext', 'off')
    const loaded = new Map([['work:on', { id: 'on' }]])
    expect(profileExtensionOrigins(loaded, 'work', ledger.idsIn('work'))).toEqual(['chrome-extension://on', 'chrome-extension://off'])
  })
})

describe('a window saved on a larger second screen', () => {
  it('keeps its size', () => {
    const displays = [{ x: 0, y: 0, width: 1400, height: 900 }, { x: 1400, y: 0, width: 2560, height: 1440 }]
    expect(fitToDisplays({ x: 1500, y: 0, width: 2400, height: 1300 }, displays)).toEqual({ x: 1500, y: 0, width: 2400, height: 1300 })
  })
})
