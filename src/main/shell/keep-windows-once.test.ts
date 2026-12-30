// Lucium › « Quitter et garder les fenêtres » (⌥⌘Q, keep-windows-once.ts): a wish written before the quit, read once at the next launch. Design answers of 15 December (SPEC § 23, 14).

import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { FIXED_SHORTCUTS, KEEP_WINDOWS_SHORTCUT } from '@shared/keybindings'
import { keepWindowsAsked, markKeepWindows, takeKeepWindows } from './keep-windows-once'

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
const fresh = (): string => join(mkdtempSync(join(tmpdir(), 'lucium-keep-')), 'keep-windows.once')

describe('the wish to keep the windows for one launch', () => {
  it('is written before the quit, seen by the quit that saves the windows, and read once by the next launch', () => {
    const path = fresh()
    expect(keepWindowsAsked(path)).toBe(false)
    expect(takeKeepWindows(path)).toBe(false)
    expect(markKeepWindows(path)).toBe(true)
    expect(keepWindowsAsked(path)).toBe(true)
    expect(takeKeepWindows(path)).toBe(true)
    // Gone: the launch after that one restores nothing the setting does not say.
    expect(existsSync(path)).toBe(false)
    expect(takeKeepWindows(path)).toBe(false)
  })
  it('says so, and writes nothing, when the marker cannot be written', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(markKeepWindows(join(fresh(), 'inside-a-file', 'x'))).toBe(false)
    expect(error).toHaveBeenCalledWith(expect.stringContaining('the windows will not be kept'), expect.anything())
    error.mockRestore()
  })
})

describe('Lucium › Quitter et garder les fenêtres', () => {
  it('has its three names and its fixed key, ⌥⌘Q, held by no other entry', () => {
    const names = { fr: 'Quitter et garder les fenêtres', en: 'Quit and Keep Windows', es: 'Salir y conservar las ventanas' } as const
    for (const [language, name] of Object.entries(names)) {
      setLanguage(language as 'fr' | 'en' | 'es')
      expect(FIXED_SHORTCUTS.find((fixed) => fixed.accelerator === KEEP_WINDOWS_SHORTCUT)?.label).toBe(name)
    }
    setLanguage('fr')
    expect(KEEP_WINDOWS_SHORTCUT).toBe('CmdOrCtrl+Alt+Q')
    expect(FIXED_SHORTCUTS.filter((fixed) => fixed.accelerator === KEEP_WINDOWS_SHORTCUT)).toHaveLength(1)
  })
  it('writes the wish, then quits; a wish that cannot be written is told and Lucium stays open', () => {
    const wiring = read('./app-menu-wiring.ts')
    expect(wiring).toMatch(/if \(!markKeepWindows\(join\(app\.getPath\('userData'\), KEEP_WINDOWS_MARKER\)\)\) return target\.browser\.showToast\(t\('menu\.garder-les-fenetres-impossible'\)\)\n\s+app\.quit\(\)/)
  })
  it('is read before the windows are restored, and saves them at the quit even with the setting off', () => {
    const index = read('../index.ts')
    expect(index).toContain('const keptByQuit = !smoke && takeKeepWindows(keepWindowsMarker)')
    expect(index).toContain('const restoreWindows = !smoke && (sharedStore.get().settings.restoreWindows || keptByQuit)')
    expect(index).toContain('if (sharedStore.get().settings.restoreWindows || keepWindowsAsked(keepWindowsMarker)) sessionWriter.flush()')
  })
})

describe('the entries that moved between the menus (nothing lost)', () => {
  const app = read('./menu-bar-app.ts')
  const lucium = app.slice(app.indexOf('export function luciumMenu'), app.indexOf('export function extensionsMenu'))
  const help = app.slice(app.indexOf('export function helpMenu'))
  it('Lucium holds what is about the application: the privacy policy, the share (tied to the system sheet) and the two quits', () => {
    expect(lucium).toContain("label: t('menu.politique-de-confidentialite'), click: actions.showPrivacyPolicy }")
    expect(lucium).toMatch(/platform\.facts\.shareSheet \? \[\{[^\]]*label: t\('menu\.partager-lucium'\)/)
    expect(lucium).toContain("t('menu.quitter-lucium')")
    expect(lucium).toContain("t('menu.quitter-et-garder-les-fenetres'), accelerator: keepWindowsShortcut(platform.id), click: actions.quitKeepingWindows")
  })
  it('the bookmarks go out by Fichier, and Aide no longer has the share nor the policy', () => {
    expect(read('./menu-bar-file.ts')).toContain("t('menu.exporter-les-signets-html')")
    for (const key of ['menu.exporter-les-signets-html', 'menu.partager-lucium', 'menu.politique-de-confidentialite']) expect(help, key).not.toContain(key)
  })
})
