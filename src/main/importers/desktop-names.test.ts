import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onWindows } from '../windows.test-support'
import { APP_NAME_MAX } from './app-names'
import { DESKTOP_FILES, MAX_DESKTOP_FILE_BYTES, desktopAppNames } from './desktop-names'
import { IMPORT_SOURCES } from '@shared/import-sources'
import { browserDataDirs } from '../platform/paths'

const root = mkdtempSync(join(tmpdir(), 'lucium-desktop-names-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

let warn: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => warn.mockRestore())

let folders = 0
/** A new folder of entries holding these files. */
const folderWith = (files: Record<string, string>): string => {
  const folder = join(root, `entries-${++folders}`)
  mkdirSync(folder)
  for (const [file, content] of Object.entries(files)) writeFileSync(join(folder, file), content)
  return folder
}
const entry = (name: string, ...lines: string[]): string => ['[Desktop Entry]', `Name=${name}`, ...lines, ''].join('\n')
const chrome = (folder: string): string | undefined => desktopAppNames([folder], ['chrome']).get('chrome')?.display

describe('the pre-release channels and the forks', () => {
  it('are named from their entry, as the other browsers', () => {
    const files = {
      'google-chrome-beta.desktop': 'chrome-beta',
      'google-chrome-canary.desktop': 'chrome-canary',
      'brave-browser-beta.desktop': 'brave-beta',
      'brave-browser-nightly.desktop': 'brave-nightly',
      'microsoft-edge-beta.desktop': 'edge-beta',
      'microsoft-edge-dev.desktop': 'edge-dev',
      'microsoft-edge-canary.desktop': 'edge-canary',
      'zen.desktop': 'zen',
      'librewolf.desktop': 'librewolf',
      'waterfox.desktop': 'waterfox',
      'floorp.desktop': 'floorp'
    }
    const folder = folderWith(Object.fromEntries(Object.entries(files).map(([file, id]) => [file, entry(`Nom ${id}`)])))
    const names = desktopAppNames([folder], Object.values(files))
    expect([...names].map(([id, name]) => [id, name.display])).toEqual(Object.values(files).map((id) => [id, `Nom ${id}`]))
  })

  // Every browser the import looks for on Linux has an entry to be named from: the channels came to the list without one.
  it('leave no source of Linux without a file name to look for', () => {
    const known = IMPORT_SOURCES.map((s) => s.id).filter((id) => browserDataDirs({ id }, 'linux', { home: '/home/u' }).length > 0)
    expect(known.length).toBeGreaterThan(10)
    const folder = folderWith({})
    expect(known.filter((id) => !(id in DESKTOP_FILES))).toEqual([])
    expect(desktopAppNames([folder], known).size).toBe(0)
  })
})

describe('desktopAppNames', () => {
  it('names a browser from its entry, in the first folder that gives a name, snap file names included', () => {
    const hidden = folderWith({ 'google-chrome.desktop': entry('Masqué', 'NoDisplay=true') })
    const first = folderWith({ 'google-chrome.desktop': entry('Premier'), 'firefox_firefox.desktop': entry('Renard') })
    const second = folderWith({ 'google-chrome.desktop': entry('Second') })
    const names = desktopAppNames([join(root, 'nowhere'), hidden, first, second], ['chrome', 'firefox', 'edge', 'safari'])
    expect([...names]).toEqual([
      ['chrome', { display: 'Premier', short: 'Premier' }],
      ['firefox', { display: 'Renard', short: 'Renard' }]
    ])
    // A file that is not there is the ordinary case: nothing is logged.
    expect(warn).not.toHaveBeenCalled()
  })

  it('gives no name without a Name, nor for a name of several lines', () => {
    expect(chrome(folderWith({ 'google-chrome.desktop': '[Desktop Entry]\nExec=x\n' }))).toBeUndefined()
    expect(chrome(folderWith({ 'google-chrome.desktop': entry('Deux\\nlignes') }))).toBeUndefined()
  })

  it('does not read a file over the bound, and says so', () => {
    const atBound = entry('Gros', '#').padEnd(MAX_DESKTOP_FILE_BYTES, 'x')
    expect(chrome(folderWith({ 'google-chrome.desktop': atBound }))).toBe('Gros')
    expect(warn).not.toHaveBeenCalled()
    expect(chrome(folderWith({ 'google-chrome.desktop': `${atBound}x` }))).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('google-chrome.desktop not read'))
  })

  it('does not read what is not a regular file, and says so', () => {
    const folder = folderWith({})
    mkdirSync(join(folder, 'google-chrome.desktop'))
    expect(chrome(folder)).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('google-chrome.desktop not read'))
  })

  // Windows has no permission bit that stops the owner from reading, and root reads anyway.
  it.skipIf(onWindows || process.getuid?.() === 0)('gives no name for a file it may not read, and logs the error with the path', () => {
    const folder = folderWith({ 'google-chrome.desktop': entry('Fermé') })
    chmodSync(join(folder, 'google-chrome.desktop'), 0o000)
    expect(chrome(folder)).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('google-chrome.desktop'), expect.objectContaining({ code: 'EACCES' }))
  })

  it('bounds the name', () => {
    expect(chrome(folderWith({ 'google-chrome.desktop': entry('y'.repeat(APP_NAME_MAX * 2)) }))).toHaveLength(APP_NAME_MAX)
  })
})
