// Alt pressed and released alone, told from the keys as they come: what opens the menu of ☰ on Windows (main/shell/alt-menu.ts).

/** A key event, as Electron's `before-input-event` tells it. */
export interface AltInput {
  type: string
  key: string
  control?: boolean
  shift?: boolean
  meta?: boolean
  isAutoRepeat?: boolean
}

export class AltTap {
  private armed = false

  /** True at the release of an Alt that nothing came across: no other key, no other modifier (AltGr is Control and Alt on Windows). */
  key(input: AltInput): boolean {
    if (input.type === 'keyDown' && !(input.key === 'Alt' && input.isAutoRepeat)) this.armed = input.key === 'Alt' && !input.control && !input.shift && !input.meta
    if (input.type !== 'keyUp' || input.key !== 'Alt') return false
    const alone = this.armed
    this.armed = false
    return alone
  }

  /** Something else used the Alt: a click, the wheel, the window left (Alt+Tab). */
  cancel(): void {
    this.armed = false
  }
}
