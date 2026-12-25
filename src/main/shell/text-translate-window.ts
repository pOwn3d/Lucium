// The window « Traduire du texte… »: one, small, reused, where it was left, on top of the others when the person asked. Opened with a selection from a
// field of a page, it can put the translation back in place of that selection. It holds the selected text until it is read, and nothing after it closes.

import { readFileSync, writeFileSync } from 'node:fs'
import { t } from '@shared/i18n'
import { TEXT_MAX_CHARS, type TextWindowContext } from '@shared/translate-text'
import { fitToDisplays } from '@shared/window-session'
import type { Rect } from '@shared/window-layout'

export const TEXT_WINDOW_SIZE = { width: 720, height: 420 } as const
export const TEXT_WINDOW_MIN = { width: 560, height: 320 } as const

/** A selection of a field the window was opened from: the text, and how to put something else in its place (false when the selection is no longer there). */
export interface FieldSelection {
  text: string
  replace(text: string): Promise<boolean>
}

export interface TextWindow {
  webContentsId: number
  isDestroyed(): boolean
  focus(): void
  show(): void
  close(): void
  bounds(): Rect
  setPinned(on: boolean): void
  onClosed(run: () => void): void
  onReady(run: () => void): void
  /** Reads what it was opened with again (a second opening of a window already there). */
  reload(): void
}

export interface TextWindowDeps {
  trusted: Set<number>
  create(bounds: Partial<Rect> & { width: number; height: number }): TextWindow
  memoryPath: string
  workAreas(): Rect[]
  /** Whether the lock hides the application, or the space `spaceId` (null: a text of no space). */
  locked(spaceId: string | null): boolean
}

interface Memory {
  bounds: Rect | null
  pinned: boolean
}

/** What the file of the window holds: four finite numbers and the pin, or nothing of what is not that. */
export function parseTextWindowMemory(raw: unknown): Memory {
  const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const b = typeof record['bounds'] === 'object' && record['bounds'] !== null ? (record['bounds'] as Record<string, unknown>) : {}
  const numbers = [b['x'], b['y'], b['width'], b['height']]
  const bounds = numbers.every((n): n is number => typeof n === 'number' && Number.isFinite(n)) ? { x: numbers[0]!, y: numbers[1]!, width: numbers[2]!, height: numbers[3]! } : null
  return { bounds, pinned: record['pinned'] === true }
}

export class TextTranslateWindow {
  private win: TextWindow | null = null
  private selection: { text: string } | null = null
  private field: FieldSelection | null = null
  private fromPrivateWindow = false
  /** The space the window was opened from: its lock closes the window. */
  private space: string | null = null

  constructor(private readonly deps: TextWindowDeps) {}

  /**
   * `text`: a selection to start from; `field`: the editable selection it came from, which « Remplacer dans la page » writes back to. A longer selection than one
   * translation takes is never replaced: the part that was not translated would be lost. `fromPrivate`: asked from a private window, which installs nothing.
   * `space`: the space it is asked from; no text is shown while the lock hides it.
   */
  open(text = '', field: FieldSelection | null = null, fromPrivate = false, space: string | null = null): void {
    if (text !== '' && this.deps.locked(space)) return
    this.space = space
    this.selection = { text }
    this.field = text.length > TEXT_MAX_CHARS ? null : field
    this.fromPrivateWindow = fromPrivate
    const existing = this.win
    if (existing && !existing.isDestroyed()) {
      existing.reload()
      existing.show()
      existing.focus()
      return
    }
    const memory = this.load()
    const fitted = memory.bounds ? fitToDisplays(memory.bounds, this.deps.workAreas()) : null
    // Its place brought back on a screen; its own size, which `fitToDisplays` would raise to that of a browser window.
    const win = this.deps.create(fitted && memory.bounds ? { x: fitted.x, y: fitted.y, width: Math.max(memory.bounds.width, TEXT_WINDOW_MIN.width), height: Math.max(memory.bounds.height, TEXT_WINDOW_MIN.height) } : { ...TEXT_WINDOW_SIZE })
    this.win = win
    this.deps.trusted.add(win.webContentsId)
    if (memory.pinned) win.setPinned(true)
    win.onReady(() => win.show())
    win.onClosed(() => {
      this.deps.trusted.delete(win.webContentsId)
      if (this.win !== win) return
      this.win = null
      this.selection = null
      this.field = null
    })
  }

