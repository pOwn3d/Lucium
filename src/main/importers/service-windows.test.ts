import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, win32 } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createInitialState, type Action, type Ctx } from '@shared/sidebar'
import { peWithVersion } from '@shared/pe-version.test-support'
import { listImportSources } from './requests'
import { ImportService } from './service'
import { windowsAppNames } from './windows-names'

// The data folders of Windows are made with backslashes (platform/paths.ts, tested there): this machine may not have them, so the folder of each
// browser is replaced by one of the pretend home. What is played here is the rest: the registry's answer, the executables, the sheet.
vi.mock('../platform/paths', async (original) => ({
  ...(await original<typeof import('../platform/paths')>()),
  browserDataDir: (source: { id: string }, _platform: string, env: { home: string }) => join(env.home, source.id)
}))

const home = mkdtempSync(join(tmpdir(), 'lucium-import-windows-'))
afterAll(() => rmSync(home, { recursive: true, force: true }))

const put = (relative: string, content: string | Buffer): void => {
  mkdirSync(dirname(join(home, relative)), { recursive: true })
  writeFileSync(join(home, relative), content)
}
put('chrome/Default/Bookmarks', JSON.stringify({ roots: { bookmark_bar: { type: 'folder', name: 'Barre', children: [{ type: 'url', name: 'Signet', url: 'https://windows.example/' }] } } }))
put('exe/chrome.exe', peWithVersion({ ProductName: 'Navigateur Test', FileDescription: 'Autre' }))

const escaped = (value: string): string => value.replace(/[\\"]/g, '\\$&')
const registry = ['Windows Registry Editor Version 5.00', '', '[HKEY_LOCAL_MACHINE\\SOFTWARE\\Clients\\StartMenuInternet\\X\\shell\\open\\command]', `@="${escaped('"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"')}"`, ''].join('\r\n')

describe('the import on Windows', () => {
  it('names a browser after its executable, in the sheet, the space and the report', async () => {
    let n = 0
    const ctx: Ctx = { now: Date.UTC(2026, 3, 2), newId: () => `i${++n}` }
    const actions: Action[] = []
    const service = new ImportService({
      home,
      platform: 'win32',
      windowsApps: (ids) => windowsAppNames(ids, { exportKey: async () => registry, local: (path) => join(home, 'exe', win32.basename(path)) }),
      ctx: () => ctx,
      dispatch: (action) => actions.push(action),
      state: () => createInitialState(ctx),
      mergeHistory: (entries) => entries.length,
      chooseFile: async () => null
    })
    const listed = await listImportSources({ service, isPrivate: false, historyProfile: 'default' })
    expect(listed.find((s) => s.id === 'chrome')?.name).toBe('Navigateur Test')
    const report = await service.run({ source: 'chrome', categories: ['bookmarks'] })
    expect(report.message).toContain('Navigateur Test')
    expect((actions[0] as Extract<Action, { type: 'import/merge' }>).spaces[0]?.name).toBe('Navigateur Test')
  })

  it('keeps the generic label, and logs, when the names cannot be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      const ctx: Ctx = { now: 1, newId: () => 'x' }
      const service = new ImportService({
        home,
        platform: 'win32',
        windowsApps: async () => {
          throw new Error('no registry')
        },
        ctx: () => ctx,
        dispatch: () => undefined,
        state: () => createInitialState(ctx),
        mergeHistory: (entries) => entries.length,
        chooseFile: async () => null
      })
      const listed = await listImportSources({ service, isPrivate: false, historyProfile: 'default' })
      expect(listed.find((s) => s.id === 'chrome')?.name).toBe('Navigateur basé sur Chromium')
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('names of the browsers'), expect.any(Error))
    } finally {
      warn.mockRestore()
    }
  })
})
