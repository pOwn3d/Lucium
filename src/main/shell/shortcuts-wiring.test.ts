import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const box = vi.hoisted(() => ({ packaged: true, show: vi.fn(), focus: vi.fn() }))
vi.mock('electron', () => ({ app: { get isPackaged() { return box.packaged }, focus: box.focus }, dialog: { showMessageBox: box.show } }))

import { loadShortcutsAddon, shortcutsPorts, SHORTCUTS_ADDON } from './shortcuts-wiring'

const addon = { write: vi.fn(() => true), release: vi.fn() }
const window = {} as never
const platform = process.platform
let folder: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'lucium-shortcuts-'))
  box.packaged = true
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  Object.defineProperty(process, 'platform', { value: 'darwin' })
  Object.defineProperty(process, 'resourcesPath', { value: folder, configurable: true })
})
afterEach(() => {
  Object.defineProperty(process, 'platform', { value: platform })
  rmSync(folder, { recursive: true, force: true })
  vi.restoreAllMocks()
})

describe('the addon of the answers', () => {
  it('is absent from the sources, another system, or a build without it', () => {
    expect(loadShortcutsAddon()).toBeNull()
    writeFileSync(join(folder, SHORTCUTS_ADDON), 'not a library')
    box.packaged = false
    expect(loadShortcutsAddon()).toBeNull()
    box.packaged = true
    Object.defineProperty(process, 'platform', { value: 'linux' })
    expect(loadShortcutsAddon()).toBeNull()
    expect(console.error).not.toHaveBeenCalled()
  })

  it('says so when it cannot be loaded', () => {
    writeFileSync(join(folder, SHORTCUTS_ADDON), 'not a library')
    expect(loadShortcutsAddon()).toBeNull()
    expect(console.error).toHaveBeenCalledWith('[shortcuts] the addon could not be loaded:', expect.anything())
  })
})

describe('the box before the tabs are read', () => {
  const ask = (win: never | undefined, signal = new AbortController().signal) => shortcutsPorts(addon, () => win).confirm(3, signal)

  it('gives only on the button that is neither the default nor the way out', async () => {
    // The action is the first button, as in the other boxes; « Annuler » stays the default and the way out.
    box.show.mockResolvedValue({ response: 0 })
    expect(await ask(window)).toBe(true)
    const signal = expect.any(AbortSignal)
    expect(box.show).toHaveBeenCalledWith(window, expect.objectContaining({ defaultId: 1, cancelId: 1, signal }))
    box.show.mockResolvedValue({ response: 1 })
    expect(await ask(window)).toBe(false)
  })

  it('gives nothing without a window, which the box could not be closed over', async () => {
    expect(await ask(undefined)).toBe(false)
    expect(box.show).not.toHaveBeenCalled()
  })

  it('fails when the pasteboard refuses the answer', () => {
    addon.write.mockReturnValueOnce(false)
    expect(() => shortcutsPorts(addon, () => window).write('name', 'text')).toThrow('refused')
  })
})