  /** The lock closes the window: its text and its translation would stay readable over it. */
  closeLocked(): void {
    if (!this.win || this.win.isDestroyed() || !this.deps.locked(this.space)) return
    this.selection = null
    this.field = null
    this.win.close()
  }

  private mine(sender: number): TextWindow | null {
    return this.win && !this.win.isDestroyed() && this.win.webContentsId === sender ? this.win : null
  }

  /** Whether the window, as it was last opened, speaks for a private window. */
  fromPrivate(sender: number): boolean {
    return this.mine(sender) !== null && this.fromPrivateWindow
  }

  /** Read once per opening: the selected text is given and forgotten here. Null for any sender but the window itself. */
  context(sender: number, target: string): TextWindowContext | null {
    if (!this.mine(sender)) return null
    const source = this.selection?.text ?? ''
    this.selection = null
    return { source: source.slice(0, TEXT_MAX_CHARS), canReplace: this.field !== null, target, pinned: this.load().pinned, ...(source.length > TEXT_MAX_CHARS ? { truncated: true } : {}) }
  }

  async replace(sender: number, text: string): Promise<{ ok: boolean; message?: string }> {
    const win = this.mine(sender)
    if (!win || !this.field) return { ok: false, message: t('translate.text-replace-failed') }
    try {
      if (!(await this.field.replace(text))) return { ok: false, message: t('translate.text-replace-failed') }
    } catch (error) {
      console.warn('[translate] the selection of the page could not be replaced:', error instanceof Error ? error.name : typeof error)
      return { ok: false, message: t('translate.text-replace-failed') }
    }
    win.close()
    return { ok: true }
  }

  pin(sender: number, on: boolean): boolean {
    const win = this.mine(sender)
    if (!win) return false
    win.setPinned(on)
    this.save({ bounds: win.bounds(), pinned: on })
    return true
  }

  /** Where it is now, kept for the next opening (the window moves or closes). */
  keepBounds(): void {
    if (this.win && !this.win.isDestroyed()) this.save({ bounds: this.win.bounds(), pinned: this.load().pinned })
  }

  private load(): Memory {
    try {
      return parseTextWindowMemory(JSON.parse(readFileSync(this.deps.memoryPath, 'utf8')))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[translate] the place of the text window cannot be read:', error instanceof Error ? error.name : typeof error)
      return { bounds: null, pinned: false }
    }
  }

  private save(memory: Memory): void {
    try {
      writeFileSync(this.deps.memoryPath, JSON.stringify(memory))
    } catch (error) {
      console.warn('[translate] the place of the text window cannot be kept:', error instanceof Error ? error.name : typeof error)
    }
  }
}

let current: TextTranslateWindow | null = null
/** The one window of the application (set by own-windows-wiring.ts). */
export const textWindow = (): TextTranslateWindow | null => current
export const setTextWindow = (window: TextTranslateWindow | null): void => {
  current = window
}

/** Puts `text` in place of the selection of a field, only when that very selection is still there. */
export function fieldSelection(
  selected: string,
  page: { url(): string; run(code: string): Promise<unknown>; replace(text: string): void }
): FieldSelection {
  const at = page.url()
  const read = `(() => { const a = document.activeElement; return a && typeof a.selectionStart === 'number' ? a.value.slice(a.selectionStart, a.selectionEnd) : String(getSelection()) })()`
  return {
    text: selected,
    replace: async (text) => {
      if (page.url() !== at) return false
      const now = await page.run(read)
      // A field gives its line ends as \n, the menu may give them otherwise: compared without the spaces around and between.
      if (typeof now !== 'string' || now.replace(/\s+/g, ' ').trim() !== selected.replace(/\s+/g, ' ').trim()) return false
      page.replace(text)
      return true
    }
  }
}
