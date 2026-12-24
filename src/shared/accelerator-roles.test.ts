// The default shortcut of a role of Electron, as a menu drawn by Lucium writes it: its modifiers are named in full.

import { describe, expect, it } from 'vitest'
import { formatAcceleratorFor } from './platform'

describe('the shortcut of a role', () => {
  it('keeps its modifiers on Linux and Windows', () => {
    expect(formatAcceleratorFor('CommandOrControl+C', 'linux')).toBe('Ctrl+C')
    expect(formatAcceleratorFor('Control+Y', 'win32')).toBe('Ctrl+Y')
  })

  it('keeps them on macOS too', () => {
    expect(formatAcceleratorFor('Shift+CommandOrControl+Z', 'darwin')).toBe('⇧⌘Z')
    expect(formatAcceleratorFor('Command+Q', 'darwin')).toBe('⌘Q')
  })
})
